"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { AdvisorLead, LeadStatus } from "@/lib/sec-api/types";
import {
  getAllLeads,
  saveLead,
  updateLead,
  deleteLead,
  type SavedLead,
} from "@/lib/leads/storage";

const LEADS_KEY = ["saved-leads"];

export function useLeads() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: LEADS_KEY,
    queryFn: getAllLeads,
    staleTime: Infinity, // localStorage doesn't change externally
  });

  const saveMutation = useMutation({
    mutationFn: (advisor: AdvisorLead) => Promise.resolve(saveLead(advisor)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LEADS_KEY }),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      updates,
    }: {
      id: string;
      updates: Partial<Pick<SavedLead, "status" | "notes">>;
    }) => Promise.resolve(updateLead(id, updates)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LEADS_KEY }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => Promise.resolve(deleteLead(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LEADS_KEY }),
  });

  const savedIds = new Set((query.data ?? []).map((l) => l.id));

  return {
    leads: query.data ?? [],
    isLoading: query.isLoading,
    savedIds,
    save: saveMutation.mutate,
    update: updateMutation.mutate,
    remove: deleteMutation.mutate,
  };
}
