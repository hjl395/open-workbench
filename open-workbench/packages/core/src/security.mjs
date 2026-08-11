const SENSITIVE_NAME = /(token|secret|password|passwd|cookie|private.?key|access.?key)/i;
const PERSONAL_NAME = /(name|phone|mobile|email|address|wechat|wecom|id.?card|姓名|手机|电话|邮箱|地址|微信|身份证)/i;
const SECRET_VALUE = /(sk-[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]+PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,})/;

export function scanColumns(headers, records) {
  const blocked = [];
  const warnings = [];
  for (const header of headers) {
    if (SENSITIVE_NAME.test(header)) blocked.push({ field: header, reason: "credential-like column name" });
    else if (PERSONAL_NAME.test(header)) warnings.push({ field: header, reason: "possible personal data" });
  }
  for (const [index, record] of records.slice(0, 200).entries()) {
    for (const [field, value] of Object.entries(record)) {
      if (SECRET_VALUE.test(value)) blocked.push({ field, row: index + 2, reason: "credential-like value" });
    }
  }
  return { blocked, warnings };
}

export function redact(value) {
  if (typeof value === "string") return SECRET_VALUE.test(value) ? "[REDACTED]" : value;
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, SENSITIVE_NAME.test(key) ? "[REDACTED]" : redact(child)]));
  }
  return value;
}
