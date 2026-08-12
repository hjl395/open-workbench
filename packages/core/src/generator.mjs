import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./csv.mjs";
import { normalize } from "./data.mjs";
import { sha256 } from "./inspect.mjs";
import { validateSpec } from "./spec.mjs";

const templateDirectory = fileURLToPath(new URL("../../../apps/starter/", import.meta.url));
const workflowModule = fileURLToPath(new URL("./workflow.mjs", import.meta.url));

async function assertNewDirectory(directory) {
  try {
    await mkdir(directory, { recursive: false });
  } catch (error) {
    if (error.code === "EEXIST") throw new Error(`Refusing to overwrite existing directory: ${directory}`);
    throw error;
  }
}

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "workbench";
}

function workbenchMarkdown(spec) {
  const lines = [
    `# ${spec.identity.title}`,
    "",
    `- Role: ${spec.identity.role}`,
    `- Outcome: ${spec.identity.outcome}`,
    "",
    "## Workflows",
    ""
  ];
  for (const workflow of spec.workflows) {
    lines.push(`- ${workflow.name} (${workflow.trigger || workflow.schedule || "按需"}): ${workflow.output || workflow.purpose || ""}`);
    for (const step of workflow.steps) lines.push(`  - [${step.type}] ${step.title}`);
  }
  lines.push("", "## Connectors", "");
  for (const connector of spec.connectors) lines.push(`- ${connector.id}: ${connector.permission || "none"}`);
  return `${lines.join("\n")}\n`;
}

export async function generateWorkbench({ specPath, outputRoot }) {
  const absoluteSpec = path.resolve(specPath);
  const spec = JSON.parse(await readFile(absoluteSpec, "utf8"));
  let inspection = null;
  let rows = [];
  if (spec.data?.inspectionReport) {
    const inspectionPath = path.resolve(path.dirname(absoluteSpec), spec.data.inspectionReport);
    inspection = JSON.parse(await readFile(inspectionPath, "utf8"));
    if (await sha256(inspection.source.absolutePath) !== inspection.source.sha256) {
      throw new Error("Source data changed after inspection; inspect it again before generation");
    }
    validateSpec(spec, inspection);
    const parsed = parseCsv(await readFile(inspection.source.absolutePath, "utf8"));
    rows = normalize(parsed.records, inspection.columns, spec.data.dateColumn);
  } else validateSpec(spec);

  const target = path.resolve(outputRoot, `${slug(spec.identity.title)}-${Date.now()}`);
  await mkdir(path.dirname(target), { recursive: true });
  await assertNewDirectory(target);
  await cp(templateDirectory, target, { recursive: true });
  await cp(workflowModule, path.join(target, "workflow.mjs"));
  await mkdir(path.join(target, "data", "private"), { recursive: true });
  await writeFile(path.join(target, "workbench.spec.json"), `${JSON.stringify(spec, null, 2)}\n`, "utf8");
  await writeFile(path.join(target, "WORKBENCH.md"), workbenchMarkdown(spec), "utf8");
  await writeFile(path.join(target, "data", "private", "rows.json"), `${JSON.stringify(rows)}\n`, "utf8");
  await mkdir(path.join(target, "data", "runs"), { recursive: true });
  await writeFile(path.join(target, ".gitignore"), "connections.local.json\ndata/private/\ndata/runs/\n*.log\n.env*\n", "utf8");
  await writeFile(path.join(target, "project-metadata.json"), `${JSON.stringify({ generatedAt: new Date().toISOString(), sourceSha256: inspection?.source.sha256 ?? null, rowCount: rows.length, generatorVersion: "0.1.0" }, null, 2)}\n`, "utf8");
  return { projectDirectory: target, startCommand: `node ${JSON.stringify(path.join(target, "server.mjs"))}`, url: "http://127.0.0.1:4177" };
}
