let model = null;
let activeView = "overview";

const content = document.querySelector("#content");
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

function metricValues(rows, metrics) {
  const result = {};
  for (const metric of metrics) {
    const values = metric.field ? rows.map((row) => row[metric.field]).filter((value) => value !== null && value !== undefined) : [];
    if (metric.operation === "sum") result[metric.id] = values.reduce((sum, value) => sum + Number(value), 0);
    else if (metric.operation === "count") result[metric.id] = metric.field ? values.length : rows.length;
    else if (metric.operation === "count_distinct") result[metric.id] = new Set(values).size;
    else if (metric.operation === "average") result[metric.id] = values.length ? values.reduce((sum, value) => sum + Number(value), 0) / values.length : null;
    else if (metric.operation === "ratio") result[metric.id] = result[metric.denominator] ? result[metric.numerator] / result[metric.denominator] : null;
  }
  return result;
}

function formatMetric(value, format) {
  if (value === null || value === undefined) return "—";
  if (format === "currency") return new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 0 }).format(value);
  if (format === "percent") return new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 }).format(value);
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(value);
}

function lineChart(rows, chart, metric) {
  if (!rows.length || !chart || !metric?.field) return '<div class="empty">连接数据源后显示趋势</div>';
  const grouped = new Map();
  for (const row of rows) {
    const key = row[chart.dimension];
    if (key != null) grouped.set(key, (grouped.get(key) || 0) + Number(row[metric.field] || 0));
  }
  const points = [...grouped.entries()].sort(([a], [b]) => String(a).localeCompare(String(b))).slice(-12);
  if (!points.length) return '<div class="empty">暂无可绘制的数据</div>';
  const max = Math.max(...points.map(([, value]) => value), 1);
  const coords = points.map(([, value], index) => [40 + index * (520 / Math.max(points.length - 1, 1)), 220 - value / max * 170]);
  const path = coords.map(([x, y], index) => `${index ? "L" : "M"}${x},${y}`).join(" ");
  const area = `${path} L${coords.at(-1)[0]},230 L${coords[0][0]},230 Z`;
  const labels = points.map(([label], index) => `<text x="${coords[index][0]}" y="250" text-anchor="middle" class="chart-label">${escapeHtml(label)}</text>`).join("");
  return `<svg class="chart" viewBox="0 0 600 270" role="img" aria-label="${escapeHtml(chart.title)}"><line x1="40" y1="220" x2="560" y2="220" class="chart-grid"/><line x1="40" y1="135" x2="560" y2="135" class="chart-grid"/><line x1="40" y1="50" x2="560" y2="50" class="chart-grid"/><path d="${area}" class="chart-area"/><path d="${path}" class="chart-line"/>${labels}</svg>`;
}

function metricsMarkup(spec, rows) {
  const values = metricValues(rows, spec.dashboard.metrics);
  return spec.dashboard.metrics.slice(0, 8).map((metric) => `<article class="metric-card"><span class="metric-label">${escapeHtml(metric.label)}</span><strong class="metric-value">${formatMetric(values[metric.id], metric.format)}</strong><span class="metric-foot">口径已记录</span></article>`).join("") || '<div class="empty">尚未定义指标</div>';
}

function workflowsMarkup(workflows) {
  return workflows.map((item, index) => `<div class="workflow-row"><span class="workflow-index">${String(index + 1).padStart(2, "0")}</span><div><h4>${escapeHtml(item.name)}</h4><p>${escapeHtml(item.output || item.purpose || "等待补充产出")}</p></div><span class="badge">${escapeHtml(item.schedule || item.trigger || "按需")}</span></div>`).join("") || '<div class="empty">尚未添加工作流</div>';
}

function connectorsMarkup(connectors) {
  return connectors.map((item) => `<div class="connector"><span class="connector-icon">${escapeHtml(item.type.slice(0, 2).toUpperCase())}</span><div><strong>${escapeHtml(item.label || item.id)}</strong><small>${escapeHtml(item.permission === "read" ? "只读连接" : item.permission === "none" ? "暂不连接" : "需确认写入")}</small></div><span class="state ${item.permission === "none" ? "off" : ""}">${item.permission === "none" ? "未启用" : "已配置"}</span></div>`).join("") || '<div class="empty">没有外部连接器</div>';
}

function overview() {
  const { spec, rows, metadata } = model;
  const chart = spec.dashboard.charts[0];
  const metric = spec.dashboard.metrics.find((item) => item.id === chart?.metric);
  return `<div class="section-head"><div><h2>今日工作态势</h2><p>${escapeHtml(spec.identity.outcome)}</p></div><p>${metadata.rowCount} 条本地数据</p></div><div class="metric-grid">${metricsMarkup(spec, rows)}</div><div class="workspace-grid"><section class="panel"><div class="panel-head"><h3>${escapeHtml(chart?.title || "业务趋势")}</h3><span class="badge">本地数据</span></div><div class="panel-body">${lineChart(rows, chart, metric)}</div></section><section class="panel"><div class="panel-head"><h3>重点工作流</h3><span class="badge">${spec.workflows.length} 项</span></div><div class="workflow-list">${workflowsMarkup(spec.workflows.slice(0, 5))}</div></section></div>`;
}

function render() {
  if (!model) return;
  const { spec, rows } = model;
  if (activeView === "overview") content.innerHTML = overview();
  else if (activeView === "workflow") content.innerHTML = `<div class="section-head"><div><h2>岗位工作流</h2><p>围绕触发、判断和产出组织重复工作</p></div></div><section class="panel"><div class="workflow-list">${workflowsMarkup(spec.workflows)}</div></section>`;
  else if (activeView === "data") {
    const headers = Object.keys(rows[0] || {}).filter((key) => !key.startsWith("__")).slice(0, 8);
    content.innerHTML = `<div class="section-head"><div><h2>数据预览</h2><p>仅展示本机标准化数据的前 20 行</p></div><span class="badge">${rows.length} 行</span></div><section class="panel table-wrap"><table><thead><tr>${headers.map((key) => `<th>${escapeHtml(key)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 20).map((row) => `<tr>${headers.map((key) => `<td>${escapeHtml(row[key])}</td>`).join("")}</tr>`).join("")}</tbody></table>${rows.length ? "" : '<div class="empty">尚未连接数据源</div>'}</section>`;
  } else content.innerHTML = `<div class="section-head"><div><h2>连接设置</h2><p>所有外部工具均为可选，默认只读</p></div></div><section class="panel"><div class="panel-body connector-list">${connectorsMarkup(spec.connectors)}</div></section>`;
}

async function load() {
  try {
    const response = await fetch("/api/workbench");
    if (!response.ok) throw new Error();
    model = await response.json();
    document.title = model.spec.identity.title;
    document.querySelector("#pageTitle").textContent = model.spec.identity.title;
    document.querySelector("#roleLabel").textContent = model.spec.identity.role;
    render();
  } catch { content.innerHTML = '<div class="error">无法读取本地工作台文件。请运行验证命令查看诊断信息。</div>'; }
}

document.querySelector("#today").textContent = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "short" }).format(new Date());
document.querySelectorAll(".nav-item").forEach((button) => button.addEventListener("click", () => { document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active")); button.classList.add("active"); activeView = button.dataset.view; document.querySelector(".sidebar").classList.remove("open"); render(); }));
document.querySelector(".menu-button").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));
document.querySelector("#refreshButton").addEventListener("click", load);
load();
