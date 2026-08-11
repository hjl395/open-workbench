#!/usr/bin/env node
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const portArg = process.argv.indexOf("--port");
const port = Number(portArg >= 0 ? process.argv[portArg + 1] : 4177);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Port must be between 1024 and 65535");

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (request, response) => {
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  if (!allowedHosts.has(request.headers.host)) return response.writeHead(403).end("Forbidden");
  if (request.method !== "GET") return response.writeHead(405).end("Method Not Allowed");
  try {
    if (request.url === "/api/workbench") {
      const [spec, rows, metadata] = await Promise.all([
        readFile(path.join(root, "workbench.spec.json"), "utf8"),
        readFile(path.join(root, "data", "private", "rows.json"), "utf8"),
        readFile(path.join(root, "project-metadata.json"), "utf8")
      ]);
      response.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      return response.end(JSON.stringify({ spec: JSON.parse(spec), rows: JSON.parse(rows), metadata: JSON.parse(metadata) }));
    }
    const requested = request.url === "/" ? "/index.html" : request.url;
    if (!/^\/(index\.html|app\.js|styles\.css)$/.test(requested)) return response.writeHead(404).end("Not Found");
    const filePath = path.join(root, "public", requested.slice(1));
    response.writeHead(200, { "content-type": `${types[path.extname(filePath)]}; charset=utf-8`, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    response.end(await readFile(filePath));
  } catch (error) {
    response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: "The local workbench could not load its project files." }));
  }
});

server.listen(port, "127.0.0.1", () => console.log(`Open Workbench running at http://127.0.0.1:${port}`));
