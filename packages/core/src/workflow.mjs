const STEP_TYPES = new Set(["note", "check", "transform", "approval", "output"]);

export function validateWorkflow(workflow) {
  if (!workflow?.id || !/^[a-z0-9_-]+$/.test(workflow.id)) throw new Error("workflow id is invalid");
  if (!workflow.name?.trim()) throw new Error(`workflow ${workflow.id} needs a name`);
  if (!Array.isArray(workflow.steps) || workflow.steps.length === 0) throw new Error(`workflow ${workflow.id} needs at least one step`);
  const ids = new Set();
  for (const step of workflow.steps) {
    if (!step.id || ids.has(step.id)) throw new Error(`workflow ${workflow.id} has an invalid or duplicate step id`);
    if (!STEP_TYPES.has(step.type)) throw new Error(`step ${step.id} has an invalid type`);
    if (!step.title?.trim()) throw new Error(`step ${step.id} needs a title`);
    ids.add(step.id);
  }
  return workflow;
}

export function createRun(workflow, input = {}) {
  validateWorkflow(workflow);
  return {
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    workflowId: workflow.id,
    workflowName: workflow.name,
    status: "pending",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    inputSummary: Object.fromEntries(Object.entries(input).slice(0, 20).map(([key, value]) => [key, String(value).slice(0, 200)])),
    steps: workflow.steps.map((step) => ({ id: step.id, type: step.type, title: step.title, status: "pending", startedAt: null, finishedAt: null, result: null }))
  };
}

export function advanceRun(run) {
  if (["succeeded", "failed", "rejected"].includes(run.status)) return run;
  run.status = "running";
  for (const step of run.steps) {
    if (step.status === "waiting_approval") { run.status = "waiting_approval"; return run; }
    if (step.status !== "pending") continue;
    step.startedAt = new Date().toISOString();
    if (step.type === "approval") { step.status = "waiting_approval"; run.status = "waiting_approval"; return run; }
    step.status = "succeeded";
    step.result = step.type === "check" ? "检查已通过（模拟）" : step.type === "transform" ? "处理步骤已完成（模拟）" : step.type === "output" ? "产出已生成（模拟）" : "说明已记录";
    step.finishedAt = new Date().toISOString();
  }
  run.status = "succeeded";
  run.finishedAt = new Date().toISOString();
  return run;
}

export function resolveApproval(run, approved) {
  const step = run.steps.find((item) => item.status === "waiting_approval");
  if (!step) throw new Error("run is not waiting for approval");
  step.status = approved ? "succeeded" : "rejected";
  step.result = approved ? "用户已确认" : "用户已拒绝";
  step.finishedAt = new Date().toISOString();
  if (!approved) { run.status = "rejected"; run.finishedAt = new Date().toISOString(); return run; }
  return advanceRun(run);
}
