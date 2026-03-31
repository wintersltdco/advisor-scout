import { z } from "zod";

// ── sec-api.io Form D Response Schemas ──

export const IssuerAddressSchema = z.object({
  street1: z.string().optional(),
  street2: z.string().optional(),
  city: z.string().optional(),
  stateOrCountry: z.string().optional(),
  stateOrCountryDescription: z.string().optional(),
  zipCode: z.string().optional(),
});

export const RelatedPersonNameSchema = z.object({
  firstName: z.string().optional(),
  middleName: z.string().optional(),
  lastName: z.string().optional(),
});

export const RelatedPersonSchema = z.object({
  relatedPersonName: z.union([RelatedPersonNameSchema, z.string()]).optional(),
  relatedPersonAddress: IssuerAddressSchema.optional(),
  relatedPersonRelationshipList: z
    .object({
      relationship: z.array(z.string()).optional(),
      relationshipClarification: z.string().optional(),
    })
    .optional(),
});

export const SalesCompRecipientSchema = z.object({
  recipientName: z.string().optional(),
  recipientCRDNumber: z.string().optional(),
  associatedBDName: z.string().optional(),
  associatedBDCRDNumber: z.string().optional(),
  recipientAddress: IssuerAddressSchema.optional(),
  statesOfSolicitationList: z
    .array(
      z.object({
        state: z.string().optional(),
        description: z.string().optional(),
        value: z.string().optional(),
      })
    )
    .optional(),
  foreignSolicitation: z.boolean().optional(),
});

export const FormDOfferingSchema = z.object({
  id: z.string().optional(),
  accessionNo: z.string().optional(),
  filedAt: z.string().optional(),
  submissionType: z.string().optional(),
  primaryIssuer: z
    .object({
      cik: z.string().optional(),
      entityName: z.string().optional(),
      issuerAddress: IssuerAddressSchema.optional(),
      issuerPhoneNumber: z.string().optional(),
      jurisdictionOfInc: z.string().optional(),
      entityType: z.string().optional(),
      entityTypeOtherDesc: z.string().optional(),
      issuerPreviousNameList: z.array(z.string()).optional(),
      edgarPreviousNameList: z.array(z.string()).optional(),
      yearOfInc: z
        .object({
          withinFiveYears: z.boolean().optional(),
          value: z.string().optional(),
          yetToBeFormed: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
  relatedPersonsList: z
    .object({
      relatedPersonInfo: z.array(RelatedPersonSchema).optional(),
      over100PersonsFlag: z.boolean().optional(),
    })
    .optional(),
  offeringData: z
    .object({
      industryGroup: z
        .object({
          industryGroupType: z.string().optional(),
          investmentFundInfo: z
            .object({
              investmentFundType: z.string().optional(),
              is40Act: z.boolean().optional(),
            })
            .optional(),
        })
        .optional(),
      issuerSize: z
        .object({
          revenueRange: z.string().optional(),
          aggregateNetAssetValueRange: z.string().optional(),
        })
        .optional(),
      federalExemptionsExclusions: z
        .object({ item: z.array(z.string()).optional() })
        .optional(),
      typeOfFiling: z
        .object({
          newOrAmendment: z
            .object({
              isAmendment: z.boolean().optional(),
              previousAccessionNumber: z.string().optional(),
            })
            .optional(),
          dateOfFirstSale: z
            .object({
              value: z.string().optional(),
              yetToOccur: z.boolean().optional(),
            })
            .optional(),
        })
        .optional(),
      durationOfOffering: z
        .object({
          moreThanOneYear: z.boolean().optional(),
        })
        .optional(),
      typesOfSecuritiesOffered: z
        .object({
          isEquityType: z.boolean().optional(),
          isDebtType: z.boolean().optional(),
          isOptionToAcquireType: z.boolean().optional(),
          isSecurityToBeAcquiredType: z.boolean().optional(),
          isPooledInvestmentFundType: z.boolean().optional(),
          isTenantInCommonType: z.boolean().optional(),
          isMineralPropertyType: z.boolean().optional(),
          isOtherType: z.boolean().optional(),
          descriptionOfOtherType: z.string().optional(),
        })
        .optional(),
      businessCombinationTransaction: z
        .object({
          isBusinessCombinationTransaction: z.boolean().optional(),
          clarificationOfResponse: z.string().optional(),
        })
        .optional(),
      minimumInvestmentAccepted: z.number().optional(),
      salesCompensationList: z
        .object({
          recipient: z.array(SalesCompRecipientSchema).optional(),
          over100RecipientFlag: z.boolean().optional(),
        })
        .optional(),
      offeringSalesAmounts: z
        .object({
          totalOfferingAmount: z.number().optional(),
          totalAmountSold: z.number().optional(),
          totalRemaining: z.number().optional(),
          clarificationOfResponse: z.string().optional(),
        })
        .optional(),
      investors: z
        .object({
          hasNonAccreditedInvestors: z.boolean().optional(),
          numberNonAccreditedInvestors: z.number().optional(),
          totalNumberAlreadyInvested: z.number().optional(),
        })
        .optional(),
      salesCommissionsFindersFees: z
        .object({
          salesCommissions: z
            .object({
              dollarAmount: z.number().optional(),
              isEstimate: z.boolean().optional(),
            })
            .optional(),
          findersFees: z
            .object({
              dollarAmount: z.number().optional(),
              isEstimate: z.boolean().optional(),
            })
            .optional(),
          clarificationOfResponse: z.string().optional(),
        })
        .optional(),
      useOfProceeds: z
        .object({
          grossProceedsUsed: z
            .object({
              dollarAmount: z.number().optional(),
              isEstimate: z.boolean().optional(),
            })
            .optional(),
          clarificationOfResponse: z.string().optional(),
        })
        .optional(),
      signatureBlock: z
        .object({
          authorizedRepresentative: z.boolean().optional(),
          signature: z
            .array(
              z.object({
                issuerName: z.string().optional(),
                signatureName: z.string().optional(),
                nameOfSigner: z.string().optional(),
                signatureTitle: z.string().optional(),
                signatureDate: z.string().optional(),
              })
            )
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

export const FormDApiResponseSchema = z.object({
  total: z
    .object({
      value: z.number(),
      relation: z.string().optional(),
    })
    .optional(),
  offerings: z.array(FormDOfferingSchema).optional(),
});

// ── App-level types ──

export type FormDOffering = z.infer<typeof FormDOfferingSchema>;

export type DSTConfidence = "high" | "medium" | "low";
export type SourceRole = "sales-comp" | "related-person";
export type LeadType = "individual" | "firm";
export type LeadStatus = "new" | "saved" | "contacted" | "archived";

export interface AdvisorLead {
  id: string;
  leadName: string;
  leadCRD: string;
  firmName: string;
  firmCRD: string;
  firmType: "BD" | "RIA" | "unknown";
  statesOfSolicitation: string[];
  fundName: string;
  offeringAmount: number;
  totalOfferingAmount: number;
  filingCount: number;
  filingUrl: string;
  filedAt: string;
  formType: string;
  dstConfidence: DSTConfidence;
  matchedKeywords: string[];
  fundState: string;
  fundCity: string;
  fundAccessionNo: string;
  sourceRole: SourceRole;
  leadType: LeadType;
  personState: string;
  personCity: string;
  personZip: string;
  industryGroup: string;
  exemptions: string[];
  matchedStrategies: number; // how many fan-out strategies matched this lead
}

export type SearchStrategy = "dst" | "advisors" | "custom" | "firm" | "regD";

export interface SearchParams {
  keywords?: string[];
  state?: string;
  states?: string[]; // multiple states for region-based searches
  city?: string;
  firmName?: string;
  dateFrom?: string;
  dateTo?: string;
  strategy?: SearchStrategy;
  industryGroup?: string;
  exemption?: string; // e.g. "06b", "06c", "04", "3C.1", "3C.7", "4a5"
  repsFocus?: boolean;
  radiusMiles?: number;
  centerCity?: string;
  centerState?: string;
  limit?: number;
}

export const SearchParamsSchema = z.object({
  keywords: z.array(z.string()).optional(),
  state: z.string().max(2).optional(),
  states: z.array(z.string().max(2)).optional(),
  city: z.string().optional(),
  firmName: z.string().optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  strategy: z.enum(["dst", "advisors", "custom", "firm", "regD"]).optional(),
  industryGroup: z.string().optional(),
  exemption: z.string().optional(),
  repsFocus: z.boolean().optional(),
  radiusMiles: z.number().min(1).max(500).optional(),
  centerCity: z.string().optional(),
  centerState: z.string().max(2).optional(),
  limit: z.number().min(1).max(3000).optional(),
});

export interface SearchResult {
  advisors: AdvisorLead[];
  meta: {
    totalFilings: number;
    filingsScanned: number;
    queryUsed: string;
    strategies: string[];
    cached: boolean;
    creditsUsed: number;
  };
}
