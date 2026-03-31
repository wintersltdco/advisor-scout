"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { US_STATES } from "@/lib/sec-api/constants";
import type { SearchParams } from "@/lib/sec-api/types";
import { Search, Target, Shield, MapPin } from "lucide-react";

interface SearchFormProps {
  onSearch: (params: SearchParams) => void;
  isLoading: boolean;
}

type Tab = "dst" | "regD" | "geo";

const DATE_OPTIONS = [
  "Past Month",
  "Past 3 Months",
  "Past 6 Months",
  "Year to Date",
  "Past Year",
  "All Time",
];

const REG_D_PRODUCTS = [
  "All Private Placements",
  "Real Estate",
  "Private Credit",
  "Private Equity",
  "Pooled Investment Fund",
  "Energy",
  "Technology",
  "Other",
];

function getDateFrom(label: string): string | undefined {
  const now = new Date();
  switch (label) {
    case "Past Month": return new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
    case "Past 3 Months": return new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
    case "Past 6 Months": return new Date(now.getTime() - 180 * 86400000).toISOString().slice(0, 10);
    case "Past Year": {
      const d = new Date(now); d.setFullYear(d.getFullYear() - 1);
      return d.toISOString().slice(0, 10);
    }
    case "Year to Date": return `${now.getFullYear()}-01-01`;
    case "All Time": return undefined;
    default: return new Date(now.getTime() - 365 * 86400000).toISOString().slice(0, 10);
  }
}

export function SearchForm({ onSearch, isLoading }: SearchFormProps) {
  const [tab, setTab] = useState<Tab>("dst");

  // Shared
  const [stateCode, setStateCode] = useState("All States");
  const [dateRange, setDateRange] = useState("Past Year");
  const [fundType, setFundType] = useState("All Fund Types");
  const [keywords, setKeywords] = useState("");

  // Reg D specific
  const [productType, setProductType] = useState("All Private Placements");

  // Geo / Firm specific
  const [searchFor, setSearchFor] = useState("Reps / Advisors");
  const [firmName, setFirmName] = useState("");

  const handleSubmit = () => {
    const params: SearchParams = {
      dateFrom: getDateFrom(dateRange),
      repsFocus: true,
      limit: 1000,
    };

    if (stateCode !== "All States") params.state = stateCode;
    if (fundType === "506(b)") params.exemption = "06b";
    if (fundType === "506(c)") params.exemption = "06c";

    if (tab === "dst") {
      params.strategy = "dst";
      params.keywords = ["DST", "1031", "Delaware Statutory Trust"];
      if (keywords.trim()) {
        params.keywords.push(...keywords.trim().split(/[,;\s]+/).filter(Boolean));
      }
    } else if (tab === "regD") {
      params.strategy = "regD";
      switch (productType) {
        case "Real Estate":
          params.industryGroup = "Real Estate";
          break;
        case "Private Credit":
          params.keywords = ["credit", "lending", "debt", "bridge", "mezzanine"];
          break;
        case "Private Equity":
          params.keywords = ["equity", "buyout", "growth", "venture"];
          params.industryGroup = "Pooled Investment Fund";
          break;
        case "Pooled Investment Fund":
          params.industryGroup = "Pooled Investment Fund";
          break;
        case "Energy":
          params.industryGroup = "Energy";
          break;
        case "Technology":
          params.industryGroup = "Technology";
          break;
        case "Other":
          params.strategy = "custom";
          if (!keywords.trim()) return;
          break;
        // "All Private Placements" — no additional filter
      }
      if (keywords.trim()) {
        const kw = keywords.trim().split(/[,;\s]+/).filter(Boolean);
        params.keywords = [...(params.keywords ?? []), ...kw];
      }
    } else {
      // geo tab
      if (searchFor === "Firms / BDs") {
        if (!firmName.trim()) return;
        params.strategy = "firm";
        params.firmName = firmName.trim();
        params.repsFocus = false;
      } else if (firmName.trim()) {
        params.strategy = "firm";
        params.firmName = firmName.trim();
      } else {
        params.strategy = "advisors";
      }
      if (keywords.trim()) {
        params.keywords = keywords.trim().split(/[,;\s]+/).filter(Boolean);
      }
    }

    onSearch(params);
  };

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "dst", label: "DST / 1031", icon: <Target className="h-3.5 w-3.5" /> },
    { key: "regD", label: "Reg D / Privates", icon: <Shield className="h-3.5 w-3.5" /> },
    { key: "geo", label: "By State / Firm", icon: <MapPin className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="flex gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
              tab === t.key
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Form fields — vary by tab */}
      <div className="space-y-3">
        {/* Row 1: tab-specific selectors */}
        <div className="flex gap-2 flex-wrap sm:flex-nowrap">
          {tab === "regD" && (
            <Select value={productType} onValueChange={(v) => setProductType(v ?? "All Private Placements")}>
              <SelectTrigger className="w-full sm:w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REG_D_PRODUCTS.map((p) => (
                  <SelectItem key={p} value={p}>{p}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {tab === "geo" && (
            <Select value={searchFor} onValueChange={(v) => setSearchFor(v ?? "Reps / Advisors")}>
              <SelectTrigger className="w-full sm:w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Reps / Advisors">Reps / Advisors</SelectItem>
                <SelectItem value="Firms / BDs">Firms / BDs</SelectItem>
              </SelectContent>
            </Select>
          )}

          <Select value={fundType} onValueChange={(v) => setFundType(v ?? "All Fund Types")}>
            <SelectTrigger className="w-full sm:w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All Fund Types">All Fund Types</SelectItem>
              <SelectItem value="506(b)">506(b)</SelectItem>
              <SelectItem value="506(c)">506(c)</SelectItem>
            </SelectContent>
          </Select>

          <Select value={stateCode} onValueChange={(v) => setStateCode(v ?? "All States")}>
            <SelectTrigger className="w-full sm:w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All States">All States</SelectItem>
              {Object.entries(US_STATES).map(([code, name]) => (
                <SelectItem key={code} value={code}>{code} - {name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={dateRange} onValueChange={(v) => setDateRange(v ?? "Past Year")}>
            <SelectTrigger className="w-full sm:w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DATE_OPTIONS.map((d) => (
                <SelectItem key={d} value={d}>{d}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Row 2: keywords/firm + search button */}
        <div className="flex gap-2">
          <Input
            value={tab === "geo" && searchFor === "Firms / BDs" ? firmName : keywords}
            onChange={(e) =>
              tab === "geo" && searchFor === "Firms / BDs"
                ? setFirmName(e.target.value)
                : setKeywords(e.target.value)
            }
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            placeholder={
              tab === "geo" && searchFor === "Firms / BDs"
                ? "Firm name (e.g. Aurora Securities)..."
                : tab === "dst"
                  ? "Additional keywords (optional)..."
                  : tab === "regD" && productType === "Other"
                    ? "Enter search keywords..."
                    : "Keywords (optional)..."
            }
            className="flex-1"
          />

          <Button onClick={handleSubmit} disabled={isLoading} className="px-6">
            {isLoading ? (
              <span className="flex items-center gap-2">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Searching
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                Search
              </span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
