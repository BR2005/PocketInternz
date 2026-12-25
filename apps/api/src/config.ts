import { config } from "dotenv";
import { resolve } from "node:path";
import { randomBytes } from "crypto";
export const root = resolve(__dirname, "../../..");
config({ path: resolve(root, ".env"), quiet: true });
export const env = process.env;
export const local =
  env.NODE_ENV !== "production" && (env.APP_MODE ?? "local") === "local";
export function required(key: string) {
  const v = env[key];
  if (!v) throw Error("Missing " + key);
  return v;
}
export const secret = (key: string) =>
  local ? env[key] || randomBytes(48).toString("hex") : required(key);
export const jwtKey = secret("JWT_SECRET");
export const origin = (
  local ? env.PUBLIC_URL || "http://localhost:5173" : required("PUBLIC_URL")
).replace(/\/$/, "");
export const dir = resolve(root, env.DATA_DIR || ".local");

function integer(key: string, fallback: number, max: number, min = 1) {
  const n = Number(env[key] ?? fallback);
  if (!Number.isInteger(n) || n < min || n > max)
    throw Error(key + " must be an integer from " + min + " to " + max);
  return n;
}
export const limits = {
  students: integer("MAX_ACTIVE_STUDENTS", 100, 100000),
  attempts: integer("MAX_SUBMISSIONS_PER_TASK", 3, 100),
  screenshot: integer("MAX_SCREENSHOT_SIZE_KB", 800, 800),
  dailyAI: integer("AI_DAILY_LIMIT", 10, 10000, 0),
  price: integer("CERTIFICATE_PRICE_INR", 100, 100000),
  pool: integer("PG_POOL_SIZE", 3, 20),
  storage: integer("EVIDENCE_BUDGET_MB", 850, 100000),
};
integer("PORT", 3000, 65535);
export const hops = integer("TRUST_PROXY_HOPS", 0, 5, 0);
const requested = env.EVALUATION_MODE || "MANUAL";
if (!["MANUAL", "AI_ASSISTED", "AUTOMATED"].includes(requested))
  throw Error("Set EVALUATION_MODE to MANUAL, AI_ASSISTED or AUTOMATED");
export const redisUrl =
  env.REDIS_URL &&
  URL.canParse(env.REDIS_URL) &&
  /^rediss?:\/\//.test(env.REDIS_URL)
    ? env.REDIS_URL
    : undefined;
if (env.REDIS_URL && !redisUrl)
  console.warn("Invalid REDIS_URL. Using PostgreSQL queue.");
export const mode =
  env.AI_EVALUATION_ENABLED === "true" &&
  env.EVALUATOR_URL &&
  URL.canParse(env.EVALUATOR_URL) &&
  (local || new URL(env.EVALUATOR_URL).protocol === "https:") &&
  env.EVALUATOR_SECRET &&
  limits.dailyAI &&
  (requested !== "AUTOMATED" || env.ISOLATED_BROWSER_ENABLED === "true")
    ? requested
    : "MANUAL";
if (requested !== mode)
  console.warn(
    "Using MANUAL review. Check AI flags, evaluator credentials and daily limit.",
  );
export const mailEnabled = local || !!(env.RESEND_API_KEY && env.EMAIL_FROM);
const key = env.RAZORPAY_KEY_ID;
const ready = key && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET;
export const billing =
  local && !key
    ? "local"
    : ready &&
        ((key.startsWith("rzp_test_") &&
          (local || env.APP_MODE === "staging")) ||
          (!local &&
            env.APP_MODE === "production" &&
            env.NODE_ENV === "production" &&
            env.LIVE_PAYMENTS_ENABLED === "true" &&
            key.startsWith("rzp_live_")))
      ? "razorpay"
      : "disabled";
export const testPayments =
  billing === "razorpay" && !!key?.startsWith("rzp_test_");
if (billing === "disabled")
  console.warn(
    "Payments disabled. Configure matching Razorpay keys and webhook secret. Use APP_MODE=staging for test keys. Live mode requires explicit production activation.",
  );
export const supabase = env.STORAGE_PROVIDER === "supabase";
if (!local) {
  if (
    !origin.startsWith("https://") ||
    new URL(origin).origin !== origin ||
    jwtKey.length < 32
  )
    throw Error(
      "Set HTTPS PUBLIC_URL (origin only) and strong JWT_SECRET of 32+ characters",
    );
  required("DATABASE_URL");
  if (
    env.STORAGE_PROVIDER &&
    !["supabase", "r2"].includes(env.STORAGE_PROVIDER)
  )
    throw Error("Set STORAGE_PROVIDER=supabase or r2");
  for (const k of supabase
    ? [
        "SUPABASE_S3_ENDPOINT",
        "SUPABASE_S3_REGION",
        "SUPABASE_S3_KEY",
        "SUPABASE_S3_SECRET",
        "SUPABASE_BUCKET",
      ]
    : ["R2_BUCKET", "R2_ENDPOINT", "R2_KEY", "R2_SECRET"])
    required(k);
  if (
    new URL(required(supabase ? "SUPABASE_S3_ENDPOINT" : "R2_ENDPOINT"))
      .protocol !== "https:"
  )
    throw Error("Storage endpoint requires HTTPS");
  if (!mailEnabled)
    console.warn(
      "Email disabled. Configure GOOGLE_CLIENT_ID for sign-in or RESEND_API_KEY and EMAIL_FROM for registration.",
    );
}
