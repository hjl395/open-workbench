#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rowsFromCsv } from "./csv.mjs";
import { analyze } from "./engine.mjs";
import { fetchAllocationRows } from "./lark.mjs";
import { writeOutputs } from "./report.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(fs.readFileSync(path.join(root, "config", "default.json"), "utf8"));
const argv = process.argv.slice(2); const periodIndex = argv.indexOf("--period"); const period = Number(periodIndex >= 0 ? argv[periodIndex + 1] : 0);
if (!period) { console.error("请使用 --period 指定投放期数"); process.exitCode = 2; }
else {
  try { const source = fetchAllocationRows(config, period); const rows = rowsFromCsv(source.annotatedCsv, period); if (!rows.length) throw new Error(`${period}期没有放量目标数据`); const result = analyze(rows, period, config); result.source.revision = source.revision; const dir = writeOutputs(root, result); console.log(`${period}期放量配置报告: ${dir}`); console.log(`确定错误 ${result.counts.errors}，需要复核 ${result.counts.reviews}，样本不足 ${result.counts.insufficientSamples}`); }
  catch (error) { console.error(error.stack || error.message); process.exitCode = 1; }
}
