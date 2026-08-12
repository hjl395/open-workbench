import test from "node:test";
import assert from "node:assert/strict";
import { validateSpec } from "../packages/core/src/spec.mjs";

const base = {
  version: 1,
  identity: { title: "Test", role: "Ops", outcome: "Result" },
  workflows: [{ id: "review", name: "Review", steps: [{ id: "check", type: "check", title: "Check input" }] }],
  connectors: [{ id: "files", type: "local-files", permission: "read" }],
  dashboard: { metrics: [{ id: "rows", label: "Rows", operation: "count", format: "number" }], filters: [], charts: [] }
};

test("accepts a minimal workbench spec", () => assert.deepEqual(validateSpec(structuredClone(base)), base));

test("rejects credential fields in connectors", () => {
  const spec = structuredClone(base);
  spec.connectors[0].token = "secret";
  assert.throws(() => validateSpec(spec), /credential/);
});

test("rejects workflows without executable SOP steps", () => {
  const spec = structuredClone(base);
  spec.workflows[0].steps = [];
  assert.throws(() => validateSpec(spec), /at least one step/);
});
