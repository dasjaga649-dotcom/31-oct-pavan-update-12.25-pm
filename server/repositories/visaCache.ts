import { db, isDbEnabled } from "../db";
import { visaCache } from "@shared/schema";
import { and, eq, sql } from "drizzle-orm";

export const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h

function stableStringify(value: any): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).sort();
  const entries = keys.map((k) => `"${k}":${stableStringify(value[k])}`);
  return `{${entries.join(",")}}`;
}

export type CacheKey = {
  endpoint: string;
  nationality?: string | null;
  destination?: string | null;
  params?: Record<string, any>;
};

function buildQueryParamsKey(key: CacheKey): string {
  const { endpoint, nationality, destination, params = {} } = key;
  return stableStringify({ endpoint, nationality: nationality || null, destination: destination || null, params });
}

export async function getCachedVisa(key: CacheKey, maxAgeMs: number = CACHE_TTL_MS): Promise<any | null> {
  if (!isDbEnabled) return null;
  try {
    const qp = buildQueryParamsKey(key);
    const rows = await db.select().from(visaCache).where(eq(visaCache.queryParams, qp)).limit(1);
    const row = rows[0];
    if (!row) return null;
    const last = row.lastUpdated ? new Date(row.lastUpdated).getTime() : 0;
    if (Date.now() - last > maxAgeMs) return null;
    return row.response as any;
  } catch (err) {
    console.warn("Visa cache lookup skipped:", (err as Error).message);
    return null;
  }
}

export async function setCachedVisa(key: CacheKey, response: any): Promise<void> {
  if (!isDbEnabled) return;
  try {
    const qp = buildQueryParamsKey(key);
    await db
      .insert(visaCache)
      .values({
        nationality: (key.nationality ?? null) as any,
        destination: (key.destination ?? null) as any,
        endpoint: key.endpoint,
        queryParams: qp,
        response,
        lastUpdated: new Date(),
      })
      .onConflictDoUpdate({
        target: [visaCache.queryParams],
        set: { response, lastUpdated: sql`now()` },
      });
  } catch (err) {
    console.warn("Visa cache write skipped:", (err as Error).message);
  }
}
