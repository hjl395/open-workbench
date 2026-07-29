const GROUPS = ["陈磊", "兴文", "秋生"];
const COUNT_RULES = [
  ["添加好友人数", "例子数量"], ["进群总学员人数", "添加好友人数"],
  ["第一天完课人数", "第一天看课人数"], ["第二天完课人数", "第二天看课人数"], ["第三天完课人数", "第三天看课人数"]
];
const DROP_METRICS = new Set(["day1day2看课率差", "day2day3看课率差", "day1day2作业率差", "day2day3作业率差"]);
const DROP_PREREQUISITES = { "day1day2看课率差": "第二天看课率", "day2day3看课率差": "第三天看课率", "day1day2作业率差": "第二日作业率", "day2day3作业率差": "第三天作业率" };

function cleanLabel(value) { return String(value || "").trim().replace(/\s+/g, ""); }
function rate(value) { const text = String(value ?? "").trim(); if (!text) return null; const parsed = Number(text.replace("%", "")); return Number.isFinite(parsed) ? (text.includes("%") ? parsed / 100 : parsed) : null; }
function number(value) { const parsed = Number(String(value ?? "").replace(/[, ]/g, "")); return Number.isFinite(parsed) ? parsed : null; }
function average(values) { return values.reduce((sum, value) => sum + value, 0) / values.length; }

export function parseMatrix(matrix) {
  const periods = [];
  for (let column = 1; column < matrix[0].length; column += 1) {
    const match = String(matrix[0][column] || "").match(/(\d+)期汇总/); if (!match) continue;
    const groups = {};
    for (let offset = 0; offset < 3; offset += 1) {
      const group = String(matrix[1][column + offset] || "").trim(); if (!group) continue;
      const metrics = {};
      for (let row = 2; row < matrix.length; row += 1) { const label = cleanLabel(matrix[row][0]); if (label) metrics[label] = String(matrix[row][column + offset] ?? "").trim(); }
      groups[group] = metrics;
    }
    periods.push({ period: Number(match[1]), groups });
  }
  return periods;
}

export function analyze(periods, requestedPeriod, config, generatedAt = new Date().toISOString()) {
  const currentIndex = periods.findIndex((item) => item.period === requestedPeriod); if (currentIndex < 0) throw new Error(`表中找不到 ${requestedPeriod} 期`);
  const current = periods[currentIndex]; const history = periods.slice(Math.max(0, currentIndex - config.historyPeriods), currentIndex);
  const checks = []; const anomalies = [];
  const formulaErrors = Object.values(current.groups).flatMap((metrics) => Object.entries(metrics).filter(([, value]) => /#(?:REF|DIV\/0|VALUE|N\/A|NAME|NUM|NULL)!?/i.test(value)));
  checks.push({ id: "formula_errors", passed: formulaErrors.length === 0, message: formulaErrors.length ? `发现 ${formulaErrors.length} 个公式错误` : "未发现公式错误" });
  checks.push({ id: "history_complete", passed: history.length === config.historyPeriods, message: `可用历史期数 ${history.length}/${config.historyPeriods}` });
  for (const group of GROUPS) if (!current.groups[group]) anomalies.push({ severity: "red", type: "missing_group", group, metric: "小组数据", reason: "当前期缺少小组数据" });
  for (const [child, parent] of COUNT_RULES) for (const group of GROUPS) {
    const childValue = number(current.groups[group]?.[child]); const parentValue = number(current.groups[group]?.[parent]);
    if (childValue != null && parentValue != null && childValue > parentValue) anomalies.push({ severity: "red", type: "count_inversion", group, metric: child, current: childValue, reason: `${child}大于${parent}` });
  }
  const metricNames = Object.keys(current.groups[GROUPS[0]] || {}).filter((name) => name.includes("率"));
  for (const metric of metricNames) {
    const values = GROUPS.map((group) => rate(current.groups[group]?.[metric])); const nonzero = values.filter((value) => value != null && value > 0).length;
    const prerequisite = DROP_PREREQUISITES[metric];
    const prerequisiteValues = prerequisite ? GROUPS.map((group) => rate(current.groups[group]?.[prerequisite])) : values;
    const eligibleCount = prerequisiteValues.filter((value) => value != null && value > 0).length;
    if (eligibleCount < 2 || nonzero < 2) { checks.push({ id: `stage:${metric}`, passed: true, skipped: true, message: `${metric}尚未开放检查` }); continue; }
    for (let index = 0; index < GROUPS.length; index += 1) {
      const group = GROUPS[index]; const currentValue = values[index];
      if (prerequisite && (!prerequisiteValues[index] || prerequisiteValues[index] <= 0)) continue;
      if (currentValue == null || currentValue === 0) { anomalies.push({ severity: "red", type: "missing_metric", group, metric, current: currentValue, reason: "其他小组已有数据，本组仍为0或空" }); continue; }
      if (currentValue < 0 || currentValue > 1) { anomalies.push({ severity: "red", type: "invalid_rate", group, metric, current: currentValue, reason: "比率超出0%-100%" }); continue; }
      const historical = history.map((item) => rate(item.groups[group]?.[metric])).filter((value) => value != null && value > 0);
      if (!historical.length) continue;
      const baseline = average(historical); const adverseDelta = DROP_METRICS.has(metric) ? currentValue - baseline : baseline - currentValue;
      const floor = config.fixedFloors[metric]; const floorFailed = !DROP_METRICS.has(metric) && floor != null && currentValue < floor;
      if (adverseDelta >= config.warningDelta || floorFailed) {
        const severity = adverseDelta >= config.criticalDelta || floorFailed ? "red" : "yellow";
        const reasons = []; if (adverseDelta >= config.warningDelta) reasons.push(`${DROP_METRICS.has(metric) ? "高于" : "低于"}近5期均值${(adverseDelta * 100).toFixed(1)}个百分点`); if (floorFailed) reasons.push(`低于固定底线${(floor * 100).toFixed(0)}%`);
        anomalies.push({ severity, type: DROP_METRICS.has(metric) ? "drop_risk" : "rate_risk", group, metric, current: currentValue, baseline, delta: currentValue - baseline, floor, reason: reasons.join("；") });
      }
    }
  }
  const qualityPassed = checks.filter((item) => !item.skipped).every((item) => item.passed);
  const counts = { red: anomalies.filter((item) => item.severity === "red").length, yellow: anomalies.filter((item) => item.severity === "yellow").length, total: anomalies.length };
  return { schemaVersion: 1, period: requestedPeriod, generatedAt, historyPeriods: history.map((item) => item.period), qualityPassed, checks, anomalies, counts };
}
