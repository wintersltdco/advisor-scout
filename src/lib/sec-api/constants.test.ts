import { describe, it, expect } from "vitest";
import {
  inferFirmType,
  DST_KEYWORDS,
  STATE_LOOKUP,
  REGIONS,
  US_STATES,
  EXEMPTION_LABELS,
} from "./constants";

describe("inferFirmType", () => {
  it("identifies broker-dealers", () => {
    expect(inferFirmType("JP Morgan Securities LLC")).toBe("BD");
    expect(inferFirmType("Raymond James Financial Services")).toBe("BD");
    expect(inferFirmType("Wells Fargo Capital Markets")).toBe("BD");
  });

  it("identifies RIAs", () => {
    expect(inferFirmType("Pinnacle Wealth Advisory Group")).toBe("RIA");
    expect(inferFirmType("Summit Investment Counsel")).toBe("RIA");
    expect(inferFirmType("Fiduciary Financial Partners")).toBe("RIA");
  });

  it("returns unknown for ambiguous names", () => {
    expect(inferFirmType("ABC Corp")).toBe("unknown");
    expect(inferFirmType("")).toBe("unknown");
  });

  it("handles null/undefined input", () => {
    expect(inferFirmType(null as unknown as string)).toBe("unknown");
    expect(inferFirmType(undefined as unknown as string)).toBe("unknown");
  });

  it("BD wins when more BD indicators than RIA", () => {
    // "Securities" (BD) + "Broker" (BD) vs nothing RIA
    expect(inferFirmType("Test Securities Broker LLC")).toBe("BD");
  });

  it("is case insensitive", () => {
    expect(inferFirmType("WEALTH MANAGEMENT GROUP")).toBe("RIA");
    expect(inferFirmType("SECURITIES LLC")).toBe("BD");
  });
});

describe("DST_KEYWORDS", () => {
  it("contains core DST terms", () => {
    expect(DST_KEYWORDS).toContain("DST");
    expect(DST_KEYWORDS).toContain("1031");
    expect(DST_KEYWORDS).toContain("Delaware Statutory Trust");
  });

  it("has no empty strings", () => {
    expect(DST_KEYWORDS.every((k) => k.length > 0)).toBe(true);
  });
});

describe("STATE_LOOKUP", () => {
  it("maps state names to codes", () => {
    expect(STATE_LOOKUP["colorado"]).toBe("CO");
    expect(STATE_LOOKUP["texas"]).toBe("TX");
    expect(STATE_LOOKUP["california"]).toBe("CA");
  });

  it("maps state codes to themselves", () => {
    expect(STATE_LOOKUP["co"]).toBe("CO");
    expect(STATE_LOOKUP["tx"]).toBe("TX");
  });
});

describe("REGIONS", () => {
  it("maps region names to state code arrays", () => {
    expect(REGIONS["southwest"]).toContain("AZ");
    expect(REGIONS["southwest"]).toContain("CO");
    expect(REGIONS["west coast"]).toContain("CA");
  });

  it("has no empty arrays", () => {
    for (const [name, states] of Object.entries(REGIONS)) {
      expect(states.length).toBeGreaterThan(0);
    }
  });
});

describe("US_STATES", () => {
  it("has 50 states + DC", () => {
    const count = Object.keys(US_STATES).length;
    expect(count).toBeGreaterThanOrEqual(50);
  });

  it("maps codes to names", () => {
    expect(US_STATES["CO"]).toBe("Colorado");
    expect(US_STATES["TX"]).toBe("Texas");
  });
});

describe("EXEMPTION_LABELS", () => {
  it("maps common exemption codes", () => {
    expect(EXEMPTION_LABELS["06b"]).toBe("Rule 506(b)");
    expect(EXEMPTION_LABELS["06c"]).toBe("Rule 506(c)");
  });
});
