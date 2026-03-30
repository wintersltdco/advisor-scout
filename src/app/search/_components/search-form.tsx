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
import type { SearchParams, SearchStrategy } from "@/lib/sec-api/types";
import { Search, Sparkles, Building, MapPin, Target, Shield } from "lucide-react";

interface SearchFormProps {
  onSearch: (params: SearchParams | { naturalQuery: string }) => void;
  isLoading: boolean;
}

const STRATEGIES: {
  key: SearchStrategy | "smart";
  label: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    key: "smart",
    label: "Smart Search",
    description: "AI-powered natural language",
    icon: <Sparkles className="h-3.5 w-3.5" />,
  },
  {
    key: "dst",
    label: "DST / 1031",
    description: "Delaware Statutory Trust offerings",
    icon: <Target className="h-3.5 w-3.5" />,
  },
  {
    key: "regD",
    label: "Reg D / 506",
    description: "Private placements, credit, development",
    icon: <Shield className="h-3.5 w-3.5" />,
  },
  {
    key: "advisors",
    label: "By State",
    description: "All advisors in a geography",
    icon: <MapPin className="h-3.5 w-3.5" />,
  },
  {
    key: "firm",
    label: "By Firm",
    description: "Search by broker-dealer or RIA",
    icon: <Building className="h-3.5 w-3.5" />,
  },
  {
    key: "custom",
    label: "Custom",
    description: "Search by keyword",
    icon: <Search className="h-3.5 w-3.5" />,
  },
];

export function SearchForm({ onSearch, isLoading }: SearchFormProps) {
  const [mode, setMode] = useState<SearchStrategy | "smart">("smart");
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [firmName, setFirmName] = useState("");
  const [dateRange, setDateRange] = useState("6m");

  const getDateFrom = () => {
    const now = new Date();
    switch (dateRange) {
      case "1m": return new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
      case "3m": return new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
      case "6m": return new Date(now.getTime() - 180 * 86400000).toISOString().slice(0, 10);
      case "1y": return `${now.getFullYear() - 1}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      case "ytd": return `${now.getFullYear()}-01-01`;
      case "all": return undefined;
      default: return new Date(now.getTime() - 180 * 86400000).toISOString().slice(0, 10);
    }
  };

  const handleSubmit = () => {
    if (mode === "smart") {
      if (!query.trim()) return;
      onSearch({ naturalQuery: query.trim() });
      return;
    }

    // Validate required inputs per mode
    if (mode === "firm" && !firmName.trim()) return;
    if (mode === "custom" && !query.trim()) return;

    const params: SearchParams = {
      strategy: mode,
      dateFrom: getDateFrom(),
    };

    if (state && state !== "all") params.state = state;
    if (mode === "firm") params.firmName = firmName.trim();
    if ((mode === "dst" || mode === "custom" || mode === "regD") && query.trim()) {
      params.keywords = query.trim().split(/[,;\s]+/).filter(Boolean);
    }

    onSearch(params);
  };

  const placeholders: Record<string, string> = {
    smart: 'Try: "reps selling 506b real estate in Colorado" or "advisors on private placements in Texas"',
    dst: "Additional keywords (optional)...",
    regD: "Fund keywords: credit, development, bridge (optional)...",
    advisors: "Additional keywords (optional)...",
    firm: "Enter firm name...",
    custom: "Enter search keywords...",
  };

  return (
    <div className="space-y-4">
      {/* Strategy selector */}
      <div className="flex gap-2 flex-wrap">
        {STRATEGIES.map((s) => (
          <button
            key={s.key}
            onClick={() => setMode(s.key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
              mode === s.key
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {s.icon}
            {s.label}
          </button>
        ))}
      </div>

      {/* Search input row */}
      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
        <div className="relative flex-1">
          <Input
            value={mode === "firm" ? firmName : query}
            onChange={(e) =>
              mode === "firm"
                ? setFirmName(e.target.value)
                : setQuery(e.target.value)
            }
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            placeholder={placeholders[mode]}
            className={`pr-10 ${mode === "smart" ? "border-primary/30" : ""}`}
          />
          {mode === "smart" && (
            <Badge
              variant="secondary"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] px-1.5"
            >
              AI
            </Badge>
          )}
        </div>

        {mode !== "smart" && (
          <Select value={state} onValueChange={(v) => setState(v ?? "")}>
            <SelectTrigger className="w-full sm:w-[140px]">
              <SelectValue placeholder="All States" />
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
        )}

        {mode !== "smart" && (
          <Select value={dateRange} onValueChange={(v) => setDateRange(v ?? "6m")}>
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
        )}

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
  );
}
