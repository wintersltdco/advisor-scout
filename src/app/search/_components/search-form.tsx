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
import { Badge } from "@/components/ui/badge";
import { US_STATES } from "@/lib/sec-api/constants";
import type { SearchParams } from "@/lib/sec-api/types";
import { Search, Sparkles, SlidersHorizontal } from "lucide-react";

interface SearchFormProps {
  onSearch: (params: SearchParams | { naturalQuery: string }) => void;
  isLoading: boolean;
}

const PRODUCT_TYPES = [
  { value: "all", label: "All Products" },
  { value: "dst", label: "DST / 1031 Exchange" },
  { value: "real-estate", label: "Real Estate" },
  { value: "private-credit", label: "Private Credit" },
  { value: "private-equity", label: "Private Equity" },
  { value: "pooled-fund", label: "Pooled Investment Fund" },
  { value: "other", label: "Other / Custom" },
];

const FUND_TYPES = [
  { value: "all", label: "All Fund Types" },
  { value: "06b", label: "506(b)" },
  { value: "06c", label: "506(c)" },
];

export function SearchForm({ onSearch, isLoading }: SearchFormProps) {
  const [tab, setTab] = useState<"smart" | "structured">("structured");

  // Smart search state
  const [query, setQuery] = useState("");

  // Structured search state
  const [searchFor, setSearchFor] = useState("reps"); // reps | firms
  const [productType, setProductType] = useState("all");
  const [fundType, setFundType] = useState("all");
  const [state, setState] = useState("");
  const [dateRange, setDateRange] = useState("1y");
  const [keywords, setKeywords] = useState("");
  const [firmName, setFirmName] = useState("");

  const getDateFrom = () => {
    const now = new Date();
    switch (dateRange) {
      case "1m": return new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
      case "3m": return new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
      case "6m": return new Date(now.getTime() - 180 * 86400000).toISOString().slice(0, 10);
      case "1y": {
        const d = new Date(now);
        d.setFullYear(d.getFullYear() - 1);
        return d.toISOString().slice(0, 10);
      }
      case "ytd": return `${now.getFullYear()}-01-01`;
      case "all": return undefined;
      default: return new Date(now.getTime() - 180 * 86400000).toISOString().slice(0, 10);
    }
  };

  const handleSmartSubmit = () => {
    if (!query.trim()) return;
    onSearch({ naturalQuery: query.trim() });
  };

  const handleStructuredSubmit = () => {
    const params: SearchParams = {
      dateFrom: getDateFrom(),
      repsFocus: searchFor === "reps",
      limit: 1000,
    };

    // State filter
    if (state && state !== "all") params.state = state;

    // Fund type / exemption
    if (fundType !== "all") params.exemption = fundType as "06b" | "06c";

    // Product type → strategy + keywords/industryGroup
    switch (productType) {
      case "dst":
        params.strategy = "dst";
        params.keywords = ["DST", "1031", "Delaware Statutory Trust"];
        break;
      case "real-estate":
        params.strategy = "regD";
        params.industryGroup = "Real Estate";
        break;
      case "private-credit":
        params.strategy = "regD";
        params.keywords = ["credit", "lending", "debt", "bridge", "mezzanine"];
        break;
      case "private-equity":
        params.strategy = "regD";
        params.keywords = ["equity", "buyout", "growth", "venture"];
        params.industryGroup = "Pooled Investment Fund";
        break;
      case "pooled-fund":
        params.strategy = "regD";
        params.industryGroup = "Pooled Investment Fund";
        break;
      case "other":
        params.strategy = "custom";
        if (!keywords.trim() && !firmName.trim()) return; // need at least one filter
        break;
      default: // "all"
        params.strategy = "advisors";
        break;
    }

    // Firm name search overrides strategy
    if (searchFor === "firms" && firmName.trim()) {
      params.strategy = "firm";
      params.firmName = firmName.trim();
      params.repsFocus = false;
    } else if (firmName.trim()) {
      // Searching for reps at a specific firm
      params.strategy = "firm";
      params.firmName = firmName.trim();
    }

    // Additional keywords
    if (keywords.trim()) {
      const kw = keywords.trim().split(/[,;\s]+/).filter(Boolean);
      params.keywords = [...(params.keywords ?? []), ...kw];
    }

    onSearch(params);
  };

  const handleSubmit = tab === "smart" ? handleSmartSubmit : handleStructuredSubmit;

  return (
    <div className="space-y-4">
      {/* Tab selector */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab("structured")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
            tab === "structured"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Structured Search
        </button>
        <button
          onClick={() => setTab("smart")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
            tab === "smart"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Smart Search
        </button>
      </div>

      {tab === "smart" ? (
        /* ── Smart Search ── */
        <div className="flex gap-2 flex-wrap sm:flex-nowrap">
          <div className="relative flex-1">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              placeholder='Try: "reps selling 506b real estate in Colorado" or "DST advisors in Texas"'
              className="pr-10 border-primary/30"
            />
            <Badge
              variant="secondary"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] px-1.5"
            >
              AI
            </Badge>
          </div>

          <Select value={dateRange} onValueChange={(v) => setDateRange(v ?? "1y")}>
            <SelectTrigger className="w-full sm:w-[130px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1m">Past Month</SelectItem>
              <SelectItem value="3m">Past 3 Months</SelectItem>
              <SelectItem value="6m">Past 6 Months</SelectItem>
              <SelectItem value="ytd">Year to Date</SelectItem>
              <SelectItem value="1y">Past Year</SelectItem>
              <SelectItem value="all">All Time</SelectItem>
            </SelectContent>
          </Select>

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
      ) : (
        /* ── Structured Search ── */
        <div className="space-y-3">
          {/* Row 1: Search For + Product Type + Fund Type */}
          <div className="flex gap-2 flex-wrap sm:flex-nowrap">
            <Select value={searchFor} onValueChange={(v) => setSearchFor(v ?? "reps")}>
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="Search for..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="reps">Reps / Advisors</SelectItem>
                <SelectItem value="firms">Firms / BDs</SelectItem>
              </SelectContent>
            </Select>

            <Select value={productType} onValueChange={(v) => setProductType(v ?? "all")}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="Product type..." />
              </SelectTrigger>
              <SelectContent>
                {PRODUCT_TYPES.map((pt) => (
                  <SelectItem key={pt.value} value={pt.value}>
                    {pt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={fundType} onValueChange={(v) => setFundType(v ?? "all")}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder="Fund type..." />
              </SelectTrigger>
              <SelectContent>
                {FUND_TYPES.map((ft) => (
                  <SelectItem key={ft.value} value={ft.value}>
                    {ft.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Row 2: State + Date + Keywords/Firm + Search */}
          <div className="flex gap-2 flex-wrap sm:flex-nowrap">
            <Select value={state || "all"} onValueChange={(v) => setState(v === "all" ? "" : v ?? "")}>
              <SelectTrigger className="w-full sm:w-[140px]">
                <SelectValue placeholder="State..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All States</SelectItem>
                {Object.entries(US_STATES).map(([code, name]) => (
                  <SelectItem key={code} value={code}>
                    {code} - {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={dateRange} onValueChange={(v) => setDateRange(v ?? "1y")}>
              <SelectTrigger className="w-full sm:w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1m">Past Month</SelectItem>
                <SelectItem value="3m">Past 3 Months</SelectItem>
                <SelectItem value="6m">Past 6 Months</SelectItem>
                <SelectItem value="ytd">Year to Date</SelectItem>
                <SelectItem value="1y">Past Year</SelectItem>
                <SelectItem value="all">All Time</SelectItem>
              </SelectContent>
            </Select>

            <Input
              value={searchFor === "firms" ? firmName : keywords}
              onChange={(e) =>
                searchFor === "firms"
                  ? setFirmName(e.target.value)
                  : setKeywords(e.target.value)
              }
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              placeholder={
                searchFor === "firms"
                  ? "Firm name (e.g. Aurora Securities)..."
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
      )}
    </div>
  );
}
