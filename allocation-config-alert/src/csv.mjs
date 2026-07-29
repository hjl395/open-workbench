export function parseAnnotatedCsv(value) {
  const records = []; let row = []; let field = ""; let quoted = false;
  const text = String(value || "").replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field.replace(/\r$/, "")); records.push(row); row = []; field = ""; }
    else field += char;
  }
  if (field || row.length) { row.push(field.replace(/\r$/, "")); records.push(row); }
  return records.map((record) => {
    const match = String(record[0] || "").match(/^\[row=(\d+)\]\s?(.*)$/);
    return { sheetRow: match ? Number(match[1]) : null, values: match ? [match[2], ...record.slice(1)] : record };
  });
}

export function rowsFromCsv(value, period) {
  const records = parseAnnotatedCsv(value); const headers = records[0]?.values || [];
  return records.slice(1).map((record) => {
    const row = { sheetRow: record.sheetRow };
    headers.forEach((header, index) => { const key = header.trim(); if (key && !(key in row)) row[key] = record.values[index] || ""; });
    return row;
  })
    .filter((row) => Number(String(row["放量期数"]).match(/\d+/)?.[0]) === Number(period) && String(row["跟进人"] || "").trim());
}
