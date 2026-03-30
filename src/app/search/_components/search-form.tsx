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

function getDateFrom(label: string): string | undefined {
  const now = new Date();
  switch (label) {
    case "Past Month": return new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
    case "Past 3 Months": return new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
    case "Past 6 Months": return new Date(now.getTime() - 180 * 86400000).toISOString().slice(0, 10);
    case "Past Year": {
      const d = new Date(now);
      d.setFullYear(d.getFullYear() - 1);
      return d.toISOString().slice(0, 10);
    }
    case "Year to Date": return `${now.getFullYear()}-01-01`;
    case "All Time": return undefined;
    default: return new Date(now.getTime() - 365 * 86400000).toISOString().slice(0, 10);
  }
}

export function SearchForm({ onSearch, isLoading }: SearchFormProps) {
  const [tab, setTab] = useState<"smart" | "structured">("structured");

  // Smart search
  const [query, setQuery] = useState("");
  const [smartDate, setSmartDate] = useState("Past Year");

  // Structured search
  const [searchFor, setSearchFor] = useState("Reps / Advisors");
  const [productType, setProductType] = useState("All Products");
  const [fundType, setFundType] = useState("All Fund Types");
  const [stateCode, setStateCode] = useState("All States");
  const [dateRange, setDateRange] = useState("Past Year");
  const [keywords, setKeywords] = useState("");
  const [firmName, setFirmName] = useState("");

  const handleSmartSubmit = () => {
    if (!query.trim()) return;
    onSearch({ naturalQuery: query.trim() });
  };

  const handleStructuredSubmit = () => {
    const params: SearchParams = {
      dateFrom: getDateFrom(dateRange),
      repsFocus: searchFor === "Reps / Advisors",
      limit: 1000,
    };

    if (stateCode !== "All States") params.state = stateCode;

    // Fund type
    if (fundType === "506(b)") params.exemption = "06b";
    if (fundType === "506(c)") params.exemption = "06c";

    // Product type → strategy + keywords/industryGroup
    switch (productType) {
      case "DST / 1031 Exchange":
        params.strategy = "dst";
        params.keywords = ["DST", "1031", "Delaware Statutory Trust"];
        break;
      case "Real Estate":
        params.strategy = "regD";
        params.industryGroup = "Real Estate";
        break;
      case "Private Credit":
        params.strategy = "regD";
        params.keywords = ["credit", "lending", "debt", "bridge", "mezzanine"];
        break;
      case "Private Equity":
        params.strategy = "regD";
        params.keywords = ["equity", "buyout", "growth", "venture"];
        params.industryGroup = "Pooled Investment Fund";
        break;
      case "Pooled Investment Fund":
        params.strategy = "regD";
        params.industryGroup = "Pooled Investment Fund";
        break;
      case "Other / Custom":
        params.strategy = "custom";
        if (!keywords.trim() && !firmName.trim()) return;
        break;
      default: // "All Products"
        params.strategy = "advisors";
        break;
    }

    // Firm search
    if (searchFor === "Firms / BDs" && firmName.trim()) {
      params.strategy = "firm";
      params.firmName = firmName.trim();
      params.repsFocus = false;
    } else if (firmName.trim()) {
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
  const isFirmMode = searchFor === "Firms / BDs";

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
              placeholder='Try: "reps selling 506b real estate in Colorado"'
              className="pr-10 border-primary/30"
            />
            <Badge
              variant="secondary"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] px-1.5"
            >
              AI
            </Badge>
          </div>

          <Select value={smartDate} onValueChange={(v) => setSmartDate(v ?? "Past Year")}>
            <SelectTrigger className="w-full sm:w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Past Month">Past Month</SelectItem>
              <SelectItem value="Past 3 Months">Past 3 Months</SelectItem>
              <SelectItem value="Past 6 Months">Past 6 Months</SelectItem>
              <SelectItem value="Year to Date">Year to Date</SelectItem>
              <SelectItem value="Past Year">Past Year</SelectItem>
              <SelectItem value="All Time">All Time</SelectItem>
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
            <Select value={searchFor} onValueChange={(v) => setSearchFor(v ?? "Reps / Advisors")}>
              <SelectTrigger className="w-full sm:w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Reps / Advisors">Reps / Advisors</SelectItem>
                <SelectItem value="Firms / BDs">Firms / BDs</SelectItem>
              </SelectContent>
            </Select>

            <Select value={productType} onValueChange={(v) => setProductType(v ?? "All Products")}>
              <SelectTrigger className="w-full sm:w-[210px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["All Products", "DST / 1031 Exchange", "Real Estate", "Private Credit", "Private Equity", "Pooled Investment Fund", "Other / Custom"].map((pt) => (
                  <SelectItem key={pt} value={pt}>{pt}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={fundType} onValueChange={(v) => setFundType(v ?? "All Fund Types")}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["All Fund Types", "506(b)", "506(c)"].map((ft) => (
                  <SelectItem key={ft} value={ft}>{ft}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Row 2: State + Date + Keywords/Firm + Search */}
          <div className="flex gap-2 flex-wrap sm:flex-nowrap">
            <Select value={stateCode} onValueChange={(v) => setStateCode(v ?? "All States")}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All States">All States</SelectItem>
                {Object.entries(US_STATES).map(([code, name]) => (
                  <SelectItem key={code} value={code}>
                    {code} - {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={dateRange} onValueChange={(v) => setDateRange(v ?? "Past Year")}>
              <SelectTrigger className="w-full sm:w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Past Month">Past Month</SelectItem>
                <SelectItem value="Past 3 Months">Past 3 Months</SelectItem>
                <SelectItem value="Past 6 Months">Past 6 Months</SelectItem>
                <SelectItem value="Year to Date">Year to Date</SelectItem>
                <SelectItem value="Past Year">Past Year</SelectItem>
                <SelectItem value="All Time">All Time</SelectItem>
              </SelectContent>
            </Select>

            <Input
              value={isFirmMode ? firmName : keywords}
              onChange={(e) =>
                isFirmMode
                  ? setFirmName(e.target.value)
                  : setKeywords(e.target.value)
              }
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              placeholder={
                isFirmMode
                  ? "Firm name (e.g. Aurora Securities)..."
                  : "Keywords (optional)..."
              }
              className="flex-1 min-w-[150px]"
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
