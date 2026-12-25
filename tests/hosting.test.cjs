const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("Pages routes API requests to a fixed origin and forwards only the session cookie", async (t) => {
  const source = fs.readFileSync("apps/web/functions/api/[[path]].js", "utf8");
  const { onRequest } = await import(
    "data:text/javascript;base64," + Buffer.from(source).toString("base64")
  );
  const request = new Request("https://web.example.test/api/auth/refresh", {
    method: "POST",
    headers: {
      cookie: "theme=dark; refresh=fixture",
      authorization: "Bearer fixture",
    },
  });
  assert.equal((await onRequest({ request, env: {} })).status, 503);
  t.mock.method(global, "fetch", async (url, options) => {
    assert.equal(url.href, "https://api.example.test/api/auth/refresh");
    assert.equal(options.headers.get("cookie"), "refresh=fixture");
    assert.equal(options.headers.get("authorization"), "Bearer fixture");
    assert.equal(options.redirect, "manual");
    return new Response(null, {
      headers: { "set-cookie": "refresh=rotated; HttpOnly" },
    });
  });
  const response = await onRequest({
    request,
    env: { API_ORIGIN: "https://api.example.test" },
  });
  assert.match(response.headers.get("set-cookie"), /rotated/);
});

test("Supabase evidence signing uses private path-style S3 URLs with a 90 second lifetime", async () => {
  const { randomUUID } = require("node:crypto");
  Object.assign(process.env, {
    NODE_ENV: "production",
    APP_MODE: "production",
    JWT_SECRET: randomUUID(),
    PUBLIC_URL: "https://example.test",
    DATABASE_URL: "postgresql://localhost/test",
    STORAGE_PROVIDER: "supabase",
    SUPABASE_BUCKET: "evidence",
    SUPABASE_S3_ENDPOINT: "https://storage.example.test/storage/v1/s3",
    SUPABASE_S3_KEY: randomUUID(),
    SUPABASE_S3_SECRET: randomUUID(),
    SUPABASE_S3_REGION: "ap-south-1",
    RAZORPAY_KEY_ID: "",
    REDIS_URL: "",
  });
  const { signed } = require("../apps/api/dist/storage");
  const url = new URL(await signed("file-id"));
  assert.equal(url.pathname, "/storage/v1/s3/evidence/file-id");
  assert.equal(url.searchParams.get("X-Amz-Expires"), "90");
});
