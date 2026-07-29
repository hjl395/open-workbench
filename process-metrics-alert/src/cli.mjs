#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { currentOperationPeriod, loadPeriods } from "./calendar.mjs";
import { parseAnnotatedMatrix } from "./csv.mjs";
import { analyze, parseMatrix } from "./engine.mjs";
import { readSheet } from "./lark.mjs";
import { writeReport } from "./report.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(fs.readFileSync(path.join(root, "config", "default.json"), "utf8"));
let period = null; let dryRun = false;
for (let index = 2; index < process.argv.length; index += 1) { if (process.argv[index] === "--period") period = Number(process.argv[++index]); else if (process.argv[index] === "--dry-run") dryRun = true; else throw new Error(`未知参数: ${process.argv[index]}`); }
if (!period) period = currentOperationPeriod(loadPeriods(config.calendarPaths, root), new Date());
if (!period) throw new Error("当前日期未匹配到运营期");
const source = readSheet(config); const result = analyze(parseMatrix(parseAnnotatedMatrix(source.csv)), period, config);
if (dryRun) console.log(JSON.stringify(result, null, 2)); else console.log(`${period}期报告已生成: ${path.basename(writeReport(root, result, config.reportsPath))}`);
