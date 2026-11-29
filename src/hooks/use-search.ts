"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SearchParams, SearchResult } from "@/lib/sec-api/types";

async function executeSearch(
  params: SearchParams
): Promise<SearchResult> {
  const res = await fetch("/api/form-d/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  if (res.status === 401 && typeof window !== "undefined") {
    window.location.assign("/login");
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Search failed (${res.status})`);
  }

  return res.json();
}

export function useSearch() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: executeSearch,
    onSuccess: (data, variables) => {
      // Cache the result in TanStack Query for client-side reuse
      queryClient.setQueryData(
        ["search", JSON.stringify(variables)],
        data
      );
    },
  });

  return {
    search: mutation.mutate,
    searchAsync: mutation.mutateAsync,
    results: mutation.data ?? null,
    isLoading: mutation.isPending,
    error: mutation.error?.message ?? null,
    reset: mutation.reset,
  };
}
