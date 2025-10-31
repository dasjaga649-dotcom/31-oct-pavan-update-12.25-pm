const { GoogleGenerativeAI } = require("@google/generative-ai");
const { getUserData, saveUserData } = require("../db/db");
const travelBuddy = require("./requirementService");

// ⚠️ Ensure the .env file is loaded and keys are present
if (!process.env.GEMINI_API_KEY) {
    console.error("❌ GEMINI_API_KEY missing from .env file!");
}

// ✅ Initialize Gemini Model
let model;
try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    console.log("✅ Gemini model loaded successfully!");
} catch (err) {
    console.error("❌ Failed to load Gemini model:", err.message);
}

// --- Configuration: Required Parameters ---
const requiredParamsMap = {
    'check_visa_req': ['nationality', 'destination'],
    'get_visa_map': ['nationality'],
    'compare_passport_rank': ['nationality', 'nationality2'],
    'inform_only': [], // No parameters needed
};

// --- Helper: Parameter Validation ---

function checkMissingParams(action, params, userProfile) {
    const required = requiredParamsMap[action] || [];
    const missing = [];

    // Check if the user's nationality is required and missing from both new params and profile
    if (required.includes('nationality') && !params.nationality && !userProfile.nationality) {
        missing.push('nationality (or passport country)');
    }

    // Check for other required parameters
    for (const param of required) {
        // If destination is required, check if it's missing in new params AND the last session state
        if (param === 'destination' && !params[param] && !userProfile.session_state.last_destination) {
            missing.push(param);
        } else if (param === 'nationality2' && !params[param]) {
            missing.push(param);
        }
    }

    return missing;
}


// --- Helper: Main Orchestrator Function ---

async function handleVisaQuery(userId, userMessage) {
    if (!model) return "Sorry, the AI service is currently unavailable.";

    try {
        let userData = await getUserData(userId);

        let userProfile = {
            id: userData.id, 
            name: userData.name,
            nationality: userData.nationality,
            passport_country: userData.passport_country,
            purpose: userData.purpose,
            session_state: userData.session_state,
        };

        // Step 1: Use Gemini to parse user intent and parameters
        const geminiIntentPrompt = createIntentPrompt(userProfile, userMessage);

        const geminiResponse = await model.generateContent({
            contents: [{ role: "user", parts: [{ text: geminiIntentPrompt }] }],
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: intentSchema,
            },
        });

        const responseText = geminiResponse.response.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!responseText) {
            console.error("❌ Gemini failed to return structured JSON. Response Object:", JSON.stringify(geminiResponse, null, 2));
            return "I apologize, I couldn't understand your request clearly. Could you please rephrase?";
        }

        const intentJson = JSON.parse(responseText);
        const { action, ...params } = intentJson;


        // 🐛 FIX: Normal Conversation Branch - Handle 'inform_only' immediately.
        if (action === 'inform_only') {
            const chatResponse = await model.generateContent(
                `System Role: You are a friendly, helpful Visa Assistant Chatbot. User is asking a general question: "${userMessage}". Please provide a simple, conversational answer. Do not ask for travel details.`
            );
            return chatResponse.text; 
        }

        // 🚨 Step 1.5: Data Collection Loop (Only for visa actions)
        const missingParams = checkMissingParams(action, params, userProfile);

        if (missingParams.length > 0) {
            // Ask user for missing details.
            const clarificationPrompt = createClarificationPrompt(missingParams, action, userMessage);
            const finalResponse = await model.generateContent(clarificationPrompt);
            return finalResponse.text; 
        }


        // Step 2: Update user state 
        const updatedUserData = updateUserData(userData, params);
        await saveUserData(updatedUserData);

        // Step 3: Call Travel Buddy API (using the fixed .env URL)
        let apiResult = await routeToTravelBuddy(action, params, updatedUserData);
        
        // Handle API failure (e.g., 403 error from the external service)
        if (apiResult && apiResult.error) {
            // Ensure API error returns a user-friendly message
            return apiResult.reply || "I am experiencing temporary difficulty accessing external travel databases. Please try again later.";
        }

        // Step 4: Use Gemini to summarize the result
        const finalSummaryPrompt = createSummaryPrompt(action, apiResult);
        const finalResponse = await model.generateContent(finalSummaryPrompt);

        return finalResponse.text;

    } catch (err) {
        console.error("❌ Main AI Handler Error:", err);
        return "I apologize, but I ran into a technical issue. Please try rephrasing your request.";
    }
}

// --- Helper: State Update ---

function updateUserData(userData, newParams) {
    const updated = {
        ...userData,
        session_state: { ...userData.session_state } 
    };
    const { nationality, destination, nationality2 } = newParams;

    if (nationality) updated.nationality = nationality;
    if (nationality2) updated.session_state.nationality2 = nationality2;
    if (destination) updated.session_state.last_destination = destination;

    return updated;
}


// --- Helper: Prompt Generation and Schema ---

const intentSchema = {
    type: "object",
    properties: {
        action: {
            type: "string",
            description: "The primary intent, e.g., 'check_visa_req', 'get_visa_map', 'compare_passport_rank', 'inform_only'. Default to 'inform_only' if no clear API-related action is detected.",
        },
        nationality: {
            type: "string",
            description: "The primary passport country mentioned or inferred. Use ISO 3166-1 alpha-3 code (e.g., 'IND', 'USA', 'DEU') if possible, otherwise, use full name.",
        },
        destination: {
            type: "string",
            description: "The destination country (e.g., 'Japan', 'Germany').",
        },
        nationality2: {
            type: "string",
            description: "The second nationality for 'compare_passport_rank' action.",
        },
        query: {
            type: "string",
            description: "The original user's message, cleaned up (e.g., 'Do I need a visa for Germany?').",
        },
    },
    required: ["action", "query"],
};

function createIntentPrompt(userProfile, userMessage) {
    const { nationality, session_state } = userProfile;

    let prompt = `System Role: You are a JSON-generating NLU engine for a Visa Assistant Chatbot. 
    Your task is to extract a single API 'action' and its 'params' from the user's message.
    
    Current User Session State (use this for follow-up questions):
    - Last Known Nationality: ${nationality || 'None'}
    - Last Known Destination: ${session_state.last_destination || 'None'}
    
    API Endpoints/Actions:
    - 'check_visa_req': Check visa requirement for Nationality to Destination. (Requires nationality, destination)
    - 'get_visa_map': Get all visa-free/eVisa destinations for a Nationality. (Requires nationality)
    - 'compare_passport_rank': Compare two passports. (Requires nationality1, nationality2)
    - 'inform_only': The user is just chatting, no external API call is needed.
    
    Rules:
    1. Always fill the 'nationality' and 'destination' if mentioned in the message or infer them from the 'Last Known' state for relevant actions.
    2. If the user asks for a new destination (e.g., 'What about France?'), update 'destination' but reuse the 'nationality' from state.
    3. Output ONLY the JSON object. Do not add any conversational text.
    
    User Message: "${userMessage}"`;

    return prompt;
}


function createClarificationPrompt(missingParams, originalAction, userMessage) {
    const missingList = missingParams.join(' and ');
    const actionDescription = originalAction.replace(/_/g, ' ');

    let prompt = `System Role: You are a friendly, helpful Visa Assistant.
    
    The user's previous message was: "${userMessage}"
    The system determined the intent is to perform a '${actionDescription}', but the following required parameters are missing: ${missingList}.
    
    Task: Compose a single, concise conversational response to the user.
    1. Acknowledge the user's request.
    2. Politely ask for the specific missing detail(s) (i.e., '${missingList}').
    3. Do NOT include any JSON or markdown. Output ONLY the conversational text.
    
    Example response format: "I can definitely check that for you! To proceed, I just need to know your ${missingList}."`;

    return prompt;
}

function createSummaryPrompt(action, rawApiData) {
    let context = "Summarize the following data in a friendly travel consultant tone.";

    // Customize the summary prompt based on the API action
    switch (action) {
        case 'check_visa_req':
            context = "Analyze the visa result (visa_required: 'yes/no', type: 'eVisa/on-arrival/etc.') and provide a clear, conversational answer. Include next steps like 'Apply online' if an eVisa is available. Use emojis and be conversational.";
            break;
        case 'get_visa_map':
            context = "Identify the total number of countries the user can visit visa-free and suggest the top 3 most popular destinations for the passport specified. Use emojis and be conversational.";
            break;
        case 'compare_passport_rank':
            context = "Compare the passport ranks concisely based on the metrics in the raw data. State which passport is stronger and why (e.g., number of visa-free access countries).";
            break;
        default:
            context = "Summarize the following data in a friendly travel consultant tone.";
    }

    return `${context}\n\nRaw Data:\n${JSON.stringify(rawApiData)}`;
}

// --- API Router ---

async function routeToTravelBuddy(action, params, userData) {
    const nationality = params.nationality || userData.nationality;

    switch (action) {
        case 'check_visa_req':
            const destination = params.destination || userData.session_state.last_destination;
            if (nationality && destination) {
                return travelBuddy.getVisaRequirement(nationality, destination);
            }
            break;
        case 'get_visa_map':
            if (nationality) {
                return travelBuddy.getVisaMap(nationality);
            }
            break;
        case 'compare_passport_rank':
            const nationality1 = nationality;
            const nationality2 = params.nationality2 || userData.session_state.nationality2;

            if (nationality1 && nationality2) {
                return travelBuddy.getPassportRank(nationality1, nationality2);
            }
            break;
        default:
            return { source: 'error', message: `Unknown API action: ${action}` };
    }

    return { source: 'error', message: 'Missing parameters for API call.' };
}

module.exports = { handleVisaQuery };