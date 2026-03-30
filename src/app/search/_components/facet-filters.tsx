"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { AdvisorLead } from "@/lib/sec-api/types";
import { EXEMPTION_LABELS } from "@/lib/sec-api/constants";
import { Filter, X } from "lucide-react";

interface FacetFiltersProps {
  advisors: AdvisorLead[];
  onFilter: (filtered: AdvisorLead[]) => void;
}

type Filters = {
  firmType: string | null;
  dstConfidence: string | null;
  sourceRole: string | null;
  industryGroup: string | null;
  exemption: string | null;
  firmName: string | null;
  minFilings: number;
};

const initial: Filters = {
  firmType: null,
  dstConfidence: null,
  sourceRole: "sales-comp", // Default to selling reps only (not sponsor principals)
  industryGroup: null,
  exemption: null,
  firmName: null,
  minFilings: 0,
};

export function FacetFilters({ advisors, onFilter }: FacetFiltersProps) {
  const [filters, setFilters] = useState<Filters>(initial);
  const [didAutoFilter, setDidAutoFilter] = useState(false);

  // Auto-apply sales-comp filter on first render with data
  if (!didAutoFilter && advisors.length > 0) {
    setDidAutoFilter(true);
    const salesComp = advisors.filter((a) => a.sourceRole === "sales-comp");
    if (salesComp.length > 0 && salesComp.length < advisors.length) {
      // Use queueMicrotask to avoid setState during render
      queueMicrotask(() => onFilter(salesComp));
    }
  }

  // Compute facets from unfiltered data
  const facets = useMemo(() => {
    const firmTypes = new Map<string, number>();
    const confidences = new Map<string, number>();
    const roles = new Map<string, number>();
    const industries = new Map<string, number>();
    const exemptions = new Map<string, number>();
    const firms = new Map<string, number>();

    for (const a of advisors) {
      firmTypes.set(a.firmType, (firmTypes.get(a.firmType) ?? 0) + 1);
      confidences.set(a.dstConfidence, (confidences.get(a.dstConfidence) ?? 0) + 1);
      roles.set(a.sourceRole, (roles.get(a.sourceRole) ?? 0) + 1);
      if (a.industryGroup) {
        industries.set(a.industryGroup, (industries.get(a.industryGroup) ?? 0) + 1);
      }
      for (const ex of a.exemptions ?? []) {
        exemptions.set(ex, (exemptions.get(ex) ?? 0) + 1);
      }
      if (a.firmName) {
        firms.set(a.firmName, (firms.get(a.firmName) ?? 0) + 1);
      }
    }

    return {
      firmTypes: [...firmTypes.entries()].sort((a, b) => b[1] - a[1]),
      confidences: [...confidences.entries()].sort((a, b) => b[1] - a[1]),
      roles: [...roles.entries()].sort((a, b) => b[1] - a[1]),
      industries: [...industries.entries()].sort((a, b) => b[1] - a[1]),
      exemptions: [...exemptions.entries()].sort((a, b) => b[1] - a[1]),
      firms: [...firms.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15),
    };
  }, [advisors]);

  // Apply filters
  const applyFilters = (newFilters: Filters) => {
    setFilters(newFilters);
    const filtered = advisors.filter((a) => {
      if (newFilters.firmType && a.firmType !== newFilters.firmType) return false;
      if (newFilters.dstConfidence && a.dstConfidence !== newFilters.dstConfidence) return false;
      if (newFilters.sourceRole && a.sourceRole !== newFilters.sourceRole) return false;
      if (newFilters.industryGroup && a.industryGroup !== newFilters.industryGroup) return false;
      if (newFilters.exemption && !(a.exemptions ?? []).includes(newFilters.exemption)) return false;
      if (newFilters.firmName && a.firmName !== newFilters.firmName) return false;
      if (newFilters.minFilings > 0 && a.filingCount < newFilters.minFilings) return false;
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
