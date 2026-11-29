"use client";

import { SEARCH_PRESETS } from "@/lib/sec-api/presets";
import type { SearchParams } from "@/lib/sec-api/types";
import {
  Globe,
  Mountain,
  MapPin,
  Building,
  TrendingUp,
  ShieldCheck,
} from "lucide-react";

const ICONS: Record<string, React.ReactNode> = {
  globe: <Globe className="h-4 w-4" />,
  mountain: <Mountain className="h-4 w-4" />,
  "map-pin": <MapPin className="h-4 w-4" />,
  building: <Building className="h-4 w-4" />,
  "trending-up": <TrendingUp className="h-4 w-4" />,
  "shield-check": <ShieldCheck className="h-4 w-4" />,
};

interface SearchPresetsProps {
  onSelect: (params: SearchParams) => void;
  isLoading: boolean;
}

export function SearchPresets({ onSelect, isLoading }: SearchPresetsProps) {
  return (
    <div>
      <div className="text-xs font-medium text-muted-foreground mb-2">
        Quick Searches
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {SEARCH_PRESETS.map((preset) => (
          <button
            key={preset.id}
            onClick={() => onSelect(preset.params)}
            disabled={isLoading}
            className="flex items-start gap-2.5 p-3 rounded-lg border bg-card text-left hover:bg-accent/50 transition-colors disabled:opacity-50"
          >
            <span className="text-muted-foreground mt-0.5">
              {ICONS[preset.icon] ?? <Globe className="h-4 w-4" />}
            </span>
            <div>
              <div className="text-xs font-medium">{preset.label}</div>
              <div className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                {preset.description}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
