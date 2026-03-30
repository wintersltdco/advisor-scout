import { describe, it, expect } from "vitest";
import { buildFormDQuery, buildFanOutQueries } from "./queries";
import type { SearchParams } from "./types";

describe("buildFormDQuery", () => {
  describe("DST strategy", () => {
    it("builds query with DST keywords and exemptions", () => {
      const { query, strategyLabel } = buildFormDQuery({
        strategy: "dst",
        state: "CO",
      });
      expect(query).toContain("primaryIssuer.entityName:");
      expect(query).toContain("DST");
      expect(query).toContain("1031");
      expect(query).toContain('federalExemptionsExclusions.item:("06b" OR "06c")');
      expect(query).toContain('stateOrCountry:"CO"');
      expect(strategyLabel).toBe("DST/1031");
    });

    it("includes TIC and Business Trust signals", () => {
      const { query } = buildFormDQuery({ strategy: "dst" });
      expect(query).toContain("isTenantInCommonType:true");
      expect(query).toContain('"Business Trust"');
      expect(query).toContain('"Real Estate"');
    });

    it("uses custom keywords when provided", () => {
      const { query } = buildFormDQuery({
        strategy: "dst",
        keywords: ["Inland", "Exchange"],
      });
      expect(query).toContain('"Inland"');
      expect(query).toContain('"Exchange"');
    });

    it("adds date range when provided", () => {
      const { query } = buildFormDQuery({
        strategy: "dst",
        dateFrom: "2025-01-01",
        dateTo: "2025-06-30",
      });
      expect(query).toContain("filedAt:[2025-01-01 TO 2025-06-30]");
    });
  });

  describe("advisors strategy", () => {
    it("builds broad geographic query", () => {
      const { query, strategyLabel } = buildFormDQuery({
        strategy: "advisors",
        state: "TX",
      });
      expect(query).toContain('stateOrCountry:"TX"');
      expect(query).not.toContain("entityName:");
      expect(query).not.toContain("industryGroupType:");
      expect(strategyLabel).toBe("Advisors by geography");
    });

    it("defaults to last 6 months when no filters", () => {
      const { query } = buildFormDQuery({ strategy: "advisors" });
      expect(query).toContain("filedAt:[");
    });

    it("includes city filter when provided", () => {
      const { query } = buildFormDQuery({
        strategy: "advisors",
        state: "CO",
        city: "Denver",
      });
      expect(query).toContain('city:"Denver"');
    });
  });

  describe("custom strategy", () => {
    it("searches across multiple fields", () => {
      const { query } = buildFormDQuery({
        strategy: "custom",
        keywords: ["Inland"],
      });
      expect(query).toContain("recipientName:");
      expect(query).toContain("associatedBDName:");
      expect(query).toContain("entityName:");
    });

    it("handles multiple keywords", () => {
      const { query } = buildFormDQuery({
        strategy: "custom",
        keywords: ["Inland", "Real Estate"],
      });
      expect(query).toContain('"Inland"');
      expect(query).toContain('"Real Estate"');
    });
  });

  describe("firm strategy", () => {
    it("searches by firm name across fields", () => {
      const { query, strategyLabel } = buildFormDQuery({
        strategy: "firm",
        firmName: "Blackstone",
      });
      expect(query).toContain('associatedBDName:"Blackstone"');
      expect(query).toContain('recipientName:"Blackstone"');
      expect(query).toContain('entityName:"Blackstone"');
      expect(strategyLabel).toBe("Firm: Blackstone");
    });

    it("handles undefined firmName gracefully", () => {
      const { strategyLabel } = buildFormDQuery({ strategy: "firm" });
      expect(strategyLabel).toBe("Firm: unknown");
    });

    it("escapes quotes in firm name", () => {
      const { query } = buildFormDQuery({
        strategy: "firm",
        firmName: 'O\'Brien & Associates',
      });
      expect(query).toContain("O'Brien & Associates");
    });
  });

  describe("defaults", () => {
    it("defaults to advisors strategy when not specified", () => {
      const { strategyLabel } = buildFormDQuery({});
      expect(strategyLabel).toBe("Advisors by geography");
    });
  });
});

describe("buildFanOutQueries", () => {
  it("adds geographic query for DST strategy with state", () => {
    const queries = buildFanOutQueries({ strategy: "dst", state: "CO" });
    expect(queries.length).toBeGreaterThanOrEqual(2);
    const labels = queries.map((q) => q.strategyLabel);
    expect(labels).toContain("DST/1031");
    expect(labels).toContain("Advisors by geography");
  });

  it("adds DST query for advisor strategy with state", () => {
    const queries = buildFanOutQueries({ strategy: "advisors", state: "TX" });
    expect(queries.length).toBeGreaterThanOrEqual(2);
    const labels = queries.map((q) => q.strategyLabel);
    expect(labels).toContain("Advisors by geography");
    expect(labels).toContain("DST/1031");
  });

  it("adds DST query for custom strategy with DST keywords", () => {
    const queries = buildFanOutQueries({
      strategy: "custom",
      keywords: ["DST"],
    });
    const labels = queries.map((q) => q.strategyLabel);
    expect(labels).toContain("Custom keyword");
    expect(labels).toContain("DST/1031");
  });

  it("does not add extra DST query for non-DST custom keywords", () => {
    const queries = buildFanOutQueries({
      strategy: "custom",
      keywords: ["random term"],
    });
    expect(queries).toHaveLength(1);
    expect(queries[0].strategyLabel).toBe("Custom keyword");
  });

  it("returns single query for firm strategy", () => {
    const queries = buildFanOutQueries({
      strategy: "firm",
      firmName: "Test Firm",
    });
    expect(queries).toHaveLength(1);
  });
});
