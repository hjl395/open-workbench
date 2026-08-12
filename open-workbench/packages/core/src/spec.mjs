const OPS = new Set(["sum", "count", "count_distinct", "average", "ratio"]);
const FORMATS = new Set(["number", "currency", "percent"]);
const PERMISSIONS = new Set(["none", "read", "write", "high-risk-write"]);
import { validateWorkflow } from "./workflow.mjs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function validateSpec(spec, inspection = null) {
  assert(spec?.version === 1, "spec.version must be 1");
  assert(spec.identity?.title?.trim(), "identity.title is required");
  assert(spec.identity?.role?.trim(), "identity.role is required");
  assert(spec.identity?.outcome?.trim(), "identity.outcome is required");
  assert(Array.isArray(spec.workflows), "workflows must be an array");
  for (const workflow of spec.workflows) validateWorkflow(workflow);
  assert(Array.isArray(spec.connectors), "connectors must be an array");
  assert(Array.isArray(spec.dashboard?.metrics), "dashboard.metrics must be an array");
  assert(Array.isArray(spec.dashboard?.filters), "dashboard.filters must be an array");
  assert(Array.isArray(spec.dashboard?.charts), "dashboard.charts must be an array");

  for (const connector of spec.connectors) {
    assert(connector.id && connector.type, "connector id and type are required");
    assert(PERMISSIONS.has(connector.permission ?? "none"), `invalid permission for connector ${connector.id}`);
    assert(!Object.keys(connector).some((key) => /(token|secret|password|cookie)/i.test(key)), `connector ${connector.id} contains a credential field`);
  }

  const fields = new Set(inspection?.columns?.map((column) => column.name) ?? spec.data?.columns?.map((column) => column.name) ?? []);
  const metrics = new Map();
  for (const metric of spec.dashboard.metrics) {
    assert(/^[a-z][a-z0-9_-]*$/.test(metric.id ?? ""), `invalid metric id ${metric.id ?? ""}`);
    assert(metric.label?.trim(), `metric ${metric.id} needs a label`);
    assert(OPS.has(metric.operation), `metric ${metric.id} has an invalid operation`);
    assert(FORMATS.has(metric.format ?? "number"), `metric ${metric.id} has an invalid format`);
    if (metric.operation === "ratio") {
      assert(metrics.has(metric.numerator) && metrics.has(metric.denominator), `metric ${metric.id} must reference earlier metrics`);
    } else if (metric.operation !== "count" || metric.field) {
      assert(!fields.size || fields.has(metric.field), `metric ${metric.id} references unknown field ${metric.field}`);
    }
    metrics.set(metric.id, metric);
  }
  return spec;
}
