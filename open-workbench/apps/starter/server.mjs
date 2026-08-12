#!/usr/bin/env node
import { createServer } from "node:http";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { advanceRun, createRun, resolveApproval } from "./workflow.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const runsRoot = path.join(root, "data", "runs");
const portArg = process.argv.indexOf("--port");
const port = Number(portArg >= 0 ? process.argv[portArg + 1] : 4177);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Port must be between 1024 and 65535");

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const json = (response, status, value) => { response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }); response.end(JSON.stringify(value)); };
async function body(request) { const chunks = []; let size = 0; for await (const chunk of request) { size += chunk.length; if (size > 65536) throw new Error("Request is too large"); chunks.push(chunk); } return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}; }
async function spec() { return JSON.parse(await readFile(path.join(root, "workbench.spec.json"), "utf8")); }
async function saveRun(run) { await mkdir(runsRoot, { recursive: true }); await writeFile(path.join(runsRoot, `${run.id}.json`), `${JSON.stringify(run, null, 2)}\n`, "utf8"); return run; }
async function loadRun(id) { if (!/^run-[a-z0-9-]+$/.test(id)) throw new Error("Invalid run id"); return JSON.parse(await readFile(path.join(runsRoot, `${id}.json`), "utf8")); }
async function listRuns() { await mkdir(runsRoot, { recursive: true }); const files = (await readdir(runsRoot)).filter((file) => /^run-[a-z0-9-]+\.json$/.test(file)); const runs = await Promise.all(files.map(async (file) => JSON.parse(await readFile(path.join(runsRoot, file), "utf8")))); return runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 50); }

const server = createServer(async (request, response) => {
  if (!new Set([`127.0.0.1:${port}`, `localhost:${port}`]).has(request.headers.host)) return response.writeHead(403).end("Forbidden");
  try {
    if (request.method === "GET" && request.url === "/api/workbench") {
      const [workbenchSpec, rows, metadata, runs] = await Promise.all([spec(), readFile(path.join(root, "data", "private", "rows.json"), "utf8"), readFile(path.join(root, "project-metadata.json"), "utf8"), listRuns()]);
      return json(response, 200, { spec: workbenchSpec, rows: JSON.parse(rows), metadata: JSON.parse(metadata), runs });
    }
    if (request.method === "POST" && request.url?.startsWith("/api/workflows/") && request.url.endsWith("/runs")) {
      const workflowId = decodeURIComponent(request.url.split("/")[3]);
      const workflow = (await spec()).workflows.find((item) => item.id === workflowId);
      if (!workflow) return json(response, 404, { error: "未找到工作流" });
      return json(response, 201, await saveRun(advanceRun(createRun(workflow, (await body(request)).input))));
    }
    const approvalMatch = request.url?.match(/^\/api\/runs\/(run-[a-z0-9-]+)\/approval$/);
    if (request.method === "POST" && approvalMatch) {
      const payload = await body(request); const run = await loadRun(approvalMatch[1]);
      return json(response, 200, await saveRun(resolveApproval(run, payload.approved === true)));
    }
    if (request.method !== "GET") return response.writeHead(405).end("Method Not Allowed");
    const requested = request.url === "/" ? "/index.html" : request.url;
    if (!/^\/(index\.html|app\.js|styles\.css)$/.test(requested)) return response.writeHead(404).end("Not Found");
    const filePath = path.join(root, "public", requested.slice(1));
    response.writeHead(200, { "content-type": `${types[path.extname(filePath)]}; charset=utf-8`, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    response.end(await readFile(filePath));
  } catch (error) { json(response, 400, { error: error.message }); }
});

server.listen(port, "127.0.0.1", () => console.log(`Open Workbench running at http://127.0.0.1:${port}`));
