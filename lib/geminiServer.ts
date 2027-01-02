import { GoogleGenAI } from "@google/genai";

export const PRIMARY_MODEL = "gemini-helium";
export const FALLBACK_MODEL = "gemini-3.5-flash-lite";
export const CANDIDATE_MODELS = [PRIMARY_MODEL, FALLBACK_MODEL] as const;

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

const rateBuckets = new Map<string, number[]>();

export function checkUserRateLimit(
  userId: string,
  scope: "chat" | "report" | "sheets_parse" | "sheets_ai_map" | "sheets_export" | "feedback" | "web_search",
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const key = `${scope}:${userId}`;
  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = (rateBuckets.get(key) || []).filter((ts) => ts > windowStart);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateBuckets.set(key, timestamps);

  // Periodic cleanup to keep memory bounded
  if (rateBuckets.size > 500) {
    for (const [bucketKey, vals] of rateBuckets.entries()) {
      const fresh = vals.filter((ts) => ts > windowStart);
      if (fresh.length === 0) {
        rateBuckets.delete(bucketKey);
      } else {
        rateBuckets.set(bucketKey, fresh);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}
