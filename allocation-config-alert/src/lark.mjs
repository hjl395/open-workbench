import { execFileSync } from "node:child_process";
import path from "node:path";

export function fetchAllocationRows(config, period) {
  const cliArgs = ["sheets", "+csv-get", "--spreadsheet-token", config.spreadsheetToken, "--sheet-id", config.sheetId, "--range", "A1:AH201", "--max-chars", "500000", "--profile", config.profile];
  const executable = process.platform === "win32" ? "powershell.exe" : "lark-cli";
  const args = process.platform === "win32" ? ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(process.env.APPDATA, "npm", "lark-cli.ps1"), ...cliArgs] : cliArgs;
  const stdout = execFileSync(executable, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  const envelope = JSON.parse(stdout.slice(stdout.indexOf("{"), stdout.lastIndexOf("}") + 1));
  if (!envelope.ok) throw new Error(envelope.error?.message || "飞书读取失败");
  if (envelope.data?.has_more) throw new Error("飞书返回数据被截断，请扩大读取上限");
  return { annotatedCsv: envelope.data?.annotated_csv || "", revision: envelope.data?.revision, period };
}
