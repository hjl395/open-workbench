import fs from "node:fs";
import path from "node:path";

function rangeDate(year, range, anchorMonth) {
  const [[sm, sd], [em, ed]] = range.split("-").map((part) => part.split(".").map(Number)); let sy = year; let ey = year;
  if (anchorMonth === 1 && sm === 12) sy -= 1; if (anchorMonth === 12 && em === 1) ey += 1; if (em < sm && ey === sy) ey += 1;
  return { start: new Date(sy, sm - 1, sd), end: new Date(ey, em - 1, ed, 23, 59, 59, 999) };
}

export function loadPeriods(paths, root) {
  const file = paths.map((item) => path.isAbsolute(item) ? item : path.resolve(root, item)).find(fs.existsSync);
  if (!file) throw new Error("期数日历不存在");
  const periods = []; const html = fs.readFileSync(file, "utf8"); const pattern = /data-issue="(\d+)"[^>]*><td>\d+期<\/td><td>(\d{4})<\/td><td>(\d+)月<\/td><td>[^<]+<\/td><td>(\d{2}\.\d{2}-\d{2}\.\d{2})<\/td>/g;
  for (const match of html.matchAll(pattern)) periods.push({ period: Number(match[1]), operation: rangeDate(Number(match[2]), match[4], Number(match[3])) });
  return periods;
}

export function currentOperationPeriod(periods, now) { return periods.find((item) => item.operation.start <= now && now <= item.operation.end)?.period || null; }
