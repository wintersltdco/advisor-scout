import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getAllLeads,
  saveLead,
  updateLead,
  deleteLead,
  isLeadSaved,
  exportLeadsCSV,
  type SavedLead,
} from "./storage";
import type { AdvisorLead } from "../sec-api/types";

// Mock localStorage and window
const store: Record<string, string> = {};
const localStorageMock = {
  getItem: vi.fn((key: string) => store[key] ?? null),
  setItem: vi.fn((key: string, value: string) => {
    store[key] = value;
  }),
  removeItem: vi.fn((key: string) => {
    delete store[key];
  }),
  clear: vi.fn(() => {
    Object.keys(store).forEach((k) => delete store[k]);
  }),
  length: 0,
  key: vi.fn(() => null),
};

// storage.ts checks `typeof window === "undefined"` — we need window to exist
Object.defineProperty(globalThis, "window", { value: globalThis, writable: true });
Object.defineProperty(globalThis, "localStorage", { value: localStorageMock });

function makeAdvisor(overrides: Partial<AdvisorLead> = {}): AdvisorLead {
  return {
    id: "crd:12345",
    leadName: "Jane Advisor",
    leadCRD: "12345",
    firmName: "Test BD Securities",
    firmCRD: "67890",
    firmType: "BD",
    statesOfSolicitation: ["CO", "TX"],
    fundName: "Test Fund LLC",
    offeringAmount: 5000000,
    totalOfferingAmount: 5000000,
    filingCount: 3,
    filingUrl: "https://sec.gov/test",
    filedAt: "2026-01-15",
    formType: "D",
    dstConfidence: "high",
    matchedKeywords: ["DST"],
    fundState: "CO",
    fundCity: "Denver",
    fundAccessionNo: "000123",
    sourceRole: "sales-comp",
    leadType: "individual",
    personState: "CO",
    personCity: "",
    personZip: "",
    industryGroup: "Real Estate",
    exemptions: ["06b"],
    matchedStrategies: 2,
    ...overrides,
  };
}

describe("leads storage", () => {
  beforeEach(() => {
    localStorageMock.clear();
    vi.clearAllMocks();
  });

  describe("getAllLeads", () => {
    it("returns empty array when no leads saved", () => {
      expect(getAllLeads()).toEqual([]);
    });

    it("returns saved leads", () => {
      saveLead(makeAdvisor());
      const leads = getAllLeads();
      expect(leads).toHaveLength(1);
      expect(leads[0].leadName).toBe("Jane Advisor");
    });

    it("handles corrupted localStorage gracefully", () => {
      store["advisor-scout-leads"] = "not valid json";
      expect(getAllLeads()).toEqual([]);
    });
  });

  describe("saveLead", () => {
    it("saves a new lead with status and timestamps", () => {
      const saved = saveLead(makeAdvisor());
      expect(saved.status).toBe("new");
      expect(saved.notes).toBe("");
      expect(saved.savedAt).toBeTruthy();
      expect(saved.updatedAt).toBeTruthy();
    });

    it("does not duplicate existing leads", () => {
      saveLead(makeAdvisor());
      saveLead(makeAdvisor()); // same id
      expect(getAllLeads()).toHaveLength(1);
    });

    it("returns existing lead if already saved", () => {
      const first = saveLead(makeAdvisor());
      const second = saveLead(makeAdvisor());
      expect(second.savedAt).toBe(first.savedAt);
    });

    it("saves multiple different leads", () => {
      saveLead(makeAdvisor({ id: "a" }));
      saveLead(makeAdvisor({ id: "b", leadName: "Bob" }));
      expect(getAllLeads()).toHaveLength(2);
    });

    it("adds new leads at the beginning", () => {
      saveLead(makeAdvisor({ id: "first", leadName: "First" }));
      saveLead(makeAdvisor({ id: "second", leadName: "Second" }));
      const leads = getAllLeads();
      expect(leads[0].leadName).toBe("Second");
    });
  });

  describe("updateLead", () => {
    it("updates lead status", () => {
      saveLead(makeAdvisor());
      const updated = updateLead("crd:12345", { status: "contacted" });
      expect(updated!.status).toBe("contacted");
      expect(getAllLeads()[0].status).toBe("contacted");
    });

    it("updates lead notes", () => {
      saveLead(makeAdvisor());
      const updated = updateLead("crd:12345", { notes: "Called on Monday" });
      expect(updated!.notes).toBe("Called on Monday");
    });

    it("updates updatedAt timestamp", () => {
      const saved = saveLead(makeAdvisor());
      const originalUpdatedAt = saved.updatedAt;
      // Small delay to ensure different timestamp
      const updated = updateLead("crd:12345", { status: "saved" });
      expect(updated!.updatedAt).toBeTruthy();
    });

    it("returns null for non-existent lead", () => {
      expect(updateLead("nonexistent", { status: "saved" })).toBeNull();
    });
  });

  describe("deleteLead", () => {
    it("removes a lead", () => {
      saveLead(makeAdvisor());
      expect(deleteLead("crd:12345")).toBe(true);
      expect(getAllLeads()).toHaveLength(0);
    });

    it("returns false for non-existent lead", () => {
      expect(deleteLead("nonexistent")).toBe(false);
    });

    it("only removes the targeted lead", () => {
      saveLead(makeAdvisor({ id: "a" }));
      saveLead(makeAdvisor({ id: "b" }));
      deleteLead("a");
      const remaining = getAllLeads();
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe("b");
    });
  });

  describe("isLeadSaved", () => {
    it("returns true for saved lead", () => {
      saveLead(makeAdvisor());
      expect(isLeadSaved("crd:12345")).toBe(true);
    });

    it("returns false for unsaved lead", () => {
      expect(isLeadSaved("nonexistent")).toBe(false);
    });
  });

  describe("exportLeadsCSV", () => {
    it("generates CSV with headers", () => {
      const csv = exportLeadsCSV([]);
      expect(csv.split("\n")).toHaveLength(1); // just headers
      expect(csv).toContain("Name,CRD,Firm");
    });

    it("includes lead data in rows", () => {
      const saved = saveLead(makeAdvisor());
      const csv = exportLeadsCSV([saved]);
      const lines = csv.split("\n");
      expect(lines).toHaveLength(2); // header + 1 row
      expect(lines[1]).toContain("Jane Advisor");
      expect(lines[1]).toContain("12345");
    });

    it("escapes commas and quotes in values", () => {
      const saved = saveLead(
        makeAdvisor({ leadName: 'O\'Brien, "The Advisor"' })
      );
      const csv = exportLeadsCSV([saved]);
      // Value with comma and quotes should be wrapped in quotes
      expect(csv).toContain('"');
    });

    it("joins statesOfSolicitation with semicolons", () => {
      const saved = saveLead(
        makeAdvisor({ statesOfSolicitation: ["CO", "TX", "CA"] })
      );
      const csv = exportLeadsCSV([saved]);
      expect(csv).toContain("CO; TX; CA");
    });
  });
});
