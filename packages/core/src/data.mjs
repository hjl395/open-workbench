const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TRUE_VALUES = new Set(["true", "yes", "1"]);
const FALSE_VALUES = new Set(["false", "no", "0"]);

export function isRealDate(value) {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function inferType(values) {
  const present = values.map((value) => value.trim()).filter(Boolean);
  if (!present.length) return "string";
  if (present.every(isRealDate)) return "date";
  if (present.every((value) => Number.isFinite(Number(value)))) return "number";
  if (present.every((value) => TRUE_VALUES.has(value.toLowerCase()) || FALSE_VALUES.has(value.toLowerCase()))) return "boolean";
  return "string";
}

export function normalize(records, columns, dateColumn) {
  return records.map((record, rowIndex) => {
    const output = {};
    for (const column of columns) {
      const raw = record[column.name]?.trim() ?? "";
      if (!raw) output[column.name] = null;
      else if (column.type === "number") {
        const value = Number(raw);
        if (!Number.isFinite(value)) throw new Error(`Invalid number in ${column.name}, row ${rowIndex + 2}`);
        output[column.name] = value;
      } else if (column.type === "date") {
        if (!isRealDate(raw)) throw new Error(`Invalid date in ${column.name}, row ${rowIndex + 2}`);
        output[column.name] = raw;
      } else if (column.type === "boolean") {
        const value = raw.toLowerCase();
        if (!TRUE_VALUES.has(value) && !FALSE_VALUES.has(value)) throw new Error(`Invalid boolean in ${column.name}, row ${rowIndex + 2}`);
        output[column.name] = TRUE_VALUES.has(value);
      } else output[column.name] = raw;
    }
    if (dateColumn && output[dateColumn]) {
      output.__year = output[dateColumn].slice(0, 4);
      output.__month = output[dateColumn].slice(0, 7);
    }
    return output;
  });
}

export function calculateMetrics(rows, metrics) {
  const result = {};
  for (const metric of metrics) {
    const values = metric.field ? rows.map((row) => row[metric.field]).filter((value) => value !== null) : [];
    if (metric.operation === "sum") result[metric.id] = values.reduce((sum, value) => sum + value, 0);
    else if (metric.operation === "count") result[metric.id] = metric.field ? values.length : rows.length;
    else if (metric.operation === "count_distinct") result[metric.id] = new Set(values).size;
    else if (metric.operation === "average") result[metric.id] = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    else if (metric.operation === "ratio") {
      const denominator = result[metric.denominator];
      result[metric.id] = denominator ? result[metric.numerator] / denominator : null;
    }
  }
  return result;
}
