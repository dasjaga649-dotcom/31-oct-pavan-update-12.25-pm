// ⚠️ IMPORTANT: You must install 'axios' (npm install axios) for this to work.
const axios = require('axios');
const { getCache, setCache } = require('../db/db');

// Ensure these are loaded from the fixed .env file
const TRAVEL_BUDDY_API_KEY = process.env.TRAVEL_BUDDY_API_KEY;
const TRAVEL_BUDDY_HOST = process.env.TRAVEL_BUDDY_HOST;
const TRAVEL_BUDDY_BASE_URL = process.env.TRAVEL_BUDDY_BASE_URL;

const API_LIMIT_MESSAGE = "I've reached my travel data limit, but I can use stored information from our system to guide you.";

// Base Axios instance configuration for RapidAPI
const travelBuddyClient = axios.create({
    baseURL: TRAVEL_BUDDY_BASE_URL,
    headers: {
        'x-rapidapi-key': TRAVEL_BUDDY_API_KEY,
        'x-rapidapi-host': TRAVEL_BUDDY_HOST,
        'Content-Type': 'application/json',
    },
    timeout: 15000,
});

/**
 * Performs a Travel Buddy API request, checking cache first and updating cache on success.
 */
async function fetchAndCache(endpoint, requestBody) {
    const endpointPath = endpoint.split('/').pop(); // e.g., 'requirement', 'map', 'custom'

    // 1. Check Cache
    const cachedResponse = await getCache(endpointPath, requestBody);
    if (cachedResponse) {
        console.log(`✅ Cache hit for ${endpointPath}. Returning cached data.`);
        return { source: 'cache', data: cachedResponse };
    }

    // 2. No Cache: Fetch from external API
    try {
        console.log(`📡 Cache miss for ${endpointPath}. Fetching from Travel Buddy API...`);
        // travelBuddyClient.get is correctly configured to use requestBody as query parameters (params)
        const response = await travelBuddyClient.get(endpoint, {
            params: requestBody // Sends { nationality: 'IND' } as '?nationality=IND'
        });

        // 3. Update Cache (asynchronously)
        await setCache(endpointPath, requestBody, response.data);

        return { source: 'api', data: response.data };

    } catch (error) {
        // --- Smart Mode / Error Handling ---
        const status = error.response ? error.response.status : null;

        if (status === 429) {
            // 4. Rate Limit Reached: Fallback to Smart Mode (Gemini Inference)
            console.log("⚠️ Travel Buddy API Rate Limit Hit (429). Returning API_LIMIT_MESSAGE.");
            return { source: 'limit', message: API_LIMIT_MESSAGE };
        }

        // 🚨 CRITICAL DEBUGGING NOTE: The 403 error is often logged here.
        console.error(`❌ Travel Buddy API Error on ${endpointPath}:`, error.message);

        // If the error has a response object, check for 403/401 explicitly
        if (status === 403 || status === 401) {
            return { source: 'error', message: "A critical API authentication error occurred (403/401). Please check your RapidAPI key and host in the .env file." };
        }

        return { source: 'error', message: "A critical error occurred while fetching visa data." };
    }
}


// --- API Specific Functions ---

/**
 * 1. Checks visa requirements based on nationality and destination.
 */
async function getVisaRequirement(nationality, destination) {
    const endpoint = '/v2/visa/requirement';
    const requestBody = { nationality, destination };
    return fetchAndCache(endpoint, requestBody);
}

/**
 * 2. Gets visa-free map information for a nationality.
 */
async function getVisaMap(nationality) {
    const endpoint = '/v2/visa/map';
    const requestBody = { nationality };
    return fetchAndCache(endpoint, requestBody);
}

/**
 * 3. Compares passport strengths.
 * 🚨 FIX: Simplified to pass only the two nationalities as query parameters
 * for compatibility with the GET method in fetchAndCache. The complex
 * object in the original code is for a POST/JSON body.
 */
async function getPassportRank(nationality1, nationality2) {
    const endpoint = '/v2/passport/rank/custom';
    const requestBody = {
        nationality1,
        nationality2
    };
    return fetchAndCache(endpoint, requestBody);
}

module.exports = { getVisaRequirement, getVisaMap, getPassportRank };