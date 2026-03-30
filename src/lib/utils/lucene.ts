/** Escape special Lucene characters for safe query building */
export function escapeLucene(s: string): string {
  if (typeof s !== "string") return "";
  return s.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, "\\$&").trim();
}

/** Escape double quotes for use inside Lucene quoted strings */
export function escapeQuotes(s: string): string {
  if (typeof s !== "string") return "";
  return s.replace(/"/g, '\\"');
}

/** Build an OR clause from multiple values: ("val1" OR "val2") */
export function luceneOr(values: string[], field?: string): string {
  const escaped = values.map((v) => `"${escapeQuotes(v)}"`);
  const clause = `(${escaped.join(" OR ")})`;
  return field ? `${field}:${clause}` : clause;
}

/** Build an AND clause from query parts, filtering out empty strings */
export function luceneAnd(parts: string[]): string {
  const valid = parts.filter(Boolean);
  return valid.length > 0 ? valid.join(" AND ") : "*";
}

/** Build a date range clause */
export function luceneDateRange(
  field: string,
  from?: string,
  to?: string
): string {
  if (!from && !to) return "";
  const start = from || "*";
  const end = to || new Date().toISOString().slice(0, 10);
  return `${field}:[${start} TO ${end}]`;
}
