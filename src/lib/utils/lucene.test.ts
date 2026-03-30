import { describe, it, expect } from "vitest";
import {
  escapeLucene,
  escapeQuotes,
  luceneOr,
  luceneAnd,
  luceneDateRange,
} from "./lucene";

describe("escapeLucene", () => {
  it("escapes special Lucene characters", () => {
    expect(escapeLucene("hello+world")).toBe("hello\\+world");
    expect(escapeLucene('test"query')).toBe('test\\"query');
    expect(escapeLucene("a:b")).toBe("a\\:b");
    expect(escapeLucene("(foo)")).toBe("\\(foo\\)");
  });

  it("trims whitespace", () => {
    expect(escapeLucene("  hello  ")).toBe("hello");
  });

  it("returns empty string for non-string input", () => {
    expect(escapeLucene(null as unknown as string)).toBe("");
    expect(escapeLucene(undefined as unknown as string)).toBe("");
    expect(escapeLucene(123 as unknown as string)).toBe("");
  });

  it("handles empty string", () => {
    expect(escapeLucene("")).toBe("");
  });
});

describe("escapeQuotes", () => {
  it("escapes double quotes", () => {
    expect(escapeQuotes('hello "world"')).toBe('hello \\"world\\"');
  });

  it("returns empty string for non-string", () => {
    expect(escapeQuotes(null as unknown as string)).toBe("");
  });

  it("handles string with no quotes", () => {
    expect(escapeQuotes("no quotes here")).toBe("no quotes here");
  });
});

describe("luceneOr", () => {
  it("builds OR clause from values", () => {
    expect(luceneOr(["DST", "1031"])).toBe('("DST" OR "1031")');
  });

  it("adds field prefix when provided", () => {
    expect(luceneOr(["CA", "TX"], "state")).toBe('state:("CA" OR "TX")');
  });

  it("handles single value", () => {
    expect(luceneOr(["DST"])).toBe('("DST")');
  });

  it("escapes quotes in values", () => {
    expect(luceneOr(['test"val'])).toBe('("test\\"val")');
  });
});

describe("luceneAnd", () => {
  it("joins parts with AND", () => {
    expect(luceneAnd(["a:1", "b:2"])).toBe("a:1 AND b:2");
  });

  it("filters empty strings", () => {
    expect(luceneAnd(["a:1", "", "b:2"])).toBe("a:1 AND b:2");
  });

  it("returns wildcard for empty input", () => {
    expect(luceneAnd([])).toBe("*");
    expect(luceneAnd(["", ""])).toBe("*");
  });

  it("handles single part", () => {
    expect(luceneAnd(["a:1"])).toBe("a:1");
  });
});

describe("luceneDateRange", () => {
  it("builds date range with both bounds", () => {
    expect(luceneDateRange("filedAt", "2025-01-01", "2025-06-30")).toBe(
      "filedAt:[2025-01-01 TO 2025-06-30]"
    );
  });

  it("uses wildcard start when only 'to' is given", () => {
    expect(luceneDateRange("filedAt", undefined, "2025-06-30")).toBe(
      "filedAt:[* TO 2025-06-30]"
    );
  });

  it("uses today as end when only 'from' is given", () => {
    const result = luceneDateRange("filedAt", "2025-01-01");
    expect(result).toMatch(/^filedAt:\[2025-01-01 TO \d{4}-\d{2}-\d{2}\]$/);
  });

  it("returns empty string when no dates given", () => {
    expect(luceneDateRange("filedAt")).toBe("");
    expect(luceneDateRange("filedAt", undefined, undefined)).toBe("");
  });
});
