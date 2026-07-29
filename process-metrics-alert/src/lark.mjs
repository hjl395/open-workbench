import { execFileSync } from "node:child_process";
import path from "node:path";

export function readSheet(config) {
  const args = ["sheets", "+csv-get", "--spreadsheet-token", config.workbookToken, "--sheet-id", config.sheetId, "--range", config.range, "--profile", config.profile];
  const executable = process.platform === "win32" ? "powershell.exe" : "lark-cli";
  const executableArgs = process.platform === "win32" ? ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(process.env.APPDATA, "npm", "lark-cli.ps1"), ...args] : args;
  const stdout = execFileSync(executable, executableArgs, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  const envelope = JSON.parse(stdout.slice(stdout.indexOf("{"), stdout.lastIndexOf("}") + 1));
  if (!envelope.ok) throw new Error(envelope.error?.message || "飞书读取失败");
  return { csv: envelope.data.annotated_csv, revision: envelope.data.revision, actualRange: envelope.data.actual_range };
}
