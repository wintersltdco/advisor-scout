"use client";

import { useCallback } from "react";
import { SearchForm } from "./_components/search-form";
import { SearchResults } from "./_components/search-results";
import { SearchPresets } from "./_components/search-presets";
import { useSearch } from "@/hooks/use-search";
import { useLeads } from "@/hooks/use-leads";
import { Separator } from "@/components/ui/separator";
import type { AdvisorLead, SearchParams } from "@/lib/sec-api/types";
import { AlertCircle } from "lucide-react";

export default function SearchPage() {
  const { search, results, isLoading, error } = useSearch();
  const { savedIds, save } = useLeads();

  const handleSearch = useCallback(
    (params: SearchParams | { naturalQuery: string }) => {
      search(params);
    },
    [search]
  );

  const handleSave = useCallback(
    (lead: AdvisorLead) => {
      save(lead);
    },
    [save]
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Advisor Scout</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Find registered reps and advisors selling DSTs, private placements,
          and alternative investments via SEC Form D filings.
        </p>
      </div>

      {/* Search form */}
      <SearchForm onSearch={handleSearch} isLoading={isLoading} />

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {/* Results or presets */}
      {results ? (
        <>
          <Separator />
          <SearchResults
            result={results}
            savedIds={savedIds}
            onSave={handleSave}
          />
        </>
      ) : (
        !isLoading &&
        !error && (
          <>
            <Separator />
            <SearchPresets onSelect={handleSearch} isLoading={isLoading} />
          </>
        )
      )}
    </div>
  );
}
