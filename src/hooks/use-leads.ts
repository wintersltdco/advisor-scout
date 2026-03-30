"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { AdvisorLead } from "@/lib/sec-api/types";
import {
  getAllLeads as getAllLeadsLocal,
  saveLead as saveLeadLocal,
  updateLead as updateLeadLocal,
  deleteLead as deleteLeadLocal,
  type SavedLead,
} from "@/lib/leads/storage";

const LEADS_KEY = ["saved-leads"];

// ── API-first helpers (fall back to localStorage on 503) ──

async function fetchLeads(): Promise<SavedLead[]> {
  try {
    const res = await fetch("/api/leads");
    if (res.ok) return res.json();
  } catch {
    /* network error — fall through */
  }
  return getAllLeadsLocal();
}

async function apiSaveLead(advisor: AdvisorLead): Promise<SavedLead> {
  try {
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(advisor),
    });
    if (res.ok) return res.json();
  } catch {
    /* fall through */
  }
  return saveLeadLocal(advisor);
}

async function apiUpdateLead(
  id: string,
  updates: Partial<Pick<SavedLead, "status" | "notes">>
): Promise<SavedLead | null> {
  try {
    const res = await fetch(`/api/leads/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    if (res.ok) return res.json();
  } catch {
    /* fall through */
  }
  return updateLeadLocal(id, updates);
}

async function apiDeleteLead(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/leads/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) return true;
  } catch {
    /* fall through */
  }
  return deleteLeadLocal(id);
}

// ── Hook ──

export function useLeads() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: LEADS_KEY,
    queryFn: fetchLeads,
    staleTime: 30_000, // refetch after 30s to pick up cross-tab changes via DB
  });

  const onError = (err: Error) => console.error("[leads]", err.message);
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: LEADS_KEY });

  const saveMutation = useMutation({
    mutationFn: (advisor: AdvisorLead) => apiSaveLead(advisor),
    onSuccess,
    onError,
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      updates,
    }: {
      id: string;
      updates: Partial<Pick<SavedLead, "status" | "notes">>;
    }) => apiUpdateLead(id, updates),
    onSuccess,
    onError,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDeleteLead(id),
    onSuccess,
    onError,
  });

  const savedIds = new Set((query.data ?? []).map((l) => l.id));

  return {
    leads: query.data ?? [],
    isLoading: query.isLoading,
    savedIds,
    save: saveMutation.mutate,
    isSaving: saveMutation.isPending,
    update: updateMutation.mutate,
    isUpdating: updateMutation.isPending,
    remove: deleteMutation.mutate,
    isDeleting: deleteMutation.isPending,
  };
}
