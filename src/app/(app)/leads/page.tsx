"use client";

import { useState } from "react";
import { useLeads } from "@/hooks/use-leads";
import { LeadsTable } from "./_components/leads-table";
import { exportLeadsCSV, type SavedLead } from "@/lib/leads/storage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LeadStatus } from "@/lib/sec-api/types";
import { Download, Search, Users } from "lucide-react";

const STATUS_OPTIONS: { value: LeadStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "saved", label: "Saved" },
  { value: "contacted", label: "Contacted" },
  { value: "archived", label: "Archived" },
];

export default function LeadsPage() {
  const { leads, update, remove } = useLeads();
  const [statusFilter, setStatusFilter] = useState<LeadStatus | "all">("all");
  const [searchTerm, setSearchTerm] = useState("");

  const filtered = leads.filter((l) => {
    if (statusFilter !== "all" && l.status !== statusFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        l.leadName.toLowerCase().includes(q) ||
        l.firmName.toLowerCase().includes(q) ||
        l.fundName?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleExport = () => {
    const csv = exportLeadsCSV(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `advisor-scout-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusCounts = leads.reduce(
    (acc, l) => {
      acc[l.status] = (acc[l.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  if (leads.length === 0) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Saved Leads</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Leads you&apos;ve saved from search results.
          </p>
        </div>
        <div className="rounded-lg border bg-card p-8 text-center space-y-3">
          <div className="text-muted-foreground text-sm">
            No saved leads yet. Search for advisors and click &quot;Save&quot; to
            add them here.
          </div>
          <a
            href="/search"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            Go to Search
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Saved Leads</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {leads.length} lead{leads.length !== 1 ? "s" : ""} saved
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExport}
          disabled={filtered.length === 0}
          className="text-xs"
        >
          <Download className="h-3.5 w-3.5 mr-1.5" />
          Export CSV ({filtered.length})
        </Button>
      </div>

      {/* Stats + filters */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex gap-1.5">
          {STATUS_OPTIONS.map((opt) => {
            const count =
              opt.value === "all" ? leads.length : statusCounts[opt.value] || 0;
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                onClick={() => setStatusFilter(opt.value)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {opt.label}
                <Badge
                  variant="secondary"
                  className={`text-[10px] px-1.5 py-0 ${
                    active ? "bg-primary-foreground/20 text-primary-foreground" : ""
                  }`}
                >
                  {count}
                </Badge>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by name or firm..."
            className="h-8 pl-8 pr-3 text-xs rounded-md border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring w-[220px]"
          />
        </div>
      </div>

      {/* Table */}
      {filtered.length > 0 ? (
        <div className="rounded-lg border bg-card">
          <LeadsTable
            leads={filtered}
            onUpdateStatus={(id, status) => update({ id, updates: { status } })}
            onDelete={remove}
          />
        </div>
      ) : (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          No leads match your filters.
        </div>
      )}
    </div>
  );
}
