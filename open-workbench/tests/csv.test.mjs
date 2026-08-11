import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../packages/core/src/csv.mjs";

test("parses quoted commas, newlines, and BOM", () => {
  const parsed = parseCsv('\uFEFFdate,title,value\n2026-01-01,"hello, world",2\n2026-01-02,"two\nlines",3\n');
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.records[0].title, "hello, world");
  assert.equal(parsed.records[1].title, "two\nlines");
});

test("rejects inconsistent rows", () => {
  assert.throws(() => parseCsv("a,b\n1\n"), /expected 2/);
});
