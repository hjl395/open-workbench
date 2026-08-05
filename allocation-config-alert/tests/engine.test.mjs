import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/engine.mjs";

const config = { minimumRankingSample: 50, momentsTopCount: 2, spreadsheetToken: "x", sheetId: "y", sheetName: "放量目标" };
const row = (name, roi, overrides = {}) => ({ sheetRow: 2, 放量期数: "309期", 跟进人: name, 分组: "一组", 当期例子数: "100", 当期roi: String(roi), 档位: "王者", "朋友圈/视频号": "0", "抖音/风车": "100", 小红书: "0", 总例子: "100", 调量后: "100", ...overrides });

test("识别渠道合计和CRM配置错误", () => { const result = analyze([row("甲", 2, { "朋友圈/视频号": "50", 总例子: "120", "【朋友圈】crm检查！手动填": "40" })], 309, config); assert.equal(result.errors.some((item) => item.type === "channel_total_mismatch"), true); assert.equal(result.errors.some((item) => item.type.startsWith("crm_mismatch")), true); });
test("白金档不得配置高质量渠道", () => { const result = analyze([row("甲", 2, { 档位: "白金", 小红书: "50", "抖音/风车": "50" })], 309, config); assert.equal(result.errors.some((item) => item.type === "platinum_channel_violation"), true); });
test("少于50例子不参与ROI排名", () => { const rows = [row("甲", 2, { "朋友圈/视频号": "100", "抖音/风车": "0" }), row("乙", 10, { 当期例子数: "7" }), row("丙", 1, { "朋友圈/视频号": "100", "抖音/风车": "0" })]; const result = analyze(rows, 309, config); assert.deepEqual(result.insufficientSamples.map((item) => item.salesperson), ["乙"]); assert.equal(result.reviews.some((item) => item.salesperson === "乙" && item.type.includes("top")), false); });
test("识别朋友圈排名配置倒挂", () => { const rows = [row("甲", 3), row("乙", 2, { "朋友圈/视频号": "100", "抖音/风车": "0" }), row("丙", 1, { "朋友圈/视频号": "100", "抖音/风车": "0" })]; const result = analyze(rows, 309, config); assert.equal(result.reviews.some((item) => item.salesperson === "甲" && item.type === "moments_top6_missing"), true); assert.equal(result.reviews.some((item) => item.salesperson === "丙" && item.type === "moments_outside_top6"), true); });
test("识别放量期数错填且不对错期行继续做配置判断", () => { const rows = [row("甲", 2), row("乙", 3, { 放量期数: "308期", 总例子: "120" }), row("丙", 1, { 放量期数: "" })]; const result = analyze(rows, 309, config); assert.deepEqual(result.errors.filter((item) => item.type === "wrong_allocation_period").map((item) => item.salesperson), ["乙", "丙"]); assert.equal(result.errors.some((item) => item.salesperson === "乙" && item.type === "channel_total_mismatch"), false); assert.equal(result.counts.rows, 3); });
