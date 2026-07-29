import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowUpRight, BarChart3, BookOpenText, CalendarDays, Check, ChevronLeft, ChevronRight, CircleGauge, Clock3, ExternalLink, FileChartColumn, Globe2, House, LayoutList, Menu, Plus, Search, Settings2, Trash2, X } from "lucide-react";
import "./App.css";

const NAV = [["home", "首页", House], ["calendar", "训练营日历", CalendarDays], ["tasks", "工作 Todo", LayoutList], ["resources", "资源中心", Globe2], ["reports", "自动化报告", FileChartColumn]];
const ICONS = { "业务后台": CircleGauge, "数据平台": BarChart3, "数据表格": FileChartColumn, "经验文档": BookOpenText, "辅助工具": Settings2, "公司官网": Globe2 };
const pct = (value) => value == null ? "--" : `${(value * 100).toFixed(1)}%`;
const money = (value) => value == null ? "--" : `¥${Number(value).toLocaleString("zh-CN")}`;
const prettyDate = (value, weekday = false) => new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: weekday ? "long" : undefined }).format(new Date(value));

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState("home");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(false);
  const [menu, setMenu] = useState(false);

  async function refresh() {
    try { const response = await fetch("/api/bootstrap"); const result = await response.json(); if (!response.ok) throw new Error(result.error); setData(result); setError(""); }
    catch (cause) { setError(cause.message || "读取工作台失败"); }
  }
  useEffect(() => { refresh(); }, []);
  const resources = useMemo(() => !data ? [] : data.resources.filter((item) => `${item.name}${item.category}${item.description}`.toLowerCase().includes(query.trim().toLowerCase())), [data, query]);
  async function patchTask(id, changes) { const response = await fetch(`/api/tasks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes) }); if (response.ok) refresh(); }
  async function removeTask(id) { const response = await fetch(`/api/tasks/${id}`, { method: "DELETE" }); if (response.ok) refresh(); }
  async function createTask(task) { const response = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(task) }); if (response.ok) { setModal(false); refresh(); } }
  function go(id) { setPage(id); setMenu(false); }

  if (error) return <div className="fatal"><AlertTriangle /><h1>工作台暂时无法读取</h1><p>{error}</p><button onClick={refresh}>重试</button></div>;
  if (!data) return <div className="loading"><i />正在整理今日工作...</div>;

  return <div className="shell">
    <aside className={menu ? "open" : ""}><div className="brand"><b><BarChart3 size={20} /></b><div><strong>数分工作台</strong><span>运营驾驶舱</span></div></div><nav>{NAV.map(([id, label, Icon]) => <button key={id} className={page === id ? "active" : ""} onClick={() => go(id)}><Icon size={18} />{label}</button>)}</nav><footer><i />数据仅保存在本机</footer></aside>
    {menu && <button className="backdrop" aria-label="关闭导航" onClick={() => setMenu(false)} />}
    <main><header><button className="icon mobile" aria-label="打开导航" onClick={() => setMenu(true)}><Menu size={20} /></button><div className="search"><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} onFocus={() => query && setPage("resources")} placeholder="搜索后台、表格、文档..." /></div><button className="primary" onClick={() => setModal(true)}><Plus size={17} /><span>新增任务</span></button></header>
      <div className="page">{page === "home" && <Home data={data} resources={resources} go={go} patchTask={patchTask} />}{page === "calendar" && <Calendar periods={data.periods} current={data.current} />}{page === "tasks" && <Tasks tasks={data.tasks} patchTask={patchTask} removeTask={removeTask} add={() => setModal(true)} />}{page === "resources" && <Resources resources={resources} query={query} />}{page === "reports" && <Reports reports={data.reports} />}</div>
    </main>{modal && <TaskModal current={data.current} close={() => setModal(false)} submit={createTask} />}
  </div>;
}

function Heading({ title, description, action }) { return <div className="heading"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>; }

function Home({ data, resources, go, patchTask }) {
  const now = new Date(data.now); const open = data.tasks.filter((t) => t.status !== "done").sort((a, b) => a.dueDate.localeCompare(b.dueDate)); const done = data.tasks.filter((t) => t.status === "done").length; const completion = data.tasks.length ? done / data.tasks.length : 0; const day = now.getDay() || 7; const delivery = data.current.delivery; const operation = data.current.operation;
  return <><Heading title={`${prettyDate(data.now, true)}，今天先处理这些`} description="当期节奏、任务和自动化结果已汇总。" />
    <section className="period-band" onClick={() => go("calendar")}><div className="period-date"><CalendarDays size={22} /><div><span>本周训练营</span><strong>{delivery?.deliveryRange.replace("-", " - ") || "无匹配周期"}</strong></div></div><i className="divider" /><div className="period-value delivery"><span>当前投放期</span><strong>{delivery ? `${delivery.period}期` : "--"}</strong></div><div className="period-value operation"><span>当前运营期</span><strong>{operation ? `${operation.period}期` : "--"}</strong></div><div className="week"><div><span>本周第 {day} 天</span><span>{day}/7</span></div><div className="progress"><i style={{ width: `${day / 7 * 100}%` }} /></div></div><ChevronRight size={20} /></section>
    <div className="home-grid"><section className="work"><SectionTitle title="今日工作" detail={`${open.length} 项待处理`} action={() => go("tasks")} /> <div className="task-list">{open.slice(0, 5).map((t) => <TaskRow key={t.id} task={t} patchTask={patchTask} compact />)}{!open.length && <Empty />}</div><div className="completion"><span>本期任务完成度</span><div className="progress"><i style={{ width: `${completion * 100}%` }} /></div><strong>{Math.round(completion * 100)}%</strong></div></section>
      <section className="automation"><SectionTitle title="自动化状态" detail="本地最新运行" action={() => go("reports")} icon /> <div className="report-stack">{data.reports.map((r) => <ReportLine key={r.id} report={r} />)}</div></section></div>
    <section className="quick"><SectionTitle title="常用入口" detail="业务后台与核心数据表" action={() => go("resources")} /><div className="quick-links">{resources.filter((r) => r.featured).slice(0, 7).map((r) => <Resource key={r.id} resource={r} />)}</div></section></>;
}

function SectionTitle({ title, detail, action, icon }) { return <div className="section-title"><div><h2>{title}</h2><span>{detail}</span></div><button className={icon ? "icon" : "text-btn"} onClick={action}>{icon ? <ArrowUpRight size={17} /> : <>查看全部 <ArrowUpRight size={15} /></>}</button></div>; }
function Empty() { return <div className="empty"><Check /><strong>今天的任务都已完成</strong><span>可以去看看最新自动化结果。</span></div>; }

function TaskRow({ task, patchTask, removeTask, compact = false }) {
  return <div className={`task-row ${task.status === "done" ? "done" : ""}`}><button className="check" aria-label={task.status === "done" ? "恢复任务" : "完成任务"} onClick={() => patchTask(task.id, { status: task.status === "done" ? "todo" : "done" })}>{task.status === "done" && <Check size={15} />}</button><div className="task-copy"><strong>{task.title}</strong><div><span className={`source ${task.source}`}>{task.source === "automatic" ? "自动" : "手动"}</span>{task.period && <span>{task.period}期</span>}<span><Clock3 size={12} />{task.dueDate}</span></div>{!compact && task.note && <p>{task.note}</p>}</div>{!compact && <select aria-label="任务状态" value={task.status} onChange={(e) => patchTask(task.id, { status: e.target.value })}><option value="todo">待处理</option><option value="doing">进行中</option><option value="done">已完成</option></select>}{!compact && task.source === "manual" && <button className="icon danger" aria-label="删除任务" onClick={() => removeTask(task.id)}><Trash2 size={16} /></button>}{compact && <ChevronRight size={17} />}</div>;
}
function ReportLine({ report }) { const count = report.summary?.anomalies ?? 0; const label = report.status === "success" ? "运行正常" : report.status === "stale" ? "需要更新" : "暂不可用"; return <div className="report-line"><b className={`status-dot ${report.status}`}><i /></b><div><strong>{report.name}</strong><span>{report.period ? `${report.period}期 · ` : ""}{label}</span></div><aside><strong>{count}</strong><span>异常</span></aside></div>; }
function Resource({ resource }) { const Icon = ICONS[resource.category] || Globe2; return <a className="resource" href={resource.href} target="_blank" rel="noreferrer"><b><Icon size={19} /></b><div><strong>{resource.name}</strong><span>{resource.category}</span></div><ExternalLink size={15} /></a>; }

function Tasks({ tasks, patchTask, removeTask, add }) {
  const [filter, setFilter] = useState("open"); const visible = tasks.filter((t) => filter === "all" || (filter === "open" ? t.status !== "done" : t.status === filter));
  return <><Heading title="工作 Todo" description="固定 SOP 和临时工作在同一处收口。" action={<button className="primary" onClick={add}><Plus size={17} />新增任务</button>} /><div className="tabs">{[["open", "待完成"], ["doing", "进行中"], ["done", "已完成"], ["all", "全部"]].map(([id, label]) => <button key={id} className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>{label}</button>)}</div><section className="list">{visible.map((t) => <TaskRow key={t.id} task={t} patchTask={patchTask} removeTask={removeTask} />)}{!visible.length && <div className="empty"><LayoutList /><strong>没有符合条件的任务</strong></div>}</section></>;
}

function Resources({ resources, query }) {
  const [category, setCategory] = useState("全部"); const categories = ["全部", ...new Set(resources.map((r) => r.category))]; const visible = resources.filter((r) => category === "全部" || r.category === category);
  return <><Heading title="资源中心" description={query ? `正在搜索“${query}”` : "数分项目用到的后台、表格、文档和工具。"} /><div className="tabs">{categories.map((c) => <button key={c} className={category === c ? "active" : ""} onClick={() => setCategory(c)}>{c}</button>)}</div><div className="resource-groups">{categories.filter((c) => c !== "全部" && (category === "全部" || category === c)).map((group) => <section key={group}><div className="group-title"><h2>{group}</h2><span>{visible.filter((r) => r.category === group).length} 个入口</span></div><div className="resource-grid">{visible.filter((r) => r.category === group).map((r) => <Resource key={r.id} resource={r} />)}</div></section>)}</div></>;
}

function Reports({ reports }) { return <><Heading title="自动化报告" description="读取现有脚本最近一次的本地运行结果。" /><div className="report-grid">{reports.map((r) => <article className="report-card" key={r.id}><div className="report-head"><b className={r.kind}><FileChartColumn /></b><div><h2>{r.name}</h2><p>{r.folder || r.message}</p></div><span className={r.status}>{r.status === "success" ? "正常" : r.status === "stale" ? "过期" : "异常"}</span></div>{r.summary && <div className="metrics">{r.kind === "volume" ? <><Metric label="目标量" value={r.summary.target?.toLocaleString("zh-CN")} /><Metric label="实际量" value={r.summary.actual?.toLocaleString("zh-CN")} /><Metric label="完成率" value={pct(r.summary.rate)} /></> : <><Metric label="总营收" value={money(r.summary.revenue)} /><Metric label="纯数分营收" value={money(r.summary.pureRevenue)} /><Metric label="异常明细" value={r.summary.anomalies} /></>}</div>}<div className="report-foot"><span>{r.generatedAt ? new Date(r.generatedAt).toLocaleString("zh-CN") : r.message}</span>{r.reportExists && <a href={`/api/reports/${r.id}`} target="_blank" rel="noreferrer">打开逐笔报告 <ArrowUpRight size={15} /></a>}</div></article>)}</div></>; }
function Metric({ label, value }) { return <div><span>{label}</span><strong>{value ?? "--"}</strong></div>; }

function Calendar({ periods, current }) {
  const today = new Date(); const [month, setMonth] = useState(today.getFullYear() === 2026 ? today.getMonth() + 1 : 7); const [mode, setMode] = useState("delivery"); const cells = calendarCells(periods, month, mode);
  return <><Heading title="训练营日历" description="以 2026 数据分析投放期数日历为准。" /><section className="calendar"><div className="calendar-tools"><div className="segment"><button className={mode === "delivery" ? "active delivery" : ""} onClick={() => setMode("delivery")}>投放期</button><button className={mode === "operation" ? "active operation" : ""} onClick={() => setMode("operation")}>运营期</button></div><div className="month-nav"><button className="icon" disabled={month === 1} onClick={() => setMonth(month - 1)}><ChevronLeft /></button><strong>2026年 {month}月</strong><button className="icon" disabled={month === 12} onClick={() => setMonth(month + 1)}><ChevronRight /></button></div><button className="secondary" onClick={() => setMonth(today.getMonth() + 1)}>回到今天</button></div><div className="calendar-status"><div><span>今天 · {prettyDate(today, true)}</span><strong>自动匹配当前周期</strong></div><div className="delivery"><span>投放</span><strong>{current.delivery?.period || "--"}期</strong></div><div className="operation"><span>运营</span><strong>{current.operation?.period || "--"}期</strong></div></div><div className="weekdays">{["一", "二", "三", "四", "五", "六", "日"].map((d) => <span key={d}>周{d}</span>)}</div><div className="days">{cells.map((c, i) => c.empty ? <div key={`e${i}`} className="day empty-day" /> : <div key={c.key} className={`day ${c.today ? "today" : ""} ${c.item ? mode : "muted"} ${c.item?.special ? "special" : ""}`}><span>{c.day}</span>{c.today && <b>今天</b>}{c.item ? <div><strong>{c.item.period}期</strong><span>{mode === "delivery" ? "投放期" : "运营期"}</span></div> : <em>无匹配</em>}</div>)}</div></section><details className="mapping"><summary>查看全年期数映射</summary><div><table><thead><tr><th>期数</th><th>投放周期</th><th>运营周期</th></tr></thead><tbody>{periods.map((p) => <tr key={p.period} className={p.period === current.delivery?.period || p.period === current.operation?.period ? "current" : ""}><td>{p.period}期</td><td>{p.deliveryRange}</td><td>{p.operationRange}</td></tr>)}</tbody></table></div></details></>;
}
function calendarCells(periods, month, mode) { const offset = (new Date(2026, month - 1, 1).getDay() + 6) % 7; const count = new Date(2026, month, 0).getDate(); const today = new Date(); const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`; const cells = Array.from({ length: offset }, () => ({ empty: true })); for (let day = 1; day <= count; day++) { const key = `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`; const item = periods.find((p) => p[mode].start <= key && key <= p[mode].end) || null; cells.push({ key, day, item, today: key === todayKey }); } while (cells.length % 7) cells.push({ empty: true }); return cells; }

function TaskModal({ current, close, submit }) { const [form, setForm] = useState({ title: "", dueDate: new Date().toISOString().slice(0, 10), period: current.delivery?.period || "", note: "" }); return <div className="modal-wrap" onMouseDown={(e) => e.target === e.currentTarget && close()}><form className="modal" onSubmit={(e) => { e.preventDefault(); submit(form); }}><div className="modal-head"><div><h2>新增任务</h2><p>记录临时分析、客诉或后台维护事项。</p></div><button type="button" className="icon" aria-label="关闭" onClick={close}><X /></button></div><label>任务名称<input autoFocus required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="例如：处理当期学员客诉" /></label><div className="form-row"><label>截止日期<input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></label><label>关联期数<input type="number" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} /></label></div><label>备注<textarea rows="3" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="可选：记录口径、处理进度或相关人" /></label><div className="modal-actions"><button type="button" className="secondary" onClick={close}>取消</button><button className="primary">创建任务</button></div></form></div>; }
