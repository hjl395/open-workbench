import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectCsv } from "../packages/core/src/inspect.mjs";
import { generateWorkbench } from "../packages/core/src/generator.mjs";
import { validateProject } from "../packages/core/src/validate.mjs";

test("inspects, generates, and validates the synthetic example", async () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const example = path.join(root, "examples", "content-operations");
  const temporary = await mkdtemp(path.join(os.tmpdir(), "open-workbench-test-"));
  const report = await inspectCsv(path.join(example, "data.csv"));
  await writeFile(path.join(temporary, "inspection-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const sourceSpec = JSON.parse(await readFile(path.join(example, "workbench.spec.json"), "utf8"));
  sourceSpec.data.inspectionReport = "inspection-report.json";
  await writeFile(path.join(temporary, "workbench.spec.json"), `${JSON.stringify(sourceSpec, null, 2)}\n`);
  const generated = await generateWorkbench({ specPath: path.join(temporary, "workbench.spec.json"), outputRoot: path.join(temporary, "output") });
  const receipt = await validateProject(generated.projectDirectory);
  assert.equal(receipt.ok, true);
});
