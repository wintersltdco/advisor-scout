"use client";

import type { AdvisorLead, LeadStatus } from "../sec-api/types";

export interface SavedLead extends AdvisorLead {
  status: LeadStatus;
  notes: string;
  savedAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "advisor-scout-leads";

function readLeads(): SavedLead[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLeads(leads: SavedLead[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
}

export function getAllLeads(): SavedLead[] {
  return readLeads();
}

export function saveLead(advisor: AdvisorLead): SavedLead {
  const leads = readLeads();
  const existing = leads.find((l) => l.id === advisor.id);
  if (existing) return existing;

  const now = new Date().toISOString();
  const saved: SavedLead = {
    ...advisor,
    status: "new",
    notes: "",
    savedAt: now,
    updatedAt: now,
  };
  leads.unshift(saved);
  writeLeads(leads);
  return saved;
}

export function updateLead(
  id: string,
  updates: Partial<Pick<SavedLead, "status" | "notes">>
): SavedLead | null {
  const leads = readLeads();
  const idx = leads.findIndex((l) => l.id === id);
  if (idx === -1) return null;

  leads[idx] = {
    ...leads[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  writeLeads(leads);
  return leads[idx];
}

export function deleteLead(id: string): boolean {
  const leads = readLeads();
  const filtered = leads.filter((l) => l.id !== id);
  if (filtered.length === leads.length) return false;
  writeLeads(filtered);
  return true;
}

export function isLeadSaved(id: string): boolean {
  return readLeads().some((l) => l.id === id);
}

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
    "States",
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
    l.statesOfSolicitation.join("; "),
    l.exemptions.join("; "),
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
