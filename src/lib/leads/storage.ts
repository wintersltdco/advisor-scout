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
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
  } catch {
    // Quota exceeded or private browsing — silently degrade
    console.warn("localStorage write failed (quota exceeded?)");
  }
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

// Re-export CSV helper for client-side usage
export { exportLeadsCSV } from "./csv";
