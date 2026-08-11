const form = document.querySelector("#setupForm");
const steps = [...document.querySelectorAll(".step")];
const navSteps = [...document.querySelectorAll("ol li")];
const progress = [...document.querySelectorAll(".progress i")];
const titles = [
  ["你的岗位负责什么结果？", "用工作语言描述，不需要考虑页面长什么样。"],
  ["哪些工作会反复发生？", "把触发时间、工作动作和最终产出写清楚。"],
  ["哪些数字支撑你的判断？", "数据连接是可选的，指标口径必须明确。"],
  ["需要连接哪些工作工具？", "所有外部连接默认关闭或只读，之后可以随时调整。"]
];
let step = 0;

function showStep() {
  steps.forEach((item, index) => item.classList.toggle("active", index === step));
  navSteps.forEach((item, index) => item.classList.toggle("active", index === step));
  progress.forEach((item, index) => item.classList.toggle("done", index <= step));
  document.querySelector("#stepCount").textContent = `${String(step + 1).padStart(2, "0")} / 04`;
  document.querySelector("#stepTitle").textContent = titles[step][0];
  document.querySelector("#stepHint").textContent = titles[step][1];
  document.querySelector("#back").disabled = step === 0;
  document.querySelector("#next").textContent = step === steps.length - 1 ? "生成工作台" : "继续";
}

function workflows(value) {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line, index) => {
    const [schedule, name, output] = line.split("｜").map((part) => part?.trim());
    return { id: `workflow-${index + 1}`, name: name || schedule, schedule: name ? schedule : "按需", output: output || "待补充" };
  });
}

function buildSpec(data) {
  const metrics = [];
  if (data.valueField) metrics.push({ id: "primary_value", label: "核心产出", operation: "sum", field: data.valueField, format: "number" });
  metrics.push({ id: "record_count", label: "记录数量", operation: "count", format: "number" });
  return {
    version: 1,
    identity: { title: data.title, role: data.role, audience: data.audience, outcome: data.outcome },
    workflows: workflows(data.workflows),
    connectors: [
      { id: "local-files", type: "local-files", label: "本地文件", permission: data.localFiles ? "read" : "none" },
      { id: "lark-cli", type: "lark-cli", label: "飞书 CLI", permission: data.lark ? "read" : "none", profile: null },
      { id: "wecom-cli", type: "wecom-cli", label: "企微 CLI", permission: data.wecom ? "read" : "none" }
    ],
    dashboard: {
      metrics,
      filters: data.categoryField ? [{ field: data.categoryField, label: "分类" }] : [],
      charts: data.valueField ? [{ type: "line", title: "核心产出趋势", dimension: "__month", metric: "primary_value" }] : []
    }
  };
}

async function generate() {
  const result = document.querySelector("#result");
  const button = document.querySelector("#next");
  const raw = Object.fromEntries(new FormData(form));
  raw.localFiles = form.elements.localFiles.checked;
  raw.lark = form.elements.lark.checked;
  raw.wecom = form.elements.wecom.checked;
  result.className = "";
  result.textContent = "正在检查规格、数据和安全边界…";
  button.disabled = true;
  try {
    const response = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ spec: buildSpec(raw), csvPath: raw.csvPath, dateColumn: raw.dateColumn }) });
    const payload = await response.json();
    if (!response.ok || !payload.ok) throw new Error(payload.error?.message || "生成验证未通过");
    result.className = "success";
    result.innerHTML = `工作台已生成并通过验证。<br><strong>${payload.projectDirectory}</strong><br>启动命令：<code>${payload.startCommand}</code>`;
  } catch (error) {
    result.className = "error";
    result.textContent = error.message;
  } finally { button.disabled = false; }
}

document.querySelector("#next").addEventListener("click", () => {
  const required = [...steps[step].querySelectorAll("[required]")];
  if (!required.every((field) => field.reportValidity())) return;
  if (step < steps.length - 1) { step += 1; showStep(); } else generate();
});
document.querySelector("#back").addEventListener("click", () => { if (step > 0) { step -= 1; showStep(); } });

fetch("/api/doctor").then((response) => response.json()).then((payload) => {
  document.querySelector("#doctor").innerHTML = payload.connectors.map((connector) => `<strong>${connector.label}</strong>：${connector.status}`).join("<br>");
}).catch(() => { document.querySelector("#doctor").textContent = "暂时无法完成工具检查，仍可生成不连接外部工具的工作台。"; });
showStep();
