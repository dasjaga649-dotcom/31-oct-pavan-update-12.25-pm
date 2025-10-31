// server/services/aiServices.ts
import { storage } from "../storage";
import { travelBuddyService } from "./travelBuddyService";
import {
  parseUserIntent,
  generateClarificationPrompt,
  generateSummaryResponse,
  generateInformationalResponse,
  askGemini,
} from "./geminiService";
import type { VisaUser } from "@shared/schema";

/* ────────────────────────────────
   TYPES
──────────────────────────────── */
type TravelBuddyResult =
  | { source: "api"; data: any }
  | { source: "error"; message: string }
  | { source: "limit"; message: string }
  | { source: "gemini"; data: string };

/* ────────────────────────────────
   REQUIRED PARAMS
──────────────────────────────── */
const requiredParamsMap: Record<string, string[]> = {
  check_visa_req: ["nationality", "destination"],
  get_visa_map: ["nationality"],
  compare_passport_rank: ["nationality", "nationality2"],
  inform_only: [],
};

/* ────────────────────────────────
   VALIDATION HELPERS
──────────────────────────────── */
function checkMissingParams(
  action: string,
  params: any,
  userProfile: Partial<VisaUser>
): string[] {
  const required = requiredParamsMap[action] || [];
  const missing: string[] = [];

  if (required.includes("nationality") && !params.nationality && !userProfile.nationality)
    missing.push("nationality (passport country)");

  if (required.includes("destination") && !params.destination && !userProfile.sessionState?.last_destination)
    missing.push("destination");

  if (required.includes("nationality2") && !params.nationality2)
    missing.push("second nationality (for comparison)");

  return missing;
}

/* ────────────────────────────────
   PROFILE UPDATE
──────────────────────────────── */
function updateUserProfile(
  userProfile: Partial<VisaUser>,
  params: any
): Partial<VisaUser> {
  const updated = {
    ...userProfile,
    sessionState: { ...userProfile.sessionState },
  };

  if (params.nationality) updated.nationality = params.nationality;
  if (params.nationality2) updated.sessionState!.nationality2 = params.nationality2;
  if (params.destination) updated.sessionState!.last_destination = params.destination;

  return updated;
}

/* ────────────────────────────────
   COUNTRY NORMALIZATION (Gemini)
──────────────────────────────── */
async function normalizeCountryName(rawCountry: string): Promise<string> {
  if (!rawCountry) return "";
  try {
    const prompt = `
You are an assistant that converts country names or informal mentions into their official ISO 3166-1 alpha-2 code.
If user says "India", reply "IND". If "United States", reply "USA".
Only return the 2-letter code, nothing else.
User said: "${rawCountry}"
`;
    const result = await askGemini(prompt);
    const code = (result.trim().match(/[A-Z]{2}/)?.[0]) || "";
    return code;
  } catch (err) {
    console.error("❌ Gemini country normalization failed:", err);
    return "";
  }
}

/* ────────────────────────────────
   MAIN TRAVEL BUDDY ROUTER
──────────────────────────────── */
async function routeToTravelBuddy(
  action: string,
  params: any,
  userProfile: Partial<VisaUser>
): Promise<TravelBuddyResult> {
  const nationalityRaw = params.nationality || userProfile.nationality;
  const destinationRaw = params.destination || userProfile.sessionState?.last_destination;
  const nationality2Raw = params.nationality2 || userProfile.sessionState?.nationality2;

  const nationality = await normalizeCountryName(nationalityRaw);
  const destination = await normalizeCountryName(destinationRaw);
  const nationality2 = await normalizeCountryName(nationality2Raw);

  console.log(`🌍 Normalized countries:`, { nationality, destination, nationality2 });

  try {
    switch (action) {
      case "check_visa_req":
        if (nationality && destination) {
          const res = await travelBuddyService.getVisaRequirement(nationality, destination);
          if (res.source === "api") return { source: "api", data: res.data };
          return res;
        }
        break;

      case "get_visa_map":
        if (nationality) {
          const res = await travelBuddyService.getVisaMap(nationality);
          if (res.source === "api") return { source: "api", data: res.data };
          return res;
        }
        break;

      case "compare_passport_rank":
        if (nationality && nationality2) {
          const res = await travelBuddyService.compareTwoPassports(nationality, nationality2);
          if (res.source === "api") return { source: "api", data: res.data };
          return res;
        }
        break;

      default:
        return { source: "error", message: `Unknown TravelBuddy API action: ${action}` };
    }
  } catch (apiError: any) {
    console.error("❌ TravelBuddy API call failed:", apiError);
    return { source: "error", message: "TravelBuddy API call failed." };
  }

  // Fallback: Ask Gemini directly
  const fallback = await askGemini(
    `Format the final answer using GitHub-flavored Markdown with clear headings and bullet lists when helpful. The user asked for ${action} with data ${JSON.stringify(
      params
    )}. TravelBuddy API could not process this. Generate an informed answer based on general visa knowledge.`
  );

  return { source: "gemini", data: fallback };
}

/* ────────────────────────────────
   MAIN HANDLER
──────────────────────────────── */
export async function handleVisaQuery(userId: string, userMessage: string) {
  try {
    // Fetch or create profile
    let userProfile = await storage.getVisaUser(userId);
    if (!userProfile) {
      userProfile = await storage.createVisaUser({
        id: userId,
        sessionState: {},
      });
    }

    // Parse user intent
    const intentResult = await parseUserIntent(userMessage, userProfile);
    const { action, ...params } = intentResult;

    // ----------------------
    // Fallback: simple extractor
    // If Gemini didn't provide nationality/destination but the user message contains "from X" or "to Y" or "I am from X, I want to go to Y"
    // use a lightweight regex-based extractor to fill missing params before asking for clarification.
    // ----------------------
    const fallbackParams: any = { ...params };
    const lower = userMessage.toLowerCase();
    // match "from <country>" or "i am from <country>"
    const fromMatch = lower.match(/(?:from|i am from|i'm from)\s+([A-Za-z\s]+)/i);
    if (!fallbackParams.nationality && fromMatch) {
      // take first word or phrase until punctuation
      fallbackParams.nationality = fromMatch[1].trim().split(/[.,!?]/)[0].trim();
    }
    // match "to <country>" or "go to <country>" or "travel to <country>"
    const toMatch = lower.match(/(?:to|go to|travel to|visit)\s+([A-Za-z\s]+)/i);
    if (!fallbackParams.destination && toMatch) {
      fallbackParams.destination = toMatch[1].trim().split(/[.,!?]/)[0].trim();
    }

    // If we found any fallback params, use them
    const finalParams = { ...params, ...fallbackParams };

    // If purely informational → Gemini only
    if (action === "inform_only") {
      return await generateInformationalResponse(userMessage);
    }

    // Missing info check
    const missingParams = checkMissingParams(action, finalParams, userProfile);
    if (missingParams.length > 0) {
      return await generateClarificationPrompt(missingParams, action, userMessage);
    }

    // Update stored user profile
    const updatedProfile = updateUserProfile(userProfile, finalParams);
    await storage.updateVisaUser(userId, updatedProfile);

    // Route to TravelBuddy or Gemini
    const apiResult = await routeToTravelBuddy(action, finalParams, updatedProfile);

    // Handle errors or Gemini fallback
    if (apiResult.source === "error" || apiResult.source === "limit") {
      const issueSummary =
        apiResult.message ||
        (apiResult.source === "limit"
          ? "The TravelBuddy API rate limit was reached."
          : "The TravelBuddy API did not return data.");

      const fallback = await askGemini(
        `Format the entire answer in GitHub-flavored Markdown.` +
        `\n\nAlways include the following sections: \n` +
        `## Summary\nProvide a friendly overview of the situation.\n` +
        `## Why Data Was Unavailable\nExplain what might have caused the TravelBuddy issue in plain language.\n` +
        `## Next Steps\nList three actionable steps the traveler can take, using bullet points.\n` +
        `\nTravel details:\n- Traveler question: "${userMessage}"\n- Detected action: ${action}\n- Parsed parameters: ${JSON.stringify(params)}\n- TravelBuddy outcome: ${issueSummary}\n\n` +
        `Do not simply repeat the TravelBuddy error; instead, give constructive advice and encourage the user to share any missing details.`
        + `\nImportant: Use clear headings and bullet points where appropriate and keep the answers short and concise(under 50 words).`
      );

      return fallback;
    }

    if (apiResult.source === "gemini") {
      return apiResult.data;
    }

    // Summarize success result
    if ("data" in apiResult && apiResult.data) {
      return await generateSummaryResponse(action, apiResult.data);
    }

    return "Sorry, I couldn’t retrieve the visa information at the moment.";
  } catch (error) {
    console.error("❌ AI Handler Error:", error);
    return "I ran into a technical issue while fetching visa info. Please try again.";
  }
}
