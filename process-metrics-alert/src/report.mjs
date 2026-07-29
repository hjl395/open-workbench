import fs from "node:fs";
import path from "node:path";

const pct = (value) => value == null ? "-" : `${(value * 100).toFixed(2)}%`;
function stamp(date) { const pad = (value) => String(value).padStart(2, "0"); return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`; }

export function writeReport(root, result, reportsPath) {
  const directory = path.join(root, reportsPath, `${result.period}期-${stamp(new Date(result.generatedAt))}`); fs.mkdirSync(directory, { recursive: true });
  const lines = [`# ${result.period}期学习过程指标检查`, "", `- 生成时间：${result.generatedAt}`, `- 历史基准：${result.historyPeriods.join("、")}期（同组近5期平均）`, `- 数据质量：${result.qualityPassed ? "通过" : "未通过"}`, "", `## 异常汇总`, "", `红色 ${result.counts.red} 项，黄色 ${result.counts.yellow} 项。`, "", "| 分级 | 小组 | 指标 | 当前值 | 近5期均值 | 差值 | 原因 |", "|---|---|---|---:|---:|---:|---|"];
  if (!result.anomalies.length) lines.push("| - | - | - | - | - | - | 暂无异常 |");
  for (const item of result.anomalies) lines.push(`| ${item.severity} | ${item.group} | ${item.metric} | ${pct(item.current)} | ${pct(item.baseline)} | ${item.delta == null ? "-" : `${(item.delta * 100).toFixed(2)}pp`} | ${item.reason} |`);
  const reminder = result.anomalies.map((item) => `${item.group}组｜${item.metric}：当前${pct(item.current)}，近5期均值${pct(item.baseline)}。${item.reason}。`).join("\n") || "本期当前已开放的学习过程指标暂无异常。";
  fs.writeFileSync(path.join(directory, "result.json"), `${JSON.stringify(result, null, 2)}\n`, "utf8"); fs.writeFileSync(path.join(directory, "report.md"), `${lines.join("\n")}\n`, "utf8"); fs.writeFileSync(path.join(directory, "reminder.txt"), `${reminder}\n`, "utf8");
  return directory;
}
