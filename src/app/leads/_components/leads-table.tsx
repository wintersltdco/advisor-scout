"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { LeadStatus } from "@/lib/sec-api/types";
import type { SavedLead } from "@/lib/leads/storage";
import {
  ArrowUpDown,
  Building,
  ExternalLink,
  Trash2,
} from "lucide-react";

interface LeadsTableProps {
  leads: SavedLead[];
  onUpdateStatus: (id: string, status: LeadStatus) => void;
  onDelete: (id: string) => void;
}

type SortKey = "savedAt" | "leadName" | "firmName" | "filingCount" | "totalOfferingAmount" | "status";
type SortDir = "asc" | "desc";

interface SortHeaderProps {
  label: string;
  sortKeyName: SortKey;
  sortKey: SortKey;
  onSort: (key: SortKey) => void;
}

function SortHeader({ label, sortKeyName, sortKey, onSort }: SortHeaderProps) {
  return (
    <button
      onClick={() => onSort(sortKeyName)}
      className="flex items-center gap-1 hover:text-foreground transition-colors"
    >
      {label}
      <ArrowUpDown className={`h-3 w-3 ${sortKey === sortKeyName ? "text-foreground" : "text-muted-foreground/50"}`} />
    </button>
  );
}

const statusColors: Record<LeadStatus, string> = {
  new: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  saved: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  contacted: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  archived: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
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

export function LeadsTable({ leads, onUpdateStatus, onDelete }: LeadsTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("savedAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sorted = [...leads].sort((a, b) => {
    const mul = sortDir === "asc" ? 1 : -1;
    switch (sortKey) {
      case "leadName":
      case "firmName":
      case "status":
        return mul * (a[sortKey] ?? "").localeCompare(b[sortKey] ?? "");
      case "filingCount":
      case "totalOfferingAmount":
        return mul * ((a[sortKey] ?? 0) - (b[sortKey] ?? 0));
      case "savedAt":
        return mul * (new Date(a.savedAt).getTime() - new Date(b.savedAt).getTime());
      default:
        return 0;
    }
  });

  return (
    <div className="overflow-x-auto">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead><SortHeader label="Name" sortKeyName="leadName" sortKey={sortKey} onSort={toggleSort} /></TableHead>
          <TableHead><SortHeader label="Firm" sortKeyName="firmName" sortKey={sortKey} onSort={toggleSort} /></TableHead>
          <TableHead>Type</TableHead>
          <TableHead><SortHeader label="Status" sortKeyName="status" sortKey={sortKey} onSort={toggleSort} /></TableHead>
          <TableHead className="text-right"><SortHeader label="Filings" sortKeyName="filingCount" sortKey={sortKey} onSort={toggleSort} /></TableHead>
          <TableHead className="text-right"><SortHeader label="Amount" sortKeyName="totalOfferingAmount" sortKey={sortKey} onSort={toggleSort} /></TableHead>
          <TableHead><SortHeader label="Saved" sortKeyName="savedAt" sortKey={sortKey} onSort={toggleSort} /></TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((lead) => (
          <TableRow key={lead.id}>
            <TableCell>
              <div className="font-medium text-sm">{lead.leadName}</div>
              {lead.leadCRD && lead.leadCRD !== "None" && (
                <div className="text-[10px] text-muted-foreground">CRD# {lead.leadCRD}</div>
              )}
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-1.5 text-sm">
                <Building className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="truncate max-w-[180px]">{lead.firmName || "—"}</span>
              </div>
            </TableCell>
            <TableCell>
              <Badge variant="outline" className={`text-[10px] ${firmTypeColors[lead.firmType]}`}>
                {lead.firmType === "BD" ? "BD" : lead.firmType === "RIA" ? "RIA" : "—"}
              </Badge>
            </TableCell>
            <TableCell>
              <Select
                value={lead.status}
                onValueChange={(v) => onUpdateStatus(lead.id, v as LeadStatus)}
              >
                <SelectTrigger className="h-7 w-[110px] text-[11px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["new", "saved", "contacted", "archived"] as LeadStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      <Badge variant="outline" className={`text-[10px] ${statusColors[s]}`}>
                        {s.charAt(0).toUpperCase() + s.slice(1)}
                      </Badge>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </TableCell>
            <TableCell className="text-right text-sm">{lead.filingCount}</TableCell>
            <TableCell className="text-right text-sm">
              {lead.totalOfferingAmount > 0 ? formatAmount(lead.totalOfferingAmount) : "—"}
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {new Date(lead.savedAt).toLocaleDateString()}
            </TableCell>
            <TableCell className="text-right">
              <div className="flex gap-1 justify-end">
                {lead.filingUrl && (
                  <a
                    href={lead.filingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="View SEC filing"
                    className="inline-flex items-center h-7 px-2 text-xs rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={() => {
                    if (confirm(`Remove ${lead.leadName} from saved leads?`)) {
                      onDelete(lead.id);
                    }
                  }}
                  aria-label={`Delete ${lead.leadName}`}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
    </div>
  );
}
