import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { parseCsv } from "./csv.mjs";
import { inferType } from "./data.mjs";
import { scanColumns } from "./security.mjs";

export async function sha256(filePath) {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

export async function inspectCsv(filePath) {
  const absolutePath = path.resolve(filePath);
  const info = await stat(absolutePath);
  if (info.size > 10 * 1024 * 1024) throw new Error("CSV exceeds the 10 MB MVP limit");
  const { headers, records } = parseCsv(await readFile(absolutePath, "utf8"));
  if (records.length > 50000 || headers.length > 100) throw new Error("CSV exceeds the 50,000 row or 100 column MVP limit");
  const privacy = scanColumns(headers, records);
  if (privacy.blocked.length) throw new Error(`CSV contains blocked credential-like data: ${privacy.blocked.map((item) => item.field).join(", ")}`);
  const columns = headers.map((name) => {
    const values = records.map((record) => record[name]);
    const present = values.filter((value) => value.trim());
    return {
      name,
      type: inferType(values),
      emptyCount: values.length - present.length,
      distinctCount: new Set(present).size,
      samples: [...new Set(present)].slice(0, 3)
    };
  });
  return {
    version: 1,
    source: { absolutePath, bytes: info.size, sha256: await sha256(absolutePath) },
    rowCount: records.length,
    columns,
    privacy,
    inspectedAt: new Date().toISOString()
  };
}
