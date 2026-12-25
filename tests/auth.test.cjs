const test = require("node:test");
const assert = require("node:assert/strict");
const { passwordHash } = require("../apps/api/dist/auth");
test("scrypt salts are distinct and reproducible", async () => {
  const p = "local-test-passphrase",
    hash = await passwordHash(p);
  assert.notEqual(hash, await passwordHash(p));
  assert.equal(await passwordHash(p, hash.split(":")[0]), hash);
});
