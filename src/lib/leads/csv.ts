import type { SavedLead } from "./storage";

export function exportLeadsCSV(leads: SavedLead[]): string {
  const headers = [
    "Name",
    "CRD",
    "Firm",
    "Firm CRD",
    "Firm Type",
    "Fund",
    "DST Confidence",
    "Source",
    "Status",
    "Filings",
    "Total Offering",
    "Rep City",
    "Rep State",
    "Rep Zip",
    "States of Solicitation",
    "Exemptions",
    "Industry",
    "Filing URL",
    "Filed",
    "Saved",
    "Notes",
  ];

  const rows = leads.map((l) => [
    l.leadName,
    l.leadCRD,
    l.firmName,
    l.firmCRD,
    l.firmType,
    l.fundName,
    l.dstConfidence,
    l.sourceRole,
    l.status,
    l.filingCount,
    l.totalOfferingAmount,
    l.personCity,
    l.personState,
    l.personZip,
    (l.statesOfSolicitation ?? []).join("; "),
    (l.exemptions ?? []).join("; "),
    l.industryGroup,
    l.filingUrl,
    l.filedAt,
    l.savedAt,
    l.notes,
  ]);

  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  return [headers.join(","), ...rows.map((r) => r.map(escape).join(","))].join(
    "\n"
  );
}
