"use client";

import { useState, useMemo } from "react";
import { AdvisorCard } from "./advisor-card";
import { FacetFilters } from "./facet-filters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdvisorLead, SearchResult } from "@/lib/sec-api/types";
import {
  Download,
  Users,
  FileText,
  Layers,
  ChevronDown,
} from "lucide-react";

interface SearchResultsProps {
  result: SearchResult;
  savedIds: Set<string>;
  onSave: (lead: AdvisorLead) => void;
}

export function SearchResults({
  result,
  savedIds,
  onSave,
}: SearchResultsProps) {
  const [prevResult, setPrevResult] = useState<SearchResult | null>(null);
  const [filtered, setFiltered] = useState<AdvisorLead[] | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Reset state when search results change (during render, not in effect)
  if (prevResult !== result) {
    setPrevResult(result);
    setFiltered(null);
    setShowAll(false);
  }

  const advisors = filtered ?? result.advisors;
  const displayCount = showAll ? advisors.length : Math.min(50, advisors.length);
  const displayed = advisors.slice(0, displayCount);

  // Individual reps count (what the user actually wants)
  const individualCount = useMemo(
    () => result.advisors.filter((a) => a.leadType === "individual").length,
    [result.advisors]
  );

  const handleExport = () => {
    const headers = [
      "Name",
      "CRD",
      "Firm",
      "Firm CRD",
      "Firm Type",
      "States",
      "Fund",
      "Filings",
      "Offering Amount",
      "DST Confidence",
      "Source",
      "Filed At",
    ];
    const rows = advisors.map((a) => [
      a.leadName,
      a.leadCRD || "",
      a.firmName || "",
      a.firmCRD || "",
      a.firmType,
      (a.statesOfSolicitation ?? []).join("; "),
      a.fundName || "",
      a.filingCount,
      a.totalOfferingAmount,
      a.dstConfidence,
      a.sourceRole,
      a.filedAt || "",
    ]);
    // Escape quotes inside values for proper CSV
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv =
      [headers.join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `advisor-scout-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Stats bar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Users className="h-3.5 w-3.5" />
            <strong className="text-foreground">{result.advisors.length}</strong>{" "}
            total
            {individualCount !== result.advisors.length && (
              <span>({individualCount} individual reps)</span>
            )}
          </span>
          <span className="flex items-center gap-1">
            <FileText className="h-3.5 w-3.5" />
            {result.meta.filingsScanned} filings scanned
          </span>
          <span className="flex items-center gap-1">
            <Layers className="h-3.5 w-3.5" />
            {result.meta.strategies.length} strategies
          </span>
          {result.meta.cached && (
            <Badge variant="outline" className="text-[10px]">
              cached
            </Badge>
          )}
        </div>

        <Button variant="outline" size="sm" onClick={handleExport} className="h-7 text-xs">
          <Download className="h-3.5 w-3.5 mr-1" />
          Export CSV
        </Button>
      </div>

      {/* Strategy info */}
      <div className="flex gap-1.5 flex-wrap">
        {result.meta.strategies.map((s, i) => (
          <Badge key={i} variant="secondary" className="text-[10px]">
            {s}
          </Badge>
        ))}
      </div>

      {/* Facet filters */}
      <FacetFilters
        advisors={result.advisors}
        onFilter={(f) => {
          setFiltered(f);
          setShowAll(false);
        }}
      />

      {/* Filtered count */}
      {filtered && filtered.length !== result.advisors.length && (
        <div className="text-xs text-muted-foreground">
          Showing {filtered.length} of {result.advisors.length} advisors
        </div>
      )}

      {/* No results message */}
      {advisors.length === 0 && (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          No individual reps found matching your filters. Try clearing filters or broadening your search.
        </div>
      )}

      {/* Advisor cards */}
      <div className="space-y-2">
        {displayed.map((lead) => (
          <AdvisorCard
            key={lead.id}
            lead={lead}
            onSave={onSave}
            isSaved={savedIds.has(lead.id)}
          />
        ))}
      </div>

      {/* Show more */}
      {!showAll && advisors.length > 50 && (
        <div className="text-center">
          <Button
            variant="ghost"
            onClick={() => setShowAll(true)}
            className="text-xs"
          >
            <ChevronDown className="h-3.5 w-3.5 mr-1" />
            Show all {advisors.length} results
          </Button>
        </div>
      )}
    </div>
  );
}
