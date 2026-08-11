export function parseCsv(text) {
  const input = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error("CSV contains an unclosed quoted field");
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }
  if (rows.length < 2) throw new Error("CSV must contain a header and at least one data row");

  const headers = rows[0].map((value) => value.trim());
  if (headers.some((value) => !value)) throw new Error("CSV contains an empty header");
  if (new Set(headers).size !== headers.length) throw new Error("CSV contains duplicate headers");

  const records = rows.slice(1).filter((values) => values.some((value) => value !== "")).map((values, offset) => {
    if (values.length !== headers.length) {
      throw new Error(`CSV row ${offset + 2} has ${values.length} fields; expected ${headers.length}`);
    }
    return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
  });
  return { headers, records };
}
