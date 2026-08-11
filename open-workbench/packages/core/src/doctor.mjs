import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function probe(command, args) {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, { windowsHide: true, timeout: 10000 });
    return { ok: true, output: `${stdout}${stderr}`.trim().slice(0, 2000) };
  } catch (error) {
    if (error.code === "ENOENT") return { ok: false, status: "not-installed", message: `${command} is not installed` };
    return { ok: false, status: "needs-attention", message: String(error.stderr || error.message).trim().slice(0, 2000) };
  }
}

export async function diagnoseConnectors() {
  const node = { id: "node", label: "Node.js", required: true, status: "connected", version: process.version };

  const larkVersion = await probe("lark-cli", ["--version"]);
  const lark = {
    id: "lark-cli",
    label: "Feishu / Lark CLI",
    required: false,
    status: larkVersion.ok ? "installed" : larkVersion.status,
    detail: larkVersion.ok ? larkVersion.output : larkVersion.message,
    profiles: [],
    note: "Personal and company Feishu use the same CLI with separate profiles and app authorization."
  };
  if (larkVersion.ok) {
    const status = await probe("lark-cli", ["auth", "status", "--json", "--verify"]);
    lark.status = status.ok ? "connected" : "not-authorized";
    lark.detail = status.ok ? status.output : status.message;
  }

  const wecomVersion = await probe("wecom-cli", ["--version"]);
  const wecom = {
    id: "wecom-cli",
    label: "WeCom CLI",
    required: false,
    status: wecomVersion.ok ? "installed" : wecomVersion.status,
    detail: wecomVersion.ok ? wecomVersion.output : wecomVersion.message
  };
  if (wecomVersion.ok) {
    const status = await probe("wecom-cli", ["auth", "show", "--auth-status"]);
    wecom.status = status.ok && /authorized/i.test(status.output) ? "connected" : "not-authorized";
    wecom.detail = status.ok ? status.output : status.message;
  }

  return { checkedAt: new Date().toISOString(), platform: process.platform, connectors: [node, lark, wecom] };
}
