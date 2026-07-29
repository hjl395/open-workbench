import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/engine.mjs";

const config = { historyPeriods: 5, warningDelta: 0.05, criticalDelta: 0.10, fixedFloors: { 好友添加率: 0.85 } };
const groups = ["陈磊", "兴文", "秋生"];
function period(periodNumber, overrides = {}) { return { period: periodNumber, groups: Object.fromEntries(groups.map((group) => [group, { 例子数量: "100", 添加好友人数: "90", 好友添加率: "90%", 第二天看课率: "55%", day1day2看课率差: "15%", ...overrides[group] }])) }; }
function history(currentOverrides = {}) { return [303, 304, 305, 306, 307].map((value) => period(value)).concat(period(308, currentOverrides)); }

test("使用同组近5期平均值", () => { const result = analyze(history({ 陈磊: { 好友添加率: "84%" } }), 308, config); const item = result.anomalies.find((row) => row.group === "陈磊" && row.metric === "好友添加率"); assert.equal(item.baseline, 0.9); assert.equal(item.severity, "red"); });
test("下降5个百分点标黄", () => { const local = { ...config, fixedFloors: {} }; const result = analyze(history({ 陈磊: { 第二天看课率: "49%" } }), 308, local); assert.equal(result.anomalies.find((row) => row.metric === "第二天看课率").severity, "yellow"); });
test("下降10个百分点标红", () => { const local = { ...config, fixedFloors: {} }; const result = analyze(history({ 陈磊: { 第二天看课率: "44%" } }), 308, local); assert.equal(result.anomalies.find((row) => row.metric === "第二天看课率").severity, "red"); });
test("两组有数据时识别第三组缺数", () => { const result = analyze(history({ 秋生: { 第二天看课率: "0%" } }), 308, config); assert.equal(result.anomalies.some((row) => row.group === "秋生" && row.type === "missing_metric"), true); });
test("只有一组有数据时暂不开放指标", () => { const result = analyze(history({ 陈磊: { 第二天看课率: "0%" }, 秋生: { 第二天看课率: "0%" } }), 308, config); assert.equal(result.anomalies.some((row) => row.metric === "第二天看课率"), false); });
test("掉点高于近5期均值触发预警", () => { const result = analyze(history({ 陈磊: { day1day2看课率差: "21%" } }), 308, { ...config, fixedFloors: {} }); assert.equal(result.anomalies.find((row) => row.metric === "day1day2看课率差").severity, "yellow"); });
test("后一天指标未开放时不检查对应掉点", () => { const rows = history({ 陈磊: { 第三天看课率: "0%", day2day3看课率差: "55%" }, 兴文: { 第三天看课率: "0%", day2day3看课率差: "60%" }, 秋生: { 第三天看课率: "0%", day2day3看课率差: "0%" } }); const result = analyze(rows, 308, { ...config, fixedFloors: {} }); assert.equal(result.anomalies.some((row) => row.metric === "day2day3看课率差"), false); });
test("识别人数倒挂", () => { const result = analyze(history({ 陈磊: { 例子数量: "100", 添加好友人数: "110" } }), 308, config); assert.equal(result.anomalies.some((row) => row.type === "count_inversion"), true); });
