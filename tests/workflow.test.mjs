import test from "node:test";
import assert from "node:assert/strict";
import { advanceRun, createRun, resolveApproval } from "../packages/core/src/workflow.mjs";

const workflow = { id: "daily-review", name: "Daily review", steps: [
  { id: "check", type: "check", title: "Check input" },
  { id: "approval", type: "approval", title: "Approve result" },
  { id: "output", type: "output", title: "Create output" }
] };

test("pauses a simulated run at an approval step and resumes", () => {
  const run = advanceRun(createRun(workflow, { period: "today" }));
  assert.equal(run.status, "waiting_approval");
  assert.equal(run.steps[0].status, "succeeded");
  assert.equal(run.steps[2].status, "pending");
  resolveApproval(run, true);
  assert.equal(run.status, "succeeded");
  assert.equal(run.steps[2].status, "succeeded");
});

test("stops a simulated run when approval is rejected", () => {
  const run = advanceRun(createRun(workflow));
  resolveApproval(run, false);
  assert.equal(run.status, "rejected");
  assert.equal(run.steps[2].status, "pending");
});
