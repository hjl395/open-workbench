import test from "node:test";
import assert from "node:assert/strict";
import { rowsFromCsv } from "../src/csv.mjs";

test("重复表头优先保留左侧正式字段", () => {
  const csv = "[row=1] 放量期数,跟进人,档位,档位\n[row=2] 309期,甲,王者,\n";
  assert.equal(rowsFromCsv(csv, 309)[0]["档位"], "王者");
});
