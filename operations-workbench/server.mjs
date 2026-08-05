import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const appDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(appDir, "..");
const tasksPath = path.join(appDir, "data", "tasks.json");
const settingsPath = path.join(appDir, "data", "settings.json");
const rulesPath = path.join(appDir, "data", "task-rules.json");
const customResourcesPath = path.join(appDir, "data", "custom-resources.json");
const incidentsPath = path.join(appDir, "data", "incidents.json");
const isProduction = process.argv.includes("--production");
const portArgIndex = process.argv.indexOf("--port");
const port = Number(portArgIndex >= 0 ? process.argv[portArgIndex + 1] : process.env.PORT || 4173);
const pad = (value) => String(value).padStart(2, "0");
const dateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function parseRange(year, range, anchorMonth) {
  const [[startMonth, startDay], [endMonth, endDay]] = range.split("-").map((part) => part.split(".").map(Number));
  let startYear = year;
  let endYear = year;
  if (anchorMonth === 1 && startMonth === 12) startYear -= 1;
  if (anchorMonth === 12 && endMonth === 1) endYear += 1;
  if (endMonth < startMonth && endYear === startYear) endYear += 1;
  return { start: `${startYear}-${pad(startMonth)}-${pad(startDay)}`, end: `${endYear}-${pad(endMonth)}-${pad(endDay)}` };
}

async function loadCalendar() {
  const html = await fs.readFile(path.join(projectDir, "2026-data-analysis-calendar.html"), "utf8");
  const periods = [];
  const pattern = /data-issue="(\d+)"[^>]*><td>\d+期<\/td><td>(\d{4})<\/td><td>(\d+)月<\/td><td>(\d{2}\.\d{2}-\d{2}\.\d{2})<\/td><td>(\d{2}\.\d{2}-\d{2}\.\d{2})<\/td>/g;
  for (const match of html.matchAll(pattern)) {
    const period = Number(match[1]);
    const year = Number(match[2]);
    const anchorMonth = Number(match[3]);
    periods.push({ period, year, anchorMonth, deliveryRange: match[4], operationRange: match[5], delivery: parseRange(year, match[4], anchorMonth), operation: parseRange(year, match[5], anchorMonth), special: period === 296 });
  }
  if (!periods.length) throw new Error("日历中未解析到期数映射");
  return periods;
}

async function readJson(filePath, fallback) {
  try { return JSON.parse(await fs.readFile(filePath, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return fallback; throw error; }
}

async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fs.rename(temporary, filePath);
}

function currentPeriods(periods, today) {
  return {
    delivery: periods.find((item) => item.delivery.start <= today && today <= item.delivery.end) || null,
    operation: periods.find((item) => item.operation.start <= today && today <= item.operation.end) || null
  };
}

const defaultRules = [
  { id: "weekday-volume", name: "工作日放量检查", enabled: true, weekdays: [1, 2, 3, 4, 5], periodType: "delivery", titleTemplate: "检查 {period} 期放量进度", note: "核对缺量、支付成功率和渠道异常。", resourceIds: ["data-master", "data-followup", "report-volume"] },
  { id: "monday-cost", name: "周一切换每期成本", enabled: true, weekdays: [1], periodType: "operation", titleTemplate: "切换 {period} 期每期成本", note: "核对 B3 与透视表期数，检查四项汇总。", resourceIds: ["data-master"] },
  { id: "monday-performance", name: "周一核对上一运营期业绩", enabled: true, weekdays: [1], periodType: "previousOperation", titleTemplate: "核对 {period} 期销售业绩", note: "合并成单、数仓和特殊业绩，剔除退款、换课和重复转正。", resourceIds: ["data-master", "report-order"] },
  { id: "friday-shortage", name: "周五输出缺量", enabled: true, weekdays: [5], periodType: "delivery", titleTemplate: "输出 {period} 期周五缺量", note: "导入学员信息，输出朋友圈与抖音缺量。", resourceIds: ["crm", "data-followup"] }
];

function periodForRule(rule, current) {
  if (rule.periodType === "delivery") return current.delivery?.period;
  if (rule.periodType === "operation") return current.operation?.period;
  if (rule.periodType === "previousOperation") return current.operation ? current.operation.period - 1 : null;
  return null;
}

function automaticTasks(now, current, rules) {
  const date = dateKey(now);
  const weekday = now.getDay();
  return rules.filter((rule) => rule.enabled && rule.weekdays.includes(weekday)).flatMap((rule) => {
    const period = periodForRule(rule, current);
    if (!period) return [];
    return [{ id: `auto-${rule.id}-${date}-${period}`, ruleId: rule.id, title: rule.titleTemplate.replaceAll("{period}", period), source: "automatic", status: "todo", period, dueDate: date, note: rule.note, resourceIds: rule.resourceIds, createdAt: now.toISOString() }];
  });
}

async function loadRules() { return readJson(rulesPath, defaultRules); }

async function loadTasks(now, current, rules) {
  const stored = await readJson(tasksPath, []);
  const known = new Set(stored.map((task) => task.id));
  const additions = automaticTasks(now, current, rules).filter((task) => !known.has(task.id));
  const tasks = [...stored, ...additions];
  if (additions.length) await writeJson(tasksPath, tasks);
  return tasks;
}

const resources = [
  ["crm", "环球营销管理平台", "业务后台", "CRM、学员与投放管理", "https://crm3.hqwx.com/home", true],
  ["institution", "机构管理后台", "业务后台", "机构、商品与课程配置", "https://admin2.hqwx.com/home", true],
  ["live", "直播管理后台", "业务后台", "直播课程与课节管理", "https://liveplatform.98809.com/#/classAndLesson/index", true],
  ["sensors", "神策数据", "数据平台", "用户行为与投放分析", "https://sc.hqwx.com/sf/plans/", true],
  ["bigdata", "环球大数据平台", "数据平台", "自助分析与数仓查询", "https://bigdata.hqwx.com/#/selfAnalysis/Impromptu", true],
  ["aicc", "AI 外呼", "辅助工具", "外呼任务与进度查看", "https://aicc.tanyibot.com/active-callout-center/phoneTaskV2"],
  ["mail", "环球企业邮箱", "辅助工具", "企业邮件", "https://mail.hqwx.com/static/sirius-web/#mailbox"],
  ["data-master", "2025年数据总表-11月起", "数据表格", "投放、成本、流量、成单与接量事实表", "https://lcnp248vzb2g.feishu.cn/sheets/SP1usUroDho3wxtDlLdcOF7KnBd?sheet=f274e7", true, "qingteng-real"],
  ["data-followup", "2025年数分跟进表", "数据表格", "放量目标、档位、ROI 与调量决策", "https://lcnp248vzb2g.feishu.cn/sheets/A8kFsOLy8hVawft8Ckyc6PtMnMh?sheet=qXojIX3", true, "qingteng-real"],
  ["process", "过程指标表", "数据表格", "添加、进群、看课、完课与作业漏斗", "https://lcnp248vzb2g.feishu.cn/sheets/AkFIsGZFfhwcl5tyYk9cMsaInkc?sheet=BOVCcP", false, "qingteng-real"],
  ["doc-manager", "数据分析经验文档", "经验文档", "主管版：业绩、投放、结算与运营闭环", "https://lcnp248vzb2g.feishu.cn/docx/DJS4dAgGBor9vix3sDfcYdsEn7g?302from=wiki"],
  ["doc-intern", "数据分析项目-经验文档6.0", "经验文档", "执行 SOP 与日常维护", "https://lcnp248vzb2g.feishu.cn/docx/RlvtdJTfCocxRKx28mUcELMjnvh"],
  ["hqwx", "环球网校官网", "公司官网", "环球网校公开站点", "https://www.hqwx.com/"],
  ["hqqt", "环球青藤官网", "公司官网", "环球青藤公开站点", "https://www.hqqt.com/"]
].map(([id, name, category, description, href, featured = false, profile]) => ({ id, name, category, description, href, featured, profile }));
const defaultResourceCategories = ["业务后台", "数据平台", "数据表格", "经验文档", "辅助工具", "公司官网"];

async function loadResourceState() {
  const [custom, settings] = await Promise.all([readJson(customResourcesPath, []), readJson(settingsPath, { favoriteResourceIds: [], deletedResourceIds: [], customCategories: [] })]);
  const deleted = new Set(settings.deletedResourceIds || []);
  const favorites = new Set(settings.favoriteResourceIds || []);
  const customCategories = [...new Set((settings.customCategories || []).map((item) => String(item).trim()).filter(Boolean))];
  const categories = [...new Set([...defaultResourceCategories, ...customCategories])];
  const items = [...resources, ...custom].filter((item) => !deleted.has(item.id)).map((item) => ({ ...item, custom: Boolean(item.custom), favorite: favorites.has(item.id) })).sort((a, b) => Number(b.favorite) - Number(a.favorite));
  return { items, custom, categories, settings: { favoriteResourceIds: [...favorites], deletedResourceIds: [...deleted], customCategories } };
}

function validHttpUrl(value) {
  try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
}

const automationDefinitions = {
  "report-allocation": { cwd: path.join(projectDir, "allocation-config-alert"), args: (period) => ["src/cli.mjs", "--period", String(period)], mode: "只读核查", description: "按V7.3规则检查放量配置，不修改飞书" },
  "report-volume": { cwd: path.join(projectDir, "volume-alert"), args: (period) => ["src/cli.mjs", "--period", String(period)], mode: "本地报告模式", description: "检查放量进度并生成本地报告，不发送提醒" },
  "report-order": { cwd: path.join(projectDir, "order-reconciliation"), args: (period) => ["src/cli.mjs", "--period", String(period), "--dry-run"], mode: "只读预演", description: "完整取数并生成预演报告，不写入飞书" },
  "report-process": { cwd: path.join(projectDir, "process-metrics-alert"), args: (period) => ["src/cli.mjs", "--period", String(period)], mode: "本地报告模式", description: "按近5期均值输出短版学习过程指标提醒，不修改飞书" }
};
const automationRuns = new Map();
const outputTail = (value) => value.slice(-16000);

function publicRun(id) {
  const run = automationRuns.get(id);
  return run ? { ...run, pid: undefined } : { id, status: "idle" };
}

function runAutomation(id, period) {
  const definition = automationDefinitions[id];
  const startedAt = new Date();
  const state = { id, status: "running", period, mode: definition.mode, command: `node ${definition.args(period).join(" ")}`, startedAt: startedAt.toISOString(), stdout: "", stderr: "" };
  automationRuns.set(id, state);
  const child = spawn(process.execPath, definition.args(period), { cwd: definition.cwd, shell: false, windowsHide: true });
  state.pid = child.pid;
  child.stdout.on("data", (chunk) => { state.stdout = outputTail(state.stdout + chunk.toString("utf8")); });
  child.stderr.on("data", (chunk) => { state.stderr = outputTail(state.stderr + chunk.toString("utf8")); });
  child.on("error", (error) => { state.stderr = outputTail(`${state.stderr}\n${error.message}`); });
  child.on("close", (exitCode) => {
    state.status = exitCode === 0 ? "success" : "error";
    state.exitCode = exitCode;
    state.finishedAt = new Date().toISOString();
    state.durationMs = new Date(state.finishedAt).getTime() - startedAt.getTime();
    delete state.pid;
  });
  return publicRun(id);
}

async function latestDirectory(root, requiredFile = null) {
  try {
    const entries = await fs.readdir(root, { withFileTypes: true });
    const directories = await Promise.all(entries.filter((entry) => entry.isDirectory()).map(async (entry) => {
      const fullPath = path.join(root, entry.name);
      const valid = !requiredFile || await fs.access(path.join(fullPath, requiredFile)).then(() => true).catch(() => false);
      return valid ? { name: entry.name, fullPath, stat: await fs.stat(fullPath) } : null;
    }));
    return directories.filter(Boolean).sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)[0] || null;
  } catch { return null; }
}

async function loadReports() {
  const definitions = [
    { id: "report-allocation", name: "放量配置核查", root: path.join(projectDir, "allocation-config-alert", "reports"), json: "result.json", kind: "allocation" },
    { id: "report-volume", name: "放量进度预警", root: path.join(projectDir, "volume-alert", "reports"), json: "result.json", kind: "volume" },
    { id: "report-order", name: "每期订单核对", root: path.join(projectDir, "order-reconciliation", "reports"), json: "summary.json", kind: "order" },
    { id: "report-process", name: "学习过程指标检查", root: path.join(projectDir, "process-metrics-alert", "reports"), json: "result.json", kind: "process" }
  ];
  return Promise.all(definitions.map(async (definition) => {
    const latest = await latestDirectory(definition.root, definition.json);
    if (!latest) return { id: definition.id, name: definition.name, kind: definition.kind, status: "missing", message: "尚未找到运行报告" };
    try {
      const data = await readJson(path.join(latest.fullPath, definition.json), null);
      if (!data) throw new Error("结构化摘要不存在");
      const reportExists = await fs.access(path.join(latest.fullPath, "report.md")).then(() => true).catch(() => false);
      const generatedAt = data.capturedAt || data.generatedAt || latest.stat.mtime.toISOString();
      const ageHours = (Date.now() - new Date(generatedAt).getTime()) / 3600000;
      const summary = definition.kind === "allocation"
        ? { errors: data.counts?.errors ?? 0, reviews: data.counts?.reviews ?? 0, insufficientSamples: data.counts?.insufficientSamples ?? 0 }
        : definition.kind === "volume"
        ? { target: data.totals?.target, actual: data.totals?.actual, rate: data.totals?.completionRate, anomalies: data.anomalies?.length ?? 0 }
        : definition.kind === "process"
          ? {
              alerts: data.counts?.alerts ?? data.alerts?.length ?? data.counts?.total ?? 0,
              dataIssues: data.counts?.dataIssues ?? data.dataIssues?.length ?? 0,
              immature: data.immatureMetrics?.length ?? 0
            }
          : { revenue: data.totals?.totalRevenue, pureRevenue: data.totals?.pureRevenue, anomalies: data.counts?.anomalies ?? 0 };
      return { id: definition.id, name: definition.name, kind: definition.kind, status: ageHours > 168 ? "stale" : "success", period: data.period, generatedAt, folder: latest.name, summary, reportExists };
    } catch (error) { return { id: definition.id, name: definition.name, kind: definition.kind, status: "error", message: error.message, folder: latest.name }; }
  }));
}

function parseCsv(text) {
  const rows = []; let row = []; let value = ""; let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) { if (char === '"' && text[index + 1] === '"') { value += '"'; index += 1; } else if (char === '"') quoted = false; else value += char; }
    else if (char === '"') quoted = true; else if (char === ",") { row.push(value); value = ""; } else if (char === "\n") { row.push(value.replace(/\r$/, "")); rows.push(row); row = []; value = ""; } else value += char;
  }
  if (value.length || row.length) { row.push(value.replace(/\r$/, "")); rows.push(row); }
  return rows;
}

function incidentBase({ id, source, period, severity, subject, title, reason, reportId, reportAt, details = {} }) {
  return { id, source, period, severity, subject, title, reason, reportId, reportAt, details };
}

async function collectCurrentIncidents() {
  const incidents = [];
  const allocationRoot = path.join(projectDir, "allocation-config-alert", "reports"); const allocationLatest = await latestDirectory(allocationRoot, "result.json");
  if (allocationLatest) {
    const data = await readJson(path.join(allocationLatest.fullPath, "result.json"), null); const reportAt = data?.generatedAt || allocationLatest.stat.mtime.toISOString();
    for (const item of data?.anomalies || []) incidents.push(incidentBase({ id: `allocation:${data.period}:${item.key}`, source: "allocation", period: data.period, severity: item.severity || "yellow", subject: item.salesperson || "配置表", title: `${item.salesperson || "配置表"}：${item.reason}`, reason: item.reason, reportId: "report-allocation", reportAt, details: item }));
  }
  const volumeRoot = path.join(projectDir, "volume-alert", "reports"); const volumeLatest = await latestDirectory(volumeRoot, "result.json");
  if (volumeLatest) {
    const data = await readJson(path.join(volumeLatest.fullPath, "result.json"), null); const reportAt = data?.capturedAt || volumeLatest.stat.mtime.toISOString();
    for (const item of data?.anomalies || []) incidents.push(incidentBase({ id: `volume:${data.period}:${item.key || `${item.salesperson}:${item.type}`}`, source: "volume", period: data.period, severity: item.severity || "yellow", subject: item.salesperson || "数据表", title: `${item.salesperson || "数据表"}：${item.reason}`, reason: item.reason, reportId: "report-volume", reportAt, details: item }));
  }
  const processRoot = path.join(projectDir, "process-metrics-alert", "reports"); const processLatest = await latestDirectory(processRoot, "result.json");
  if (processLatest) {
    const data = await readJson(path.join(processLatest.fullPath, "result.json"), null); const reportAt = data?.generatedAt || processLatest.stat.mtime.toISOString();
    for (const item of data?.anomalies || []) incidents.push(incidentBase({ id: `process:${data.period}:${item.group}:${item.metric}:${item.type}`, source: "process", period: data.period, severity: item.severity || "yellow", subject: `${item.group}组`, title: `${item.group}组｜${item.metric}`, reason: item.reason, reportId: "report-process", reportAt, details: item }));
  }
  const orderRoot = path.join(projectDir, "order-reconciliation", "reports"); const orderLatest = await latestDirectory(orderRoot, "summary.json");
  if (orderLatest) {
    const summary = await readJson(path.join(orderLatest.fullPath, "summary.json"), null); const csvPath = path.join(orderLatest.fullPath, "anomalies.csv");
    const rows = await fs.readFile(csvPath, "utf8").then(parseCsv).catch(() => []); const headers = rows[0] || []; const objects = rows.slice(1).filter((row) => row.some(Boolean)).map((row) => Object.fromEntries(headers.map((header, index) => [header.replace(/^\uFEFF/, ""), row[index] || ""])));
    const groups = new Map();
    for (const item of objects.filter((row) => ["warning", "error", "red", "yellow"].includes(row["级别"]))) { const code = item["异常代码"] || "UNKNOWN"; const group = groups.get(code) || []; group.push(item); groups.set(code, group); }
    for (const [code, items] of groups) { const first = items[0]; const severity = items.some((item) => ["error", "red"].includes(item["级别"])) ? "red" : "yellow"; incidents.push(incidentBase({ id: `order:${summary.period}:${code}`, source: "order", period: summary.period, severity, subject: "订单核对", title: `${first["说明"]}（${items.length}笔）`, reason: first["说明"], reportId: "report-order", reportAt: summary.generatedAt, details: { code, count: items.length, samples: items.slice(0, 10) } })); }
  }
  return incidents;
}

async function syncIncidents() {
  const stored = await readJson(incidentsPath, []); const current = await collectCurrentIncidents(); const currentMap = new Map(current.map((item) => [item.id, item])); const now = new Date().toISOString();
  const next = stored.map((item) => ({ ...item })); const index = new Map(next.map((item, position) => [item.id, position]));
  for (const item of current) {
    const position = index.get(item.id);
    if (position == null) { next.push({ ...item, status: "todo", note: "", active: true, firstSeenAt: item.reportAt, latestSeenAt: item.reportAt, lastReportAt: item.reportAt, occurrences: 1, history: [{ at: now, action: "发现异常" }] }); continue; }
    const previous = next[position]; const changedReport = previous.lastReportAt !== item.reportAt; const reopened = previous.status === "recovered";
    next[position] = { ...previous, ...item, status: reopened ? "todo" : previous.status, active: true, latestSeenAt: changedReport ? item.reportAt : previous.latestSeenAt, lastReportAt: item.reportAt, occurrences: changedReport ? (previous.occurrences || 1) + 1 : previous.occurrences || 1, history: changedReport || reopened ? [...(previous.history || []), { at: now, action: reopened ? "异常再次出现" : "最新报告仍检测到" }] : previous.history || [] };
  }
  for (let position = 0; position < next.length; position += 1) {
    const item = next[position]; if (currentMap.has(item.id) || !item.active) continue;
    if (["resolved", "false_positive"].includes(item.status)) next[position] = { ...item, active: false };
    else next[position] = { ...item, active: false, status: "recovered", recoveredAt: now, history: [...(item.history || []), { at: now, action: "最新报告已不再出现" }] };
  }
  await writeJson(incidentsPath, next); return next.sort((a, b) => (b.latestSeenAt || "").localeCompare(a.latestSeenAt || ""));
}

const app = express();
app.use(express.json());
app.get("/favicon.ico", (_request, response) => response.status(204).end());
app.get("/api/bootstrap", async (_request, response) => {
  try { const now = new Date(); const periods = await loadCalendar(); const current = currentPeriods(periods, dateKey(now)); const [rules, resourceState, reports, incidents] = await Promise.all([loadRules(), loadResourceState(), loadReports(), syncIncidents()]); const tasks = await loadTasks(now, current, rules); response.json({ now: now.toISOString(), periods, current, tasks, rules, resources: resourceState.items, categories: resourceState.categories, reports, incidents, automationRuns: Object.fromEntries(Object.keys(automationDefinitions).map((id) => [id, publicRun(id)])) }); }
  catch (error) { response.status(500).json({ error: error.message }); }
});
app.post("/api/tasks", async (request, response) => {
  const tasks = await readJson(tasksPath, []);
  const task = { id: `manual-${Date.now()}`, title: String(request.body.title || "").trim(), source: "manual", status: "todo", period: request.body.period ? Number(request.body.period) : null, dueDate: request.body.dueDate || dateKey(new Date()), note: String(request.body.note || "").trim(), resourceIds: request.body.resourceIds || [], createdAt: new Date().toISOString() };
  if (!task.title) return response.status(400).json({ error: "任务标题不能为空" });
  tasks.push(task); await writeJson(tasksPath, tasks); response.status(201).json(task);
});
app.patch("/api/tasks/:id", async (request, response) => {
  const tasks = await readJson(tasksPath, []); const index = tasks.findIndex((task) => task.id === request.params.id);
  if (index < 0) return response.status(404).json({ error: "任务不存在" });
  for (const key of ["title", "status", "dueDate", "note", "period", "resourceIds"]) if (key in request.body) tasks[index][key] = request.body[key];
  if (tasks[index].status === "done" && !tasks[index].completedAt) tasks[index].completedAt = new Date().toISOString(); else if (tasks[index].status !== "done") delete tasks[index].completedAt;
  await writeJson(tasksPath, tasks); response.json(tasks[index]);
});
app.delete("/api/tasks/:id", async (request, response) => { const tasks = await readJson(tasksPath, []); const next = tasks.filter((task) => task.id !== request.params.id); if (next.length === tasks.length) return response.status(404).json({ error: "任务不存在" }); await writeJson(tasksPath, next); response.status(204).end(); });
app.patch("/api/incidents/:id", async (request, response) => {
  const incidents = await readJson(incidentsPath, []); const index = incidents.findIndex((item) => item.id === request.params.id); if (index < 0) return response.status(404).json({ error: "异常不存在" });
  const statuses = new Set(["todo", "doing", "resolved", "false_positive", "recovered"]); const changes = {};
  if ("status" in request.body) { if (!statuses.has(request.body.status)) return response.status(400).json({ error: "处理状态无效" }); changes.status = request.body.status; }
  if ("note" in request.body) changes.note = String(request.body.note || "").trim();
  const action = changes.status && changes.status !== incidents[index].status ? `状态改为${changes.status}` : "更新处理备注";
  incidents[index] = { ...incidents[index], ...changes, updatedAt: new Date().toISOString(), history: [...(incidents[index].history || []), { at: new Date().toISOString(), action }] }; await writeJson(incidentsPath, incidents); response.json(incidents[index]);
});
app.post("/api/incidents/:id/task", async (request, response) => {
  const [incidents, tasks] = await Promise.all([readJson(incidentsPath, []), readJson(tasksPath, [])]); const index = incidents.findIndex((item) => item.id === request.params.id); if (index < 0) return response.status(404).json({ error: "异常不存在" });
  const existing = tasks.find((task) => task.id === incidents[index].taskId); if (existing) return response.json(existing);
  const incident = incidents[index]; const task = { id: `incident-${Date.now()}`, title: `处理：${incident.title}`, source: "incident", status: "todo", period: incident.period, dueDate: dateKey(new Date()), note: `${incident.reason}\n来源：${incident.source} 自动化异常`, resourceIds: [incident.reportId].filter(Boolean), incidentId: incident.id, createdAt: new Date().toISOString() };
  tasks.push(task); incidents[index] = { ...incident, taskId: task.id, history: [...(incident.history || []), { at: new Date().toISOString(), action: "已转为 Todo" }] }; await writeJson(tasksPath, tasks); await writeJson(incidentsPath, incidents); response.status(201).json(task);
});
app.put("/api/settings/favorites", async (request, response) => {
  const state = await loadResourceState(); const known = new Set(state.items.map((resource) => resource.id));
  const ids = Array.isArray(request.body.favoriteResourceIds) ? request.body.favoriteResourceIds.filter((id) => known.has(id)) : [];
  const settings = { ...state.settings, favoriteResourceIds: [...new Set(ids)] }; await writeJson(settingsPath, settings); response.json(settings);
});
app.post("/api/resource-categories", async (request, response) => {
  const name = String(request.body.name || "").trim();
  if (!name) return response.status(400).json({ error: "分类名称不能为空" });
  const state = await loadResourceState();
  if (state.categories.some((category) => category.toLocaleLowerCase("zh-CN") === name.toLocaleLowerCase("zh-CN"))) return response.status(409).json({ error: "该分类已经存在" });
  const settings = { ...state.settings, customCategories: [...state.settings.customCategories, name] };
  await writeJson(settingsPath, settings); response.status(201).json({ name });
});
app.post("/api/resources", async (request, response) => {
  const name = String(request.body.name || "").trim(); const type = request.body.type === "folder" ? "folder" : "url";
  const href = String(request.body.href || "").trim(); const folderPath = String(request.body.folderPath || "").trim();
  if (!name) return response.status(400).json({ error: "入口名称不能为空" });
  if (type === "url" && !validHttpUrl(href)) return response.status(400).json({ error: "请输入有效的 http 或 https 网址" });
  if (type === "folder") {
    if (!path.isAbsolute(folderPath)) return response.status(400).json({ error: "请输入完整的文件夹路径，例如 D:\\数据分析" });
    const stat = await fs.stat(folderPath).catch(() => null);
    if (!stat?.isDirectory()) return response.status(400).json({ error: "文件夹不存在，请检查路径是否正确" });
  }
  const state = await loadResourceState(); const category = String(request.body.category || "辅助工具").trim() || "辅助工具";
  if (!state.categories.includes(category)) return response.status(400).json({ error: "请选择有效的资源分类" });
  const custom = state.custom;
  const resource = { id: `custom-${Date.now()}`, name, category, description: String(request.body.description || "").trim(), type, ...(type === "folder" ? { folderPath } : { href }), featured: false, custom: true };
  custom.push(resource); await writeJson(customResourcesPath, custom); response.status(201).json(resource);
});
app.post("/api/resources/:id/open", async (request, response) => {
  const state = await loadResourceState(); const resource = state.items.find((item) => item.id === request.params.id);
  if (!resource) return response.status(404).json({ error: "入口不存在" });
  if (resource.type !== "folder" || !resource.folderPath) return response.status(400).json({ error: "该入口不是本地文件夹" });
  if (process.platform !== "win32") return response.status(501).json({ error: "本地文件夹入口仅支持 Windows" });
  const stat = await fs.stat(resource.folderPath).catch(() => null);
  if (!stat?.isDirectory()) return response.status(404).json({ error: "文件夹不存在，可能已被移动或删除" });
  const child = spawn("explorer.exe", [resource.folderPath], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref(); response.status(204).end();
});
app.delete("/api/resources/:id", async (request, response) => {
  const state = await loadResourceState();
  if (!state.items.some((item) => item.id === request.params.id)) return response.status(404).json({ error: "入口不存在" });
  const nextCustom = state.custom.filter((item) => item.id !== request.params.id);
  if (nextCustom.length !== state.custom.length) await writeJson(customResourcesPath, nextCustom);
  else await writeJson(settingsPath, { ...state.settings, favoriteResourceIds: state.settings.favoriteResourceIds.filter((id) => id !== request.params.id), deletedResourceIds: [...new Set([...state.settings.deletedResourceIds, request.params.id])] });
  response.status(204).end();
});
app.put("/api/task-rules", async (request, response) => {
  if (!Array.isArray(request.body.rules)) return response.status(400).json({ error: "规则格式错误" });
  const allowedPeriodTypes = new Set(["delivery", "operation", "previousOperation"]);
  const rules = request.body.rules.map((rule, index) => ({ id: String(rule.id || `rule-${Date.now()}-${index}`).replace(/[^a-zA-Z0-9_-]/g, ""), name: String(rule.name || "未命名规则").trim(), enabled: Boolean(rule.enabled), weekdays: [...new Set((rule.weekdays || []).map(Number).filter((day) => day >= 0 && day <= 6))], periodType: allowedPeriodTypes.has(rule.periodType) ? rule.periodType : "delivery", titleTemplate: String(rule.titleTemplate || "处理 {period} 期任务").trim(), note: String(rule.note || "").trim(), resourceIds: (rule.resourceIds || []).filter((id) => resources.some((resource) => resource.id === id)) }));
  await writeJson(rulesPath, rules); response.json({ rules });
});
app.post("/api/automations/:id/run", async (request, response) => {
  const definition = automationDefinitions[request.params.id];
  if (!definition) return response.status(404).json({ error: "未知自动化" });
  if (automationRuns.get(request.params.id)?.status === "running") return response.status(409).json({ error: "该自动化正在运行" });
  const periods = await loadCalendar(); const current = currentPeriods(periods, dateKey(new Date()));
  const defaultPeriod = ["report-allocation", "report-volume"].includes(request.params.id) ? current.delivery?.period : request.params.id === "report-process" ? current.operation?.period : current.operation?.period - 1;
  const period = Number(request.body.period || defaultPeriod);
  if (!Number.isInteger(period) || !periods.some((item) => item.period === period)) return response.status(400).json({ error: "期数无效" });
  response.status(202).json({ ...runAutomation(request.params.id, period), description: definition.description });
});
app.get("/api/automations/:id/status", (request, response) => automationDefinitions[request.params.id] ? response.json(publicRun(request.params.id)) : response.status(404).json({ error: "未知自动化" }));
app.get("/api/reports/:id", async (request, response) => {
  const root = request.params.id === "report-allocation" ? path.join(projectDir, "allocation-config-alert", "reports") : request.params.id === "report-volume" ? path.join(projectDir, "volume-alert", "reports") : request.params.id === "report-order" ? path.join(projectDir, "order-reconciliation", "reports") : request.params.id === "report-process" ? path.join(projectDir, "process-metrics-alert", "reports") : null;
  if (!root) return response.status(404).send("未知报告");
  const latest = await latestDirectory(root); if (!latest) return response.status(404).send("尚未找到报告");
  try { response.type("text/plain; charset=utf-8").send(await fs.readFile(path.join(latest.fullPath, "report.md"), "utf8")); } catch { response.status(404).send("最新运行没有 Markdown 报告"); }
});

if (isProduction) {
  app.use(express.static(path.join(appDir, "dist")));
  app.use((request, response, next) => request.method === "GET" && request.accepts("html") ? response.sendFile(path.join(appDir, "dist", "index.html")) : next());
}
else { const { createServer } = await import("vite"); const vite = await createServer({ root: appDir, server: { middlewareMode: true, hmr: false }, appType: "spa" }); app.use(vite.middlewares); }
app.listen(port, "127.0.0.1", () => console.log(`数分项目运营工作台: http://127.0.0.1:${port}`));
