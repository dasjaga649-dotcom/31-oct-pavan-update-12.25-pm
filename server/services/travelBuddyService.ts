// server/services/travelBuddyService.ts

// Works with Node 18+ (native fetch). If using older Node, install: npm i node-fetch
// and import it: import fetch from "node-fetch";

import { getCachedVisa, setCachedVisa, CACHE_TTL_MS } from "../repositories/visaCache";

export type TravelBuddyResult =
  | { source: "api"; data: any }
  | { source: "error"; message: string }
  | { source: "limit"; message: string }
  | { source: "gemini"; data: string };

interface TravelBuddyConfig {
  apiKey: string;
  host: string;
  baseUrl: string;
}

class TravelBuddyService {
  private config?: TravelBuddyConfig;
  private initialized = false;

  /* ────────────────────────────────
     INIT SERVICE
  ───────────────────────────────── */
  init() {
    this.config = {
      apiKey: process.env.TRAVEL_BUDDY_API_KEY || "",
      host: process.env.TRAVEL_BUDDY_HOST || "visa-requirement.p.rapidapi.com",
      baseUrl:
        process.env.TRAVEL_BUDDY_BASE_URL ||
        "https://visa-requirement.p.rapidapi.com",
    };

    if (!this.config.apiKey) {
      console.warn("⚠️ TRAVEL_BUDDY_API_KEY not found in environment variables");
    } else {
      console.log("✅ TRAVEL_BUDDY_API_KEY loaded successfully");
    }

    this.initialized = true;
  }

  /* ────────────────────────────────
     MAKE REQUEST
  ───────────────────────────────── */
  private async makeRequest(
    endpoint: string,
    method: "GET" | "POST",
    params: Record<string, any> = {}
  ): Promise<TravelBuddyResult> {
    if (!this.initialized || !this.config) {
      return { source: "error", message: "TravelBuddyService not initialized." };
    }

    try {
      const url = new URL(endpoint, this.config.baseUrl);

      const headers: Record<string, string> = {
        "x-rapidapi-key": this.config.apiKey,
        "x-rapidapi-host": this.config.host,
        "Accept": "application/json",
      };

      const options: any = { method, headers };

      if (method === "GET") {
        // Append params to query string
        Object.entries(params).forEach(([k, v]) => {
          if (v !== undefined && v !== null)
            url.searchParams.append(k, String(v));
        });
      } else {
        // ✅ Convert JSON to form-data (x-www-form-urlencoded)
        headers["Content-Type"] = "application/x-www-form-urlencoded";

        const formBody = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            formBody.append(key, String(value));
          }
        });

        options.body = formBody.toString();
      }

      console.log(`📡 Fetching: ${method} ${url.toString()}`);
      console.log("headers:", headers);
      console.log("body:", options.body);

      const response = await fetch(url.toString(), options);

      // Rate limit handling
      if (response.status === 429) {
        return {
          source: "limit",
          message: "⚠️ API rate limit reached. Try again later.",
        };
      }

      const text = await response.text();
      let parsed: any;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = text;
      }

      if (!response.ok) {
        console.error(`❌ API Error ${response.status}:`, parsed || text);
        return {
          source: "error",
          message: parsed?.message || parsed?.error || `HTTP ${response.status}`,
        };
      }

      return { source: "api", data: parsed };
    } catch (error: any) {
      console.error("❌ TravelBuddy API Error:", error?.message ?? error);
      return {
        source: "error",
        message: "A network or API error occurred while fetching visa data.",
      };
    }
  }


  /* ────────────────────────────────
     API ENDPOINTS
  ───────────────────────────────── */

  // ✅ 1. Check Visa Requirement
  async getVisaRequirement(
    nationality: string,
    destination: string
  ): Promise<TravelBuddyResult> {
    const cacheKey = { endpoint: "/v2/visa/check", nationality, destination, params: { passport: nationality, destination } };
    const cached = await getCachedVisa(cacheKey, CACHE_TTL_MS);
    if (cached) return { source: "api", data: cached };

    const result = await this.makeRequest("/v2/visa/check", "POST", {
      passport: nationality,
      destination,
    });
    if (result.source === "api") {
      await setCachedVisa(cacheKey, result.data);
    }
    return result;
  }

  // ✅ 2. Visa Map
  async getVisaMap(nationality: string): Promise<TravelBuddyResult> {
    const cacheKey = { endpoint: "/v2/visa/map", nationality, destination: null, params: { passport: nationality } };
    const cached = await getCachedVisa(cacheKey, CACHE_TTL_MS);
    if (cached) return { source: "api", data: cached };

    const result = await this.makeRequest("/v2/visa/map", "POST", { passport: nationality });
    if (result.source === "api") {
      await setCachedVisa(cacheKey, result.data);
    }
    return result;
  }

  // ✅ 3. Passport Rank (optional)
  async getPassportRankCustom(weights: Record<string, number> = {}): Promise<TravelBuddyResult> {
    return await this.makeRequest("/v2/passport/rank/custom", "POST", { weights });
  }

  // ✅ 4. Compare Two Passports
  async compareTwoPassports(n1: string, n2: string): Promise<TravelBuddyResult> {
    const a = await this.getVisaMap(n1);
    const b = await this.getVisaMap(n2);

    const toErrorMessage = (result: TravelBuddyResult, fallback: string) => {
      if (result.source === "error" || result.source === "limit") return result.message;
      if (result.source === "gemini") return result.data;
      return fallback;
    };

    if (a.source !== "api")
      return { source: "error", message: toErrorMessage(a, "No data for first passport") };
    if (b.source !== "api")
      return { source: "error", message: toErrorMessage(b, "No data for second passport") };

    const extractStats = (mapData: any) => {
      const colors = mapData?.data?.colors || mapData?.colors || {};
      const counts: Record<string, number> = {};

      Object.entries(colors).forEach(([color, csv]) => {
        if (!csv) counts[color] = 0;
        else counts[color] = String(csv).split(",").filter(Boolean).length;
      });

      counts.total = Object.values(counts).reduce(
        (sum, v) => sum + (typeof v === "number" ? v : 0),
        0
      );

      return { colors, counts };
    };

    const aStats = extractStats(a.data);
    const bStats = extractStats(b.data);

    return {
      source: "api",
      data: {
        passportA: { code: n1, stats: aStats },
        passportB: { code: n2, stats: bStats },
        comparison: {
          aVisaFree: aStats.counts.green || 0,
          bVisaFree: bStats.counts.green || 0,
          aEvisa: aStats.counts.blue || 0,
          bEvisa: bStats.counts.blue || 0,
        },
      },
    };
  }
}

/* ────────────────────────────────
   EXPORTS
──────────────────────────────── */
export const travelBuddyService = new TravelBuddyService();

export function initTravelBuddyService() {
  travelBuddyService.init();
}
