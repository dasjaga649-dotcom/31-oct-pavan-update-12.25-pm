// src/services/geminiService.ts
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config(); // Load environment variables

// ✅ Load Gemini API Key safely
const GEMINI_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_KEY) {
  console.error("❌ GEMINI_API_KEY missing from environment variables!");
}

// TravelBuddy / RapidAPI configuration
const TRAVELBUDDY_HOST = "visa-requirement.p.rapidapi.com";
const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY || "14bbf32504mshca160f8d23ddab3p16dcbajsn70e34a893913";

if (!RAPIDAPI_KEY) {
  console.error("❌ RAPIDAPI_KEY missing from environment variables and no fallback provided!");
}

let model: any = null;

const MARKDOWN_RESPONSE_GUIDELINES = `
Format the entire answer using GitHub-flavored Markdown. Use clear headings, bullet lists, and tables when helpful. Highlight key visa requirements, timelines, and next steps.
`;

/**
 * Initialize Gemini model on server start.
 * Tries 2.5-flash first, falls back to 1.5-flash if unavailable.
 */
async function initGemini() {
  try {
    const genAI = new GoogleGenerativeAI(GEMINI_KEY!);

    try {
      model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
      console.log("✅ Gemini model (2.5-flash) loaded successfully!");
    } catch {
      console.warn("⚠️ gemini-2.5-flash not available, falling back to gemini-1.5-flash...");
      model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
      console.log("✅ Gemini model (1.5-flash) loaded successfully!");
    }
  } catch (err) {
    console.error("❌ Failed to initialize Gemini model:", err);
  }
}

// Initialize immediately
initGemini();

// ----------------------- INTENT SCHEMA -----------------------

const intentSchema = {
  type: "object",
  properties: {
    action: {
      type: "string",
      description:
        "Primary intent: 'check_visa_req', 'get_visa_map', 'compare_passport_rank', 'inform_only'.",
    },
    nationality: {
      type: "string",
      description: "Passport country (ISO 3166-1 alpha-3 if possible).",
    },
    destination: {
      type: "string",
      description: "Destination country.",
    },
    nationality2: {
      type: "string",
      description: "Second nationality for passport comparison.",
    },
    query: {
      type: "string",
      description: "Original cleaned user message.",
    },
  },
  required: ["action", "query"],
};

// ----------------------- CORE AI LOGIC -----------------------

/**
 * Parse user intent dynamically using Gemini structured output
 */
export async function parseUserIntent(userMessage: string, userProfile: any = {}) {
  if (!model) throw new Error("Gemini model not initialized");

  const prompt = `System Role: You are a JSON-generating NLU engine for a Visa Assistant Chatbot. 
Extract a single 'action' and its parameters.

User Session:
- Last Known Nationality: ${userProfile.nationality || "None"}
- Last Known Destination: ${userProfile.sessionState?.last_destination || "None"}

Actions:
- check_visa_req: Check visa requirement (needs nationality, destination)
- get_visa_map: Get visa-free destinations (needs nationality)
- compare_passport_rank: Compare two passports (needs nationality, nationality2)
- inform_only: Just chat, no API call

User Message: "${userMessage}"

Rules:
1. Always fill nationality/destination from context if missing.
2. Respond ONLY with valid JSON object matching the schema.`;

  try {
    const response = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: intentSchema,
      },
    });

    const text = response.response.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Empty response");

    return JSON.parse(text);
  } catch (err) {
    console.error("❌ Gemini intent parsing error:", err);
    return { action: "inform_only", query: userMessage };
  }
}

// ----------------------- CLARIFICATION PROMPT -----------------------

export async function generateClarificationPrompt(
  missingParams: string[],
  action: string,
  userMessage: string
) {
  if (!model) throw new Error("Gemini model not initialized");

  const missingList = missingParams.join(" and ");
  const prompt = `You're a helpful Visa Assistant.
User asked: "${userMessage}"
Action: '${action}'
Missing: ${missingList}

Respond conversationally:
- Acknowledge the request
- Politely ask for missing detail(s)
- Suggest exactly what information is needed next
- ${MARKDOWN_RESPONSE_GUIDELINES.trim()}`;

  try {
    const response = await model.generateContent(prompt);
    const text = response.response.text();
    return text?.trim() || `I can help with that! Could you please provide your ${missingList}?`;
  } catch (err) {
    console.error("❌ Gemini clarification error:", err);
    return `I can help with that! Could you please provide your ${missingList}?`;
  }
}

// ----------------------- TRAVELBUDDY (RapidAPI) HELPERS -----------------------

async function travelBuddyFetch(url: string, opts: RequestInit = {}) {
  const headers: Record<string, string> = {
    ...(opts.headers as Record<string, string>),
    "x-rapidapi-host": TRAVELBUDDY_HOST,
    "x-rapidapi-key": RAPIDAPI_KEY,
  } as Record<string, string>;

  const response = await fetch(url, { ...opts, headers });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`TravelBuddy API error ${response.status}: ${text}`);
  }
  return response.json();
}

export async function callVisaMap(passport: string) {
  const url = `https://${TRAVELBUDDY_HOST}/v2/visa/map?passport=${encodeURIComponent(passport)}`;
  return travelBuddyFetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
}

export async function callVisaCheck(passport: string, destination: string) {
  const url = `https://${TRAVELBUDDY_HOST}/v2/visa/check`;
  const body = new URLSearchParams({ passport, destination }).toString();
  return travelBuddyFetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
}

export async function getDestinations() {
  const url = `https://${TRAVELBUDDY_HOST}/v2/destinations`;
  return travelBuddyFetch(url, { method: "GET" });
}

export async function getPassports() {
  const url = `https://${TRAVELBUDDY_HOST}/v2/passports`;
  return travelBuddyFetch(url, { method: "GET" });
}

export async function postPassportRankCustom(weights: Record<string, number>) {
  const url = `https://${TRAVELBUDDY_HOST}/v2/passport/rank/custom`;
  return travelBuddyFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ weights }),
  });
}

// ----------------------- ORCHESTRATOR -----------------------

/**
 * Decide which TravelBuddy endpoint to call based on parsed intent.
 * Returns an object { ok: boolean, message: string } where message is a markdown string (ready for UI)
 * If required params are missing, returns { ok: false, missing: [...] }
 */
export async function executeIntentWithTravelBuddy(parsedIntent: any, userMessage: string) {
  const action = parsedIntent.action;

  try {
    if (action === "check_visa_req") {
      const passport = parsedIntent.nationality || parsedIntent.passport;
      const destination = parsedIntent.destination;
      const missing: string[] = [];
      if (!passport) missing.push("nationality/passport country");
      if (!destination) missing.push("destination country");
      if (missing.length > 0) return { ok: false, missing };

      const apiResult = await callVisaCheck(passport, destination);
      const summary = await generateSummaryResponse(action, apiResult);
      return { ok: true, result: apiResult, message: summary };
    }

    if (action === "get_visa_map") {
      const passport = parsedIntent.nationality || parsedIntent.passport;
      if (!passport) return { ok: false, missing: ["nationality/passport country"] };

      const apiResult = await callVisaMap(passport);
      const summary = await generateSummaryResponse(action, apiResult);
      return { ok: true, result: apiResult, message: summary };
    }

    if (action === "compare_passport_rank") {
      const p1 = parsedIntent.nationality;
      const p2 = parsedIntent.nationality2 || parsedIntent.nationality_second;
      const missing: string[] = [];
      if (!p1) missing.push("first passport country");
      if (!p2) missing.push("second passport country");
      if (missing.length > 0) return { ok: false, missing };

      // Use default weights provided in the user's instruction
      const weights = {
        "Visa-free": 2,
        "Visa on arrival": 1,
        "Visa required": 0,
        "eVisa": 1,
        "eTA": 1,
        "Tourist card": 0,
        "Freedom of movement": 3,
        "Not admitted": -1,
      } as Record<string, number>;

      const apiResult = await postPassportRankCustom(weights);

      // The API returns ranking for many passports based on weights. We'll let Gemini summarize and highlight the two passports requested.
      const summary = await generateSummaryResponse(action, { requested: [p1, p2], raw: apiResult });
      return { ok: true, result: apiResult, message: summary };
    }

    if (action === "list_destinations" || parsedIntent.action === "get_destinations") {
      const apiResult = await getDestinations();
      const summary = await generateSummaryResponse("get_destinations", apiResult);
      return { ok: true, result: apiResult, message: summary };
    }

    if (action === "list_passports" || parsedIntent.action === "get_passports") {
      const apiResult = await getPassports();
      const summary = await generateSummaryResponse("get_passports", apiResult);
      return { ok: true, result: apiResult, message: summary };
    }

    // Fallback: no API call, just let Gemini answer conversationally
    const info = await generateInformationalResponse(userMessage);
    return { ok: true, message: info };
  } catch (err: any) {
    console.error("❌ Error executing TravelBuddy request:", err);
    return { ok: false, error: "I couldn't fetch that visa info right now, please try again." };
  }
}

// ----------------------- SUMMARY RESPONSE -----------------------

export async function generateSummaryResponse(action: string, apiResult: any) {
  if (!model) throw new Error("Gemini model not initialized");

  let context = "Summarize visa information in a helpful, conversational tone.";
  if (action === "check_visa_req")
    context = "Summarize visa result. Mention if visa-free, eVisa, or on-arrival. Be clear and friendly.";
  else if (action === "get_visa_map")
    context = "Summarize how many visa-free destinations exist, mention top few examples.";
  else if (action === "compare_passport_rank")
    context = "Compare two passports and mention which is stronger.";

  const prompt = `${context}\n\n${MARKDOWN_RESPONSE_GUIDELINES}\n\nRaw TravelBuddy Data:\n${JSON.stringify(apiResult, null, 2)}\n\nWhen it helps, include a short "Key Takeaways" list and a "Next Steps" section.`;

  try {
    const response = await model.generateContent(prompt);
    const text = response.response.text();
    return text?.trim() || "Sorry, I couldn’t summarize the visa details right now.";
  } catch (err) {
    console.error("❌ Gemini summary error:", err);
    return "Sorry, I couldn’t summarize the visa details right now.";
  }
}

// ----------------------- INFORMAL CHAT -----------------------

export async function generateInformationalResponse(userMessage: string) {
  if (!model) throw new Error("Gemini model not initialized");

  const prompt = `You're a friendly Visa Assistant. User said: "${userMessage}".
${MARKDOWN_RESPONSE_GUIDELINES}\nKeep the response concise and empathetic.`;

  try {
    const response = await model.generateContent(prompt);
    const text = response.response.text();
    return text?.trim() || "I'm here to help with visa and travel questions! Could you rephrase that?";
  } catch (err) {
    console.error("❌ Gemini informational response error:", err);
    return "I'm here to help with visa and travel questions! Could you rephrase that?";
  }
}

// ----------------------- GENERIC FALLBACK CHAT -----------------------

/**
 * askGemini() — generic function to handle any natural prompt
 * Used when TravelBuddy API doesn't have a matching endpoint
 */
export async function askGemini(prompt: string): Promise<string> {
  if (!model) throw new Error("Gemini model not initialized");

  try {
    const response = await model.generateContent(prompt);
    const text = response.response.text();
    return text?.trim() || "No response generated.";
  } catch (err) {
    console.error("❌ Gemini askGemini error:", err);
    return "I'm having trouble generating a response right now.";
  }
}
