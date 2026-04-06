"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { AdvisorLead } from "@/lib/sec-api/types";
import { EXEMPTION_LABELS } from "@/lib/sec-api/constants";
import { Filter, X } from "lucide-react";

interface FacetFiltersProps {
  advisors: AdvisorLead[];
  onFilter: (filtered: AdvisorLead[]) => void;
}

type Filters = {
  leadType: string | null;
  firmType: string | null;
  dstConfidence: string | null;
  sourceRole: string | null;
  industryGroup: string | null;
  exemption: string | null;
  firmName: string | null;
  minFilings: number;
  personState: string | null;
};

const initial: Filters = {
  leadType: "individual", // Default to individual reps only (hide firm entries)
  firmType: null,
  dstConfidence: null,
  sourceRole: "sales-comp", // Default to selling reps only (not sponsor principals)
  industryGroup: null,
  exemption: null,
  firmName: null,
  minFilings: 0,
  personState: null,
};

export function FacetFilters({ advisors, onFilter }: FacetFiltersProps) {
  const [filters, setFilters] = useState<Filters>(initial);
  const didAutoFilter = useRef(false);

  // Auto-apply the most useful default filter when data first arrives.
  // Priority: individual sales-comp reps (>=5) > all individuals > everything.
  useEffect(() => {
    if (didAutoFilter.current || advisors.length === 0) return;
    didAutoFilter.current = true;

    const indivSalesComp = advisors.filter(
      (a) => a.leadType === "individual" && a.sourceRole === "sales-comp"
    );

    // Always default to individual sales-comp reps — these are the actual
    // prospectable advisors. Related persons (fund principals, directors)
    // are noise for the user's use case.
    if (indivSalesComp.length > 0) {
      const f: Filters = { ...initial, leadType: "individual", sourceRole: "sales-comp" };
      setFilters(f);
      onFilter(indivSalesComp);
    } else {
      // No sales-comp individuals at all — show all individuals as fallback
      const allIndividuals = advisors.filter((a) => a.leadType === "individual");
      if (allIndividuals.length > 0 && allIndividuals.length < advisors.length) {
        const f: Filters = { ...initial, leadType: "individual", sourceRole: null };
        setFilters(f);
        onFilter(allIndividuals);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advisors]);

  // Compute facets from unfiltered data
  const facets = useMemo(() => {
    const leadTypes = new Map<string, number>();
    const firmTypes = new Map<string, number>();
    const confidences = new Map<string, number>();
    const roles = new Map<string, number>();
    const industries = new Map<string, number>();
    const exemptions = new Map<string, number>();
    const firms = new Map<string, number>();
    const personStates = new Map<string, number>();

    for (const a of advisors) {
      if (a.leadType) leadTypes.set(a.leadType, (leadTypes.get(a.leadType) ?? 0) + 1);
      firmTypes.set(a.firmType, (firmTypes.get(a.firmType) ?? 0) + 1);
      confidences.set(a.dstConfidence, (confidences.get(a.dstConfidence) ?? 0) + 1);
      roles.set(a.sourceRole, (roles.get(a.sourceRole) ?? 0) + 1);
      if (a.industryGroup) {
        industries.set(a.industryGroup, (industries.get(a.industryGroup) ?? 0) + 1);
      }
      for (const ex of a.exemptions ?? []) {
        exemptions.set(ex, (exemptions.get(ex) ?? 0) + 1);
      }
      if (a.firmName && a.firmName !== "None") {
        firms.set(a.firmName, (firms.get(a.firmName) ?? 0) + 1);
      }
      if (a.personState) {
        personStates.set(a.personState, (personStates.get(a.personState) ?? 0) + 1);
      }
    }

    return {
      leadTypes: [...leadTypes.entries()].sort((a, b) => b[1] - a[1]),
      firmTypes: [...firmTypes.entries()].sort((a, b) => b[1] - a[1]),
      confidences: [...confidences.entries()].sort((a, b) => b[1] - a[1]),
      roles: [...roles.entries()].sort((a, b) => b[1] - a[1]),
      industries: [...industries.entries()].sort((a, b) => b[1] - a[1]),
      exemptions: [...exemptions.entries()].sort((a, b) => b[1] - a[1]),
      firms: [...firms.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15),
      personStates: [...personStates.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [advisors]);

  // Apply filters
  const applyFilters = (newFilters: Filters) => {
    setFilters(newFilters);
    const filtered = advisors.filter((a) => {
      if (newFilters.leadType && a.leadType !== newFilters.leadType) return false;
      if (newFilters.firmType && a.firmType !== newFilters.firmType) return false;
      if (newFilters.dstConfidence && a.dstConfidence !== newFilters.dstConfidence) return false;
      if (newFilters.sourceRole && a.sourceRole !== newFilters.sourceRole) return false;
      if (newFilters.industryGroup && a.industryGroup !== newFilters.industryGroup) return false;
      if (newFilters.exemption && !(a.exemptions ?? []).includes(newFilters.exemption)) return false;
      if (newFilters.firmName && a.firmName !== newFilters.firmName) return false;
      if (newFilters.minFilings > 0 && a.filingCount < newFilters.minFilings) return false;
      if (newFilters.personState && a.personState !== newFilters.personState) return false;
      return true;
    });
    onFilter(filtered);
  };

  const toggle = (key: keyof Filters, value: string) => {
    applyFilters({
      ...filters,
      [key]: filters[key] === value ? null : value,
    });
  };

  const clearAll = () => {
    setFilters(initial);
    onFilter(advisors);
  };

  const activeCount = Object.values(filters).filter((v) => v !== null && v !== 0).length;

  const roleLabels: Record<string, string> = {
    "sales-comp": "Sales Comp",
    "related-person": "Related Person",
  };

  const firmTypeLabels: Record<string, string> = {
    BD: "Broker-Dealer",
    RIA: "RIA",
    unknown: "Unknown",
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Filter className="h-3.5 w-3.5" />
          Filters
          {activeCount > 0 && (
            <Badge variant="secondary" className="text-[10px] h-4 px-1">
              {activeCount}
            </Badge>
          )}
        </div>
        {activeCount > 0 && (
          <button
            onClick={clearAll}
            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5"
          >
            <X className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      {/* Lead Type (Individual vs Firm) */}
      {facets.leadTypes.length > 1 && (
        <FilterRow label="Lead Type">
          {facets.leadTypes.map(([val, count]) => (
            <FilterChip
              key={val}
              label={`${val === "individual" ? "Individual Reps" : "Firms"} (${count})`}
              active={filters.leadType === val}
              onClick={() => toggle("leadType", val)}
            />
          ))}
        </FilterRow>
      )}

      {/* Firm Type */}
      {facets.firmTypes.length > 1 && (
        <FilterRow label="Firm Type">
          {facets.firmTypes.map(([val, count]) => (
            <FilterChip
              key={val}
              label={`${firmTypeLabels[val] ?? val} (${count})`}
              active={filters.firmType === val}
              onClick={() => toggle("firmType", val)}
            />
          ))}
        </FilterRow>
      )}

      {/* Source Role */}
      {facets.roles.length > 1 && (
        <FilterRow label="Source">
          {facets.roles.map(([val, count]) => (
            <FilterChip
              key={val}
              label={`${roleLabels[val] ?? val} (${count})`}
              active={filters.sourceRole === val}
              onClick={() => toggle("sourceRole", val)}
            />
          ))}
        </FilterRow>
      )}

      {/* DST Confidence */}
      {facets.confidences.length > 1 && (
        <FilterRow label="DST Confidence">
          {facets.confidences.map(([val, count]) => (
            <FilterChip
              key={val}
              label={`${val} (${count})`}
              active={filters.dstConfidence === val}
              onClick={() => toggle("dstConfidence", val)}
            />
          ))}
        </FilterRow>
      )}

      {/* Industry Group */}
      {facets.industries.length > 1 && (
        <FilterRow label="Industry">
          {facets.industries.slice(0, 6).map(([val, count]) => (
            <FilterChip
              key={val}
              label={`${val} (${count})`}
              active={filters.industryGroup === val}
              onClick={() => toggle("industryGroup", val)}
            />
          ))}
        </FilterRow>
      )}

      {/* Exemptions */}
      {facets.exemptions.length > 0 && (
        <FilterRow label="Exemption">
          {facets.exemptions.slice(0, 5).map(([val, count]) => (
            <FilterChip
              key={val}
              label={`${EXEMPTION_LABELS[val] ?? val} (${count})`}
              active={filters.exemption === val}
              onClick={() => toggle("exemption", val)}
            />
          ))}
        </FilterRow>
      )}

      {/* Top Firms */}
      {facets.firms.length > 1 && (
        <FilterRow label="Firm">
          {facets.firms.map(([val, count]) => (
            <FilterChip
              key={val}
              label={`${val.length > 25 ? val.slice(0, 25) + "..." : val} (${count})`}
              active={filters.firmName === val}
              onClick={() => toggle("firmName", val)}
            />
          ))}
        </FilterRow>
      )}

      {/* Location (Home State) */}
      {facets.personStates.length > 1 && (
        <FilterRow label="Location">
          {facets.personStates.slice(0, 10).map(([val, count]) => (
            <FilterChip
              key={val}
              label={`${val} (${count})`}
              active={filters.personState === val}
              onClick={() => toggle("personState", val)}
            />
          ))}
        </FilterRow>
      )}

      {/* Filing count threshold */}
      <FilterRow label="Min Filings">
        {[1, 2, 3, 5, 10].map((n) => (
          <FilterChip
            key={n}
            label={`${n}+`}
            active={filters.minFilings === n}
            onClick={() => {
              applyFilters({
                ...filters,
                minFilings: filters.minFilings === n ? 0 : n,
              });
            }}
          />
        ))}
      </FilterRow>
    </div>
  );
}

function FilterRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-[10px] font-medium text-muted-foreground mb-1">
        {label}
      </div>
      <div className="flex gap-1 flex-wrap">{children}</div>
    </div>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
        active
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-background text-muted-foreground border-border hover:border-foreground/20"
      }`}
    >
      {label}
    </button>
  );
}
