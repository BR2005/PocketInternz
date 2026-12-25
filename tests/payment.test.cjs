const test = require("node:test"),
  assert = require("node:assert/strict");
const { createHmac, randomBytes } = require("crypto");
const { verifySignature, credentialId } = require("../apps/api/dist/payments");
test("raw payment signature and credential format", () => {
  const key = randomBytes(32).toString("hex"),
    raw = Buffer.from('{"test":true}'),
    sig = createHmac("sha256", key).update(raw).digest("hex");
  verifySignature(raw, sig, key);
  assert.throws(() => verifySignature(raw + " ", sig, key));
  assert.match(credentialId("WD"), /^PIZ-\d{4}-WD-[A-F0-9]{20}$/);
});
