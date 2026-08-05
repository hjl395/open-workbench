const n = (value) => { const parsed = Number(String(value ?? "").replace(/[,%\s]/g, "")); return Number.isFinite(parsed) ? parsed : 0; };
const text = (value) => String(value ?? "").trim();
const configured = (row, key) => text(row[key]) !== "";

function anomaly(type, severity, row, reason, details = {}) {
  return { key: `${row?.["跟进人"] || "全局"}:${type}`, type, severity, salesperson: row?.["跟进人"] || "配置表", group: row?.["分组"] || "-", sheetRow: row?.sheetRow, reason, details };
}

export function analyze(rows, period, config) {
  const errors = []; const reviews = []; const samples = [];
  const targetRows = [];
  for (const row of rows) {
    const configuredPeriod = Number(text(row["放量期数"]).match(/\d+/)?.[0]);
    if (configuredPeriod !== Number(period)) {
      errors.push(anomaly("wrong_allocation_period", "red", row, `放量期数为${text(row["放量期数"]) || "空"}，应为${period}期`, { configuredPeriod: Number.isFinite(configuredPeriod) ? configuredPeriod : null, expectedPeriod: Number(period) }));
    } else targetRows.push(row);
  }
  const parsed = targetRows.map((row) => ({ ...row, examples: n(row["当期例子数"]), roi: n(row["当期roi"]), moments: n(row["朋友圈/视频号"]), douyin: n(row["抖音/风车"]), redbook: n(row["小红书"]), total: n(row["总例子"]), adjusted: n(row["调量后"]) }));
  for (const row of parsed) {
    const channelTotal = row.moments + row.douyin + row.redbook;
    if (channelTotal !== row.total) errors.push(anomaly("channel_total_mismatch", "red", row, `渠道合计${channelTotal}与总例子${row.total}不一致`, { channelTotal, total: row.total }));
    if (configured(row, "调量后") && row.adjusted !== row.total) errors.push(anomaly("adjusted_total_mismatch", "red", row, `调量后${row.adjusted}与配置总量${row.total}不一致`, { adjusted: row.adjusted, total: row.total }));
    if (text(row["档位"]) === "白金" && (row.moments > 0 || row.redbook > 0)) errors.push(anomaly("platinum_channel_violation", "red", row, "白金档配置了朋友圈/视频号或小红书", { moments: row.moments, redbook: row.redbook }));
    for (const [targetKey, crmKey, channel] of [["朋友圈/视频号", "【朋友圈】crm检查！手动填", "朋友圈/视频号"], ["抖音/风车", "【抖音】crm检查！手动填", "抖音/风车"], ["小红书", "【小红书】crm检查！手动填", "小红书"]]) {
      if (configured(row, crmKey) && n(row[targetKey]) !== n(row[crmKey])) errors.push(anomaly(`crm_mismatch_${channel}`, "red", row, `${channel}配置${n(row[targetKey])}与CRM手工值${n(row[crmKey])}不一致`, { channel, configured: n(row[targetKey]), crm: n(row[crmKey]) }));
    }
    if (!text(row["档位"]) && row.total > 0) reviews.push(anomaly("missing_tier", "yellow", row, "已配置放量但月档位为空，请确认档位", { total: row.total }));
    if (row.examples < config.minimumRankingSample) samples.push({ salesperson: row["跟进人"], group: row["分组"], examples: row.examples, roi: row.roi, sheetRow: row.sheetRow });
  }
  const mature = parsed.filter((row) => row.examples >= config.minimumRankingSample).sort((a, b) => b.roi - a.roi);
  const expectedMoments = new Set(mature.slice(0, Math.min(config.momentsTopCount, mature.length)).map((row) => row["跟进人"]));
  const actualMoments = new Set(mature.filter((row) => row.moments > 0).map((row) => row["跟进人"]));
  for (const row of mature) {
    if (expectedMoments.has(row["跟进人"]) && !actualMoments.has(row["跟进人"])) reviews.push(anomaly("moments_top6_missing", "yellow", row, `成熟样本当期ROI排名前${config.momentsTopCount}，但未配置朋友圈/视频号`, { roi: row.roi }));
    if (!expectedMoments.has(row["跟进人"]) && actualMoments.has(row["跟进人"])) reviews.push(anomaly("moments_outside_top6", "yellow", row, `不在成熟样本当期ROI前${config.momentsTopCount}，但配置了朋友圈/视频号`, { roi: row.roi }));
  }
  const redbookRecipients = mature.filter((row) => row.redbook > 0); const expectedRedbook = new Set(mature.slice(0, redbookRecipients.length).map((row) => row["跟进人"]));
  for (const row of mature) {
    const actual = row.redbook > 0; const expected = expectedRedbook.has(row["跟进人"]);
    if (actual !== expected) reviews.push(anomaly(actual ? "redbook_rank_inversion" : "redbook_rank_missing", "yellow", row, actual ? "小红书配置对象不在同人数ROI连续前列" : "ROI排名更高但未配置小红书", { roi: row.roi, recipientCount: redbookRecipients.length }));
  }
  const anomalies = [...errors, ...reviews];
  return { schemaVersion: 1, period: Number(period), generatedAt: new Date().toISOString(), source: { spreadsheetToken: config.spreadsheetToken, sheetId: config.sheetId, sheetName: config.sheetName }, counts: { rows: rows.length, errors: errors.length, reviews: reviews.length, insufficientSamples: samples.length }, errors, reviews, insufficientSamples: samples, anomalies };
}
