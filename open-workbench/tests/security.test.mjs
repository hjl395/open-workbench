import test from "node:test";
import assert from "node:assert/strict";
import { scanColumns, redact } from "../packages/core/src/security.mjs";

test("blocks credentials and warns about personal data", () => {
  const result = scanColumns(["phone", "api_token"], [{ phone: "13800000000", api_token: "x" }]);
  assert.equal(result.blocked[0].field, "api_token");
  assert.equal(result.warnings[0].field, "phone");
});

test("redacts credential keys", () => {
  assert.deepEqual(redact({ token: "secret", title: "ok" }), { token: "[REDACTED]", title: "ok" });
});
