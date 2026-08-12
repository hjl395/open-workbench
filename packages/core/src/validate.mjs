import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { validateSpec } from "./spec.mjs";
import { redact } from "./security.mjs";

export async function validateProject(projectDirectory) {
  const root = path.resolve(projectDirectory);
  const checks = [];
  for (const file of ["workbench.spec.json", "WORKBENCH.md", "server.mjs", "workflow.mjs", "public/index.html", "public/app.js", "public/styles.css", "data/runs"]) {
    try {
      await access(path.join(root, file));
      checks.push({ id: `file:${file}`, ok: true });
    } catch {
      checks.push({ id: `file:${file}`, ok: false, message: "missing" });
    }
  }
  try {
    validateSpec(JSON.parse(await readFile(path.join(root, "workbench.spec.json"), "utf8")));
    checks.push({ id: "spec", ok: true });
  } catch (error) {
    checks.push({ id: "spec", ok: false, message: error.message });
  }
  const receipt = redact({
    version: 1,
    generatedAt: new Date().toISOString(),
    ok: checks.every((check) => check.ok),
    checks
  });
  await writeFile(path.join(root, "validation-receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`, "utf8");
  return receipt;
}
