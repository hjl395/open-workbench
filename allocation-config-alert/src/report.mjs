import fs from "node:fs";
import path from "node:path";

const cell = (value) => String(value ?? "").replaceAll("|", "\\|");
const csv = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export function renderMarkdown(result) {
  const lines = [`# ${result.period}期放量配置核查`, "", `- 生成时间：${result.generatedAt}`, `- 检查行数：${result.counts.rows}`, `- 确定错误：${result.counts.errors}`, `- 需要复核：${result.counts.reviews}`, `- 样本不足：${result.counts.insufficientSamples}`, "", "## 异常", "", "| 级别 | 销售 | 分组 | 表格行 | 说明 |", "|---|---|---|---:|---|"];
  if (!result.anomalies.length) lines.push("| - | - | - | - | 未发现配置问题 |");
  else result.anomalies.forEach((item) => lines.push(`| ${item.severity === "red" ? "确定错误" : "需要复核"} | ${cell(item.salesperson)} | ${cell(item.group)} | ${item.sheetRow || "-"} | ${cell(item.reason)} |`));
  lines.push("", "## 样本不足（不参与ROI排名）", "", "| 销售 | 分组 | 当期例子数 | 当期ROI |", "|---|---|---:|---:|");
  if (!result.insufficientSamples.length) lines.push("| - | - | - | - |"); else result.insufficientSamples.forEach((item) => lines.push(`| ${cell(item.salesperson)} | ${cell(item.group)} | ${item.examples} | ${item.roi} |`));
  return `${lines.join("\n")}\n`;
}

export function writeOutputs(root, result) {
  const stamp = result.generatedAt.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"); const dir = path.join(root, "reports", `${result.period}期-${stamp}`); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "result.json"), `${JSON.stringify(result, null, 2)}\n`); fs.writeFileSync(path.join(dir, "report.md"), renderMarkdown(result));
  const header = ["severity", "type", "salesperson", "group", "sheet_row", "reason", "details_json"];
  const body = result.anomalies.map((item) => [item.severity, item.type, item.salesperson, item.group, item.sheetRow, item.reason, JSON.stringify(item.details || {})].map(csv).join(","));
  fs.writeFileSync(path.join(dir, "anomalies.csv"), `\uFEFF${header.join(",")}\n${body.join("\n")}\n`); return dir;
}
