import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(appDir, "..");
const tasksPath = path.join(appDir, "data", "tasks.json");
const isProduction = process.argv.includes("--production");
const port = Number(process.env.PORT || 4173);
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

function automaticTasks(now, current) {
  const date = dateKey(now);
  const weekday = now.getDay();
  const tasks = [];
  if (weekday >= 1 && weekday <= 5 && current.delivery) tasks.push({ id: `auto-volume-${date}-${current.delivery.period}`, title: `检查 ${current.delivery.period} 期放量进度`, source: "automatic", status: "todo", period: current.delivery.period, dueDate: date, note: "核对缺量、支付成功率和渠道异常。", resourceIds: ["data-master", "data-followup", "report-volume"], createdAt: now.toISOString() });
  if (weekday === 1 && current.operation) {
    tasks.push({ id: `auto-cost-${date}-${current.operation.period}`, title: `切换 ${current.operation.period} 期每期成本`, source: "automatic", status: "todo", period: current.operation.period, dueDate: date, note: "核对 B3 与透视表期数，检查四项汇总。", resourceIds: ["data-master"], createdAt: now.toISOString() });
    tasks.push({ id: `auto-performance-${date}-${current.operation.period - 1}`, title: `核对 ${current.operation.period - 1} 期销售业绩`, source: "automatic", status: "todo", period: current.operation.period - 1, dueDate: date, note: "合并成单、数仓和特殊业绩，剔除退款、换课和重复转正。", resourceIds: ["data-master", "report-order"], createdAt: now.toISOString() });
  }
  if (weekday === 5 && current.delivery) tasks.push({ id: `auto-shortage-${date}-${current.delivery.period}`, title: `输出 ${current.delivery.period} 期周五缺量`, source: "automatic", status: "todo", period: current.delivery.period, dueDate: date, note: "导入学员信息，输出朋友圈与抖音缺量。", resourceIds: ["crm", "data-followup"], createdAt: now.toISOString() });
  return tasks;
}

async function loadTasks(now, current) {
  const stored = await readJson(tasksPath, []);
  const known = new Set(stored.map((task) => task.id));
  const additions = automaticTasks(now, current).filter((task) => !known.has(task.id));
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
  ["xiaoe", "小鹅通商家后台", "辅助工具", "商品与内容运营", "https://admin.xiaoe-tech.com/t/merchant/index"],
  ["mail", "环球企业邮箱", "辅助工具", "企业邮件", "https://mail.hqwx.com/static/sirius-web/#mailbox"],
  ["data-master", "2025年数据总表-11月起", "数据表格", "投放、成本、流量、成单与接量事实表", "https://lcnp248vzb2g.feishu.cn/sheets/SP1usUroDho3wxtDlLdcOF7KnBd?sheet=f274e7", true, "qingteng-real"],
  ["data-followup", "2025年数分跟进表", "数据表格", "放量目标、档位、ROI 与调量决策", "https://lcnp248vzb2g.feishu.cn/sheets/A8kFsOLy8hVawft8Ckyc6PtMnMh?sheet=qXojIX3", true, "qingteng-real"],
  ["process", "过程指标表", "数据表格", "添加、进群、看课、完课与作业漏斗", "https://lcnp248vzb2g.feishu.cn/sheets/AkFIsGZFfhwcl5tyYk9cMsaInkc?sheet=BOVCcP", false, "qingteng-real"],
  ["doc-manager", "数据分析经验文档", "经验文档", "主管版：业绩、投放、结算与运营闭环", "https://lcnp248vzb2g.feishu.cn/docx/DJS4dAgGBor9vix3sDfcYdsEn7g?302from=wiki"],
  ["doc-intern", "数据分析项目-经验文档6.0", "经验文档", "执行 SOP 与日常维护", "https://lcnp248vzb2g.feishu.cn/docx/RlvtdJTfCocxRKx28mUcELMjnvh"],
  ["hqwx", "环球网校官网", "公司官网", "环球网校公开站点", "https://www.hqwx.com/"],
  ["hqqt", "环球青藤官网", "公司官网", "环球青藤公开站点", "https://www.hqqt.com/"]
].map(([id, name, category, description, href, featured = false, profile]) => ({ id, name, category, description, href, featured, profile }));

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
    { id: "report-volume", name: "放量进度预警", root: path.join(projectDir, "volume-alert", "reports"), json: "result.json", kind: "volume" },
    { id: "report-order", name: "每期订单核对", root: path.join(projectDir, "order-reconciliation", "reports"), json: "summary.json", kind: "order" }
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
      const summary = definition.kind === "volume" ? { target: data.totals?.target, actual: data.totals?.actual, rate: data.totals?.completionRate, anomalies: data.anomalies?.length ?? 0 } : { revenue: data.totals?.totalRevenue, pureRevenue: data.totals?.pureRevenue, anomalies: data.counts?.anomalies ?? 0 };
      return { id: definition.id, name: definition.name, kind: definition.kind, status: ageHours > 168 ? "stale" : "success", period: data.period, generatedAt, folder: latest.name, summary, reportExists };
    } catch (error) { return { id: definition.id, name: definition.name, kind: definition.kind, status: "error", message: error.message, folder: latest.name }; }
  }));
}

const app = express();
app.use(express.json());
app.get("/favicon.ico", (_request, response) => response.status(204).end());
app.get("/api/bootstrap", async (_request, response) => {
  try { const now = new Date(); const periods = await loadCalendar(); const current = currentPeriods(periods, dateKey(now)); const [tasks, reports] = await Promise.all([loadTasks(now, current), loadReports()]); response.json({ now: now.toISOString(), periods, current, tasks, resources, reports }); }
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
app.get("/api/reports/:id", async (request, response) => {
  const root = request.params.id === "report-volume" ? path.join(projectDir, "volume-alert", "reports") : request.params.id === "report-order" ? path.join(projectDir, "order-reconciliation", "reports") : null;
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
