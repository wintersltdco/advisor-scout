import { describe, it, expect } from "vitest";
import { extractAdvisors, mergeStrategyResults } from "./transform";
import type { FormDOffering, AdvisorLead } from "./types";

function makeOffering(overrides: Partial<FormDOffering> = {}): FormDOffering {
  return {
    accessionNo: "0001234567-26-000001",
    filedAt: "2026-01-15T10:00:00-05:00",
    primaryIssuer: {
      entityName: "Test DST Fund LLC",
      issuerAddress: { stateOrCountry: "CO", city: "Denver" },
      entityType: "Limited Liability Company",
    },
    offeringData: {
      industryGroup: { industryGroupType: "Real Estate" },
      federalExemptionsExclusions: { item: ["06b"] },
      offeringSalesAmounts: { totalOfferingAmount: 5000000 },
      salesCompensationList: {
        recipient: [
          {
            recipientName: "Jane Advisor",
            recipientCRDNumber: "12345",
            associatedBDName: "Big Broker-Dealer Securities",
            associatedBDCRDNumber: "67890",
            statesOfSolicitationList: [
              { value: "CO" },
              { value: "TX" },
            ],
          },
        ],
      },
    },
    relatedPersonsList: {
      relatedPersonInfo: [
        {
          relatedPersonName: {
            firstName: "John",
            middleName: "Q",
            lastName: "Director",
          },
          relatedPersonAddress: { stateOrCountry: "NY" },
        },
      ],
    },
    ...overrides,
  };
}

describe("extractAdvisors", () => {
  it("extracts sales comp recipients with correct fields", () => {
    const results = extractAdvisors([makeOffering()]);
    const salesComp = results.find((r) => r.sourceRole === "sales-comp");

    expect(salesComp).toBeDefined();
    expect(salesComp!.leadName).toBe("Jane Advisor");
    expect(salesComp!.leadCRD).toBe("12345");
    expect(salesComp!.firmName).toBe("Big Broker-Dealer Securities");
    expect(salesComp!.firmCRD).toBe("67890");
    expect(salesComp!.firmType).toBe("BD");
    expect(salesComp!.statesOfSolicitation).toEqual(["CO", "TX"]);
    expect(salesComp!.fundName).toBe("Test DST Fund LLC");
    expect(salesComp!.filingCount).toBe(1);
    expect(salesComp!.totalOfferingAmount).toBe(5000000);
    expect(salesComp!.dstConfidence).toBe("high"); // "DST" in entity name
  });

  it("extracts related persons with name object handling", () => {
    const results = extractAdvisors([makeOffering()]);
    const related = results.find((r) => r.sourceRole === "related-person");

    expect(related).toBeDefined();
    expect(related!.leadName).toBe("John Q Director");
    expect(related!.personState).toBe("NY");
    expect(related!.firmType).toBe("unknown");
  });

  it("handles relatedPersonName as string", () => {
    const offering = makeOffering({
      relatedPersonsList: {
        relatedPersonInfo: [
          {
            relatedPersonName: "Bob Smith" as any,
            relatedPersonAddress: { stateOrCountry: "CA" },
          },
        ],
      },
    });
    const results = extractAdvisors([offering]);
    const related = results.find((r) => r.leadName === "Bob Smith");
    expect(related).toBeDefined();
  });

  it("skips recipients with empty names", () => {
    const offering = makeOffering({
      offeringData: {
        salesCompensationList: {
          recipient: [
            { recipientName: "", recipientCRDNumber: "111" },
            { recipientName: "   ", recipientCRDNumber: "222" },
            { recipientName: "Valid Person", recipientCRDNumber: "333" },
          ],
        },
      },
    });
    const results = extractAdvisors([offering]);
    const salesComp = results.filter((r) => r.sourceRole === "sales-comp");
    expect(salesComp).toHaveLength(1);
    expect(salesComp[0].leadName).toBe("Valid Person");
  });

  it("deduplicates by CRD number", () => {
    const offering1 = makeOffering();
    const offering2 = makeOffering({
      accessionNo: "0001234567-26-000002",
      filedAt: "2026-02-15T10:00:00-05:00",
    });
    const results = extractAdvisors([offering1, offering2]);
    const janes = results.filter((r) => r.leadName === "Jane Advisor");
    expect(janes).toHaveLength(1);
    expect(janes[0].filingCount).toBe(2);
    expect(janes[0].totalOfferingAmount).toBe(10000000);
  });

  it("assigns high DST confidence for DST/1031 keywords", () => {
    const offering = makeOffering({
      primaryIssuer: {
        entityName: "ABC 1031 DST Exchange Fund",
        issuerAddress: { stateOrCountry: "TX" },
      },
    });
    const results = extractAdvisors([offering]);
    expect(results[0].dstConfidence).toBe("high");
  });

  it("assigns low DST confidence when no keywords match", () => {
    const offering = makeOffering({
      primaryIssuer: {
        entityName: "Generic Tech Startup LLC",
        issuerAddress: { stateOrCountry: "CA" },
      },
    });
    const results = extractAdvisors([offering]);
    expect(results[0].dstConfidence).toBe("low");
  });

  it("handles empty offerings array", () => {
    expect(extractAdvisors([])).toEqual([]);
  });

  it("handles offering with no sales comp and no related persons", () => {
    const offering = makeOffering({
      offeringData: { salesCompensationList: { recipient: [] } },
      relatedPersonsList: { relatedPersonInfo: [] },
    });
    expect(extractAdvisors([offering])).toEqual([]);
  });

  it("handles missing optional fields gracefully", () => {
    const offering: FormDOffering = {
      accessionNo: "0001234567-26-000003",
      filedAt: "2026-03-01T10:00:00-05:00",
      offeringData: {
        salesCompensationList: {
          recipient: [
            {
              recipientName: "Minimal Person",
              // No CRD, no BD, no states
            },
          ],
        },
      },
    };
    const results = extractAdvisors([offering]);
    expect(results).toHaveLength(1);
    expect(results[0].leadName).toBe("Minimal Person");
    expect(results[0].leadCRD).toBe("");
    expect(results[0].firmName).toBe("");
    expect(results[0].statesOfSolicitation).toEqual([]);
  });

  it("includes strategy label in results", () => {
    const results = extractAdvisors([makeOffering()], "DST/1031");
    expect(results[0].matchedStrategies).toBe(1);
  });

  it("sorts by filing count then offering amount", () => {
    const offerings = [
      makeOffering({
        accessionNo: "a1",
        relatedPersonsList: { relatedPersonInfo: [] },
        offeringData: {
          salesCompensationList: {
            recipient: [
              { recipientName: "Low Count", recipientCRDNumber: "100" },
            ],
          },
          offeringSalesAmounts: { totalOfferingAmount: 999999999 },
        },
      }),
      makeOffering({
        accessionNo: "a2",
        relatedPersonsList: { relatedPersonInfo: [] },
        offeringData: {
          salesCompensationList: {
            recipient: [
              { recipientName: "Low Count", recipientCRDNumber: "100" },
            ],
          },
          offeringSalesAmounts: { totalOfferingAmount: 1000000 },
        },
      }),
    ];
    // Add 4 filings for "High Count" so it has more filings
    for (let i = 3; i < 7; i++) {
      offerings.push(
        makeOffering({
          accessionNo: `a${i}`,
          relatedPersonsList: { relatedPersonInfo: [] },
          offeringData: {
            salesCompensationList: {
              recipient: [
                { recipientName: "High Count", recipientCRDNumber: "200" },
              ],
            },
            offeringSalesAmounts: { totalOfferingAmount: 100 },
          },
        })
      );
    }
    const results = extractAdvisors(offerings);
    const salesComp = results.filter((r) => r.sourceRole === "sales-comp");
    // "High Count" has 4 filings, "Low Count" has 2
    expect(salesComp[0].leadName).toBe("High Count");
    expect(salesComp[0].filingCount).toBe(4);
  });
});

describe("mergeStrategyResults", () => {
  function makeLead(overrides: Partial<AdvisorLead> = {}): AdvisorLead {
    return {
      id: "crd:12345",
      leadName: "Jane Advisor",
      leadCRD: "12345",
      firmName: "Test BD",
      firmCRD: "67890",
      firmType: "BD",
      statesOfSolicitation: ["CO"],
      fundName: "Test Fund",
      offeringAmount: 1000000,
      totalOfferingAmount: 1000000,
      filingCount: 1,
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
      matchedStrategies: 1,
      ...overrides,
    };
  }

  it("merges leads from multiple strategies", () => {
    const strategy1 = [makeLead()];
    const strategy2 = [makeLead({ filingCount: 3 })];
    const merged = mergeStrategyResults([strategy1, strategy2]);

    expect(merged).toHaveLength(1);
    expect(merged[0].matchedStrategies).toBe(2);
    expect(merged[0].filingCount).toBe(4); // sum of 1 and 3
  });

  it("keeps unique leads from different strategies", () => {
    const strategy1 = [makeLead()];
    const strategy2 = [makeLead({ id: "crd:99999", leadName: "Other Person" })];
    const merged = mergeStrategyResults([strategy1, strategy2]);

    expect(merged).toHaveLength(2);
  });

  it("merges statesOfSolicitation across strategies", () => {
    const strategy1 = [makeLead({ statesOfSolicitation: ["CO", "TX"] })];
    const strategy2 = [makeLead({ statesOfSolicitation: ["TX", "CA"] })];
    const merged = mergeStrategyResults([strategy1, strategy2]);

    expect(merged[0].statesOfSolicitation).toEqual(
      expect.arrayContaining(["CO", "TX", "CA"])
    );
    expect(merged[0].statesOfSolicitation).toHaveLength(3);
  });

  it("sorts by matchedStrategies first", () => {
    const lead1 = makeLead({ id: "a", matchedStrategies: 1, filingCount: 100 });
    const lead2 = makeLead({ id: "b", matchedStrategies: 1, filingCount: 1 });
    // lead2 appears in BOTH strategies, lead1 only in strategy 1
    const merged = mergeStrategyResults([[lead1, lead2], [lead2]]);

    // lead2 gets matchedStrategies=2, lead1 stays at 1
    expect(merged[0].id).toBe("b"); // 2 strategies beats 100 filings
    expect(merged[0].matchedStrategies).toBe(2);
  });

  it("handles empty strategy results", () => {
    expect(mergeStrategyResults([])).toEqual([]);
    expect(mergeStrategyResults([[], []])).toEqual([]);
  });

  it("handles single strategy", () => {
    const leads = [makeLead()];
    const merged = mergeStrategyResults([leads]);
    expect(merged).toHaveLength(1);
    expect(merged[0].matchedStrategies).toBe(1);
  });
});
