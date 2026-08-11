import test from "node:test";
import assert from "node:assert/strict";
import { inferType, isRealDate, calculateMetrics } from "../packages/core/src/data.mjs";

test("infers stable types and rejects impossible dates", () => {
  assert.equal(inferType(["1", "2.5"]), "number");
  assert.equal(inferType(["2026-01-01", "2026-01-02"]), "date");
  assert.equal(isRealDate("2026-02-30"), false);
});

test("calculates base and ratio metrics", () => {
  const values = calculateMetrics([{ revenue: 100, cost: 20 }, { revenue: 50, cost: 10 }], [
    { id: "revenue", operation: "sum", field: "revenue" },
    { id: "cost", operation: "sum", field: "cost" },
    { id: "roi", operation: "ratio", numerator: "revenue", denominator: "cost" }
  ]);
  assert.deepEqual(values, { revenue: 150, cost: 30, roi: 5 });
});
