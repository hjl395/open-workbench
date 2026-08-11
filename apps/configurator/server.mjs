#!/usr/bin/env node
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectCsv } from "../../packages/core/src/inspect.mjs";
import { generateWorkbench } from "../../packages/core/src/generator.mjs";
import { validateProject } from "../../packages/core/src/validate.mjs";
import { diagnoseConnectors } from "../../packages/core/src/doctor.mjs";
import { validateSpec } from "../../packages/core/src/spec.mjs";

const appRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(appRoot, "../..");
const port = Number(process.env.OPEN_WORKBENCH_PORT || 4180);
const outputRoot = path.join(repoRoot, "generated");
const workspaceRoot = path.join(repoRoot, ".workbench-drafts");
const contentTypes = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

async function body(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error("Request is too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sendJson(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  response.end(JSON.stringify(value));
}

const server = createServer(async (request, response) => {
  if (![ `127.0.0.1:${port}`, `localhost:${port}` ].includes(request.headers.host)) return response.writeHead(403).end("Forbidden");
  try {
    if (request.method === "GET" && request.url === "/api/doctor") return sendJson(response, 200, { ok: true, ...(await diagnoseConnectors()) });
    if (request.method === "POST" && request.url === "/api/generate") {
      const payload = await body(request);
      const spec = payload.spec;
      let inspection = null;
      await mkdir(workspaceRoot, { recursive: true });
      if (payload.csvPath?.trim()) {
        inspection = await inspectCsv(payload.csvPath.trim());
        const inspectionPath = path.join(workspaceRoot, `inspection-${Date.now()}.json`);
        await writeFile(inspectionPath, `${JSON.stringify(inspection, null, 2)}\n`, "utf8");
        spec.data = { inspectionReport: inspectionPath, dateColumn: payload.dateColumn || inspection.columns.find((column) => column.type === "date")?.name };
      }
      validateSpec(spec, inspection);
      const specPath = path.join(workspaceRoot, `spec-${Date.now()}.json`);
      await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
      const result = await generateWorkbench({ specPath, outputRoot });
      const receipt = await validateProject(result.projectDirectory);
      return sendJson(response, 201, { ok: receipt.ok, ...result, receipt });
    }
    if (request.method !== "GET") return response.writeHead(405).end("Method Not Allowed");
    const requested = request.url === "/" ? "/index.html" : request.url;
    if (!/^\/(index\.html|app\.js|styles\.css)$/.test(requested)) return response.writeHead(404).end("Not Found");
    const filePath = path.join(appRoot, "public", requested.slice(1));
    response.writeHead(200, { "content-type": `${contentTypes[path.extname(filePath)]}; charset=utf-8`, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    response.end(await readFile(filePath));
  } catch (error) {
    sendJson(response, 400, { ok: false, error: { message: error.message } });
  }
});

server.listen(port, "127.0.0.1", () => console.log(`Open Workbench setup at http://127.0.0.1:${port}`));
