#!/usr/bin/env node
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectCsv } from "./inspect.mjs";
import { diagnoseConnectors } from "./doctor.mjs";
import { generateWorkbench } from "./generator.mjs";
import { validateProject } from "./validate.mjs";

function args(argv) {
  const output = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index].startsWith("--")) output[argv[index].slice(2)] = argv[index + 1]?.startsWith("--") ? true : argv[++index];
    else output._.push(argv[index]);
  }
  return output;
}

async function main() {
  const input = args(process.argv.slice(2));
  const command = input._[0];
  if (command === "inspect") {
    if (!input.input) throw new Error("--input is required");
    const report = await inspectCsv(input.input);
    const output = path.resolve(input.output || `${input.input}.inspection.json`);
    await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    console.log(JSON.stringify({ ok: true, reportPath: output, report }));
  } else if (command === "doctor") console.log(JSON.stringify({ ok: true, ...(await diagnoseConnectors()) }, null, 2));
  else if (command === "generate") {
    if (!input.spec || !input["output-root"]) throw new Error("--spec and --output-root are required");
    const result = await generateWorkbench({ specPath: input.spec, outputRoot: input["output-root"] });
    const receipt = await validateProject(result.projectDirectory);
    console.log(JSON.stringify({ ok: receipt.ok, ...result, validationReceipt: path.join(result.projectDirectory, "validation-receipt.json") }, null, 2));
  } else if (command === "validate") {
    if (!input.project) throw new Error("--project is required");
    const receipt = await validateProject(input.project);
    console.log(JSON.stringify(receipt, null, 2));
    if (!receipt.ok) process.exitCode = 1;
  } else if (command === "demo") {
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    const report = await inspectCsv(path.join(root, "examples", "content-operations", "data.csv"));
    const inspectionPath = path.join(root, "examples", "content-operations", "inspection-report.json");
    await writeFile(inspectionPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    const result = await generateWorkbench({ specPath: path.join(root, "examples", "content-operations", "workbench.spec.json"), outputRoot: path.join(root, "generated") });
    const receipt = await validateProject(result.projectDirectory);
    console.log(JSON.stringify({ ok: receipt.ok, ...result }, null, 2));
  } else if (command === "validate-repo") {
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    const required = ["README.md", "LICENSE", "NOTICE.md", "AGENTS.md", "workbench.schema.json", "apps/configurator/server.mjs", "apps/starter/server.mjs", "adapters/codex/build-open-workbench/SKILL.md", "adapters/workbuddy/SKILL.md"];
    for (const file of required) await access(path.join(root, file));
    const skill = await readFile(path.join(root, "adapters/codex/build-open-workbench/SKILL.md"), "utf8");
    if (/TODO/.test(skill)) throw new Error("Codex skill still contains TODO markers");
    console.log(JSON.stringify({ ok: true, requiredFiles: required.length }));
  } else throw new Error("Commands: inspect, doctor, generate, validate, demo, validate-repo");
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: { message: error.message } }));
  process.exitCode = 1;
});
