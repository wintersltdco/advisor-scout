"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdvisorLead } from "@/lib/sec-api/types";
import { EXEMPTION_LABELS } from "@/lib/sec-api/constants";
import {
  ExternalLink,
  BookmarkPlus,
  Building,
  MapPin,
  FileText,
  DollarSign,
  Star,
} from "lucide-react";

interface AdvisorCardProps {
  lead: AdvisorLead;
  onSave?: (lead: AdvisorLead) => void;
  isSaved?: boolean;
}

const confidenceColors: Record<string, string> = {
  high: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  medium:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  low: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

const firmTypeColors: Record<string, string> = {
  BD: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  RIA: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  unknown: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

function formatAmount(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toLocaleString()}`;
}

export function AdvisorCard({ lead, onSave, isSaved }: AdvisorCardProps) {
  return (
    <div className="rounded-lg border bg-card p-4 hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between gap-3">
        {/* Left: advisor info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-sm truncate">{lead.leadName}</h3>
            {lead.matchedStrategies > 1 && (
              <span title={`Matched ${lead.matchedStrategies} search strategies`}>
                <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
              </span>
            )}
          </div>

          {/* Firm — hide if empty, "None", or matches fund name (sponsor, not a real BD) */}
          {lead.firmName && lead.firmName !== "None" && lead.firmName !== lead.fundName && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
              <Building className="h-3 w-3 shrink-0" />
              <span className="truncate">{lead.firmName}</span>
              {lead.firmCRD && lead.firmCRD !== "None" && (
                <span className="text-[10px] opacity-60">
                  CRD# {lead.firmCRD}
                </span>
              )}
            </div>
          )}

          {/* Fund name */}
          {lead.fundName && lead.fundName !== lead.firmName && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
              <FileText className="h-3 w-3 shrink-0" />
              <span className="truncate">{lead.fundName}</span>
            </div>
          )}

          {/* Badges row */}
          <div className="flex gap-1.5 flex-wrap mt-2">
            {lead.firmType !== "unknown" && (
              <Badge variant="outline" className={`text-[10px] ${firmTypeColors[lead.firmType]}`}>
                {lead.firmType === "BD" ? "Broker-Dealer" : "RIA"}
              </Badge>
            )}

            {lead.dstConfidence !== "low" && (
              <Badge variant="outline" className={`text-[10px] ${confidenceColors[lead.dstConfidence]}`}>
                DST: {lead.dstConfidence}
              </Badge>
            )}

            {lead.sourceRole === "sales-comp" && (
              <Badge variant="secondary" className="text-[10px]">
                Sales Comp
              </Badge>
            )}

            {lead.leadCRD && lead.leadCRD !== "None" && (
              <Badge variant="outline" className="text-[10px]">
                CRD# {lead.leadCRD}
              </Badge>
            )}

            {lead.exemptions?.map((ex) => (
              <Badge key={ex} variant="outline" className="text-[10px]">
                {EXEMPTION_LABELS[ex] ?? ex}
              </Badge>
            ))}
          </div>

          {/* States of solicitation */}
          {lead.statesOfSolicitation.length > 0 && (
            <div className="flex items-center gap-1.5 mt-2 text-[10px] text-muted-foreground">
              <MapPin className="h-3 w-3 shrink-0" />
              <span>
                Solicits in:{" "}
                {lead.statesOfSolicitation.slice(0, 8).join(", ")}
                {lead.statesOfSolicitation.length > 8 &&
                  ` +${lead.statesOfSolicitation.length - 8} more`}
              </span>
            </div>
          )}
        </div>

        {/* Right: stats + actions */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <div className="text-right">
            <div className="flex items-center gap-1 text-xs font-medium">
              <FileText className="h-3 w-3" />
              {lead.filingCount} filing{lead.filingCount !== 1 ? "s" : ""}
            </div>
            {lead.totalOfferingAmount > 0 && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <DollarSign className="h-3 w-3" />
                {formatAmount(lead.totalOfferingAmount)}
              </div>
            )}
            {lead.filedAt && (
              <div className="text-[10px] text-muted-foreground mt-0.5">
                {new Date(lead.filedAt).toLocaleDateString()}
              </div>
            )}
          </div>

          <div className="flex gap-1.5">
            {lead.filingUrl && (
              <a
                href={lead.filingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center h-7 px-2 text-xs rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground"
              >
                <ExternalLink className="h-3 w-3 mr-1" />
                SEC
              </a>
            )}
            <Button
              variant={isSaved ? "secondary" : "outline"}
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => onSave?.(lead)}
              disabled={isSaved}
            >
              <BookmarkPlus className="h-3 w-3 mr-1" />
              {isSaved ? "Saved" : "Save"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
