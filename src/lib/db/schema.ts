import {
  pgTable,
  uuid,
  text,
  integer,
  real,
  timestamp,
} from "drizzle-orm/pg-core";

export const savedLeads = pgTable("saved_leads", {
  id: uuid("id").defaultRandom().primaryKey(),
  leadId: text("lead_id").notNull().unique(), // e.g. "crd:12345"
  leadName: text("lead_name").notNull(),
  leadCRD: text("lead_crd").notNull().default(""),
  firmName: text("firm_name").notNull().default(""),
  firmCRD: text("firm_crd").notNull().default(""),
  firmType: text("firm_type").notNull().default("unknown"),
  fundName: text("fund_name").notNull().default(""),
  fundState: text("fund_state").notNull().default(""),
  fundCity: text("fund_city").notNull().default(""),
  fundAccessionNo: text("fund_accession_no").notNull().default(""),
  filingCount: integer("filing_count").notNull().default(1),
  totalOfferingAmount: real("total_offering_amount").notNull().default(0),
  offeringAmount: real("offering_amount").notNull().default(0),
  dstConfidence: text("dst_confidence").notNull().default("low"),
  matchedKeywords: text("matched_keywords").array().notNull().default([]),
  statesOfSolicitation: text("states_of_solicitation").array().notNull().default([]),
  exemptions: text("exemptions").array().notNull().default([]),
  industryGroup: text("industry_group").notNull().default(""),
  sourceRole: text("source_role").notNull().default("sales-comp"),
  leadType: text("lead_type").notNull().default("individual"),
  personState: text("person_state").notNull().default(""),
  personCity: text("person_city").notNull().default(""),
  personZip: text("person_zip").notNull().default(""),
  matchedStrategies: integer("matched_strategies").notNull().default(1),
  filingUrl: text("filing_url").notNull().default(""),
  filedAt: text("filed_at").notNull().default(""),
  formType: text("form_type").notNull().default("D"),
  status: text("status").notNull().default("new"),
  notes: text("notes").notNull().default(""),
  savedAt: timestamp("saved_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type SavedLeadRow = typeof savedLeads.$inferSelect;
export type NewSavedLead = typeof savedLeads.$inferInsert;
