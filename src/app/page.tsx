"use client";
import { useState, useEffect, useRef } from "react";
import type { Advisor, Signal, SearchResponse } from "@/lib/types";

// ═══════════════════════════════════════════════════
// ADVISOR SCOUT — Main Page
// ═══════════════════════════════════════════════════

interface StateOption { c: string; n: string; }
interface CityOption { name: string; st: string; lat: number; lng: number; }

const STATES: StateOption[] = [
  { c: "AL", n: "Alabama" },{ c: "AK", n: "Alaska" },{ c: "AZ", n: "Arizona" },{ c: "AR", n: "Arkansas" },
  { c: "CA", n: "California" },{ c: "CO", n: "Colorado" },{ c: "CT", n: "Connecticut" },{ c: "DE", n: "Delaware" },
  { c: "FL", n: "Florida" },{ c: "GA", n: "Georgia" },{ c: "HI", n: "Hawaii" },{ c: "ID", n: "Idaho" },
  { c: "IL", n: "Illinois" },{ c: "IN", n: "Indiana" },{ c: "IA", n: "Iowa" },{ c: "KS", n: "Kansas" },
  { c: "KY", n: "Kentucky" },{ c: "LA", n: "Louisiana" },{ c: "ME", n: "Maine" },{ c: "MD", n: "Maryland" },
  { c: "MA", n: "Massachusetts" },{ c: "MI", n: "Michigan" },{ c: "MN", n: "Minnesota" },{ c: "MS", n: "Mississippi" },
  { c: "MO", n: "Missouri" },{ c: "MT", n: "Montana" },{ c: "NE", n: "Nebraska" },{ c: "NV", n: "Nevada" },
  { c: "NH", n: "New Hampshire" },{ c: "NJ", n: "New Jersey" },{ c: "NM", n: "New Mexico" },{ c: "NY", n: "New York" },
  { c: "NC", n: "North Carolina" },{ c: "ND", n: "North Dakota" },{ c: "OH", n: "Ohio" },{ c: "OK", n: "Oklahoma" },
  { c: "OR", n: "Oregon" },{ c: "PA", n: "Pennsylvania" },{ c: "RI", n: "Rhode Island" },{ c: "SC", n: "South Carolina" },
  { c: "SD", n: "South Dakota" },{ c: "TN", n: "Tennessee" },{ c: "TX", n: "Texas" },{ c: "UT", n: "Utah" },
  { c: "VT", n: "Vermont" },{ c: "VA", n: "Virginia" },{ c: "WA", n: "Washington" },{ c: "WV", n: "West Virginia" },
  { c: "WI", n: "Wisconsin" },{ c: "WY", n: "Wyoming" },
];

const CITIES: CityOption[] = [
  { name: "Atlanta", st: "GA", lat: 33.749, lng: -84.388 },{ name: "Alpharetta", st: "GA", lat: 34.075, lng: -84.294 },
  { name: "Buckhead", st: "GA", lat: 33.838, lng: -84.379 },{ name: "Marietta", st: "GA", lat: 33.953, lng: -84.550 },
  { name: "Sandy Springs", st: "GA", lat: 33.924, lng: -84.371 },{ name: "Savannah", st: "GA", lat: 32.081, lng: -81.091 },
  { name: "New York", st: "NY", lat: 40.713, lng: -74.006 },{ name: "Manhattan", st: "NY", lat: 40.776, lng: -73.972 },
  { name: "Los Angeles", st: "CA", lat: 34.052, lng: -118.244 },{ name: "Beverly Hills", st: "CA", lat: 34.074, lng: -118.400 },
  { name: "Newport Beach", st: "CA", lat: 33.619, lng: -117.929 },{ name: "San Francisco", st: "CA", lat: 37.775, lng: -122.419 },
  { name: "San Diego", st: "CA", lat: 32.716, lng: -117.161 },{ name: "Chicago", st: "IL", lat: 41.878, lng: -87.630 },
  { name: "Houston", st: "TX", lat: 29.760, lng: -95.370 },{ name: "Dallas", st: "TX", lat: 32.777, lng: -96.797 },
  { name: "Austin", st: "TX", lat: 30.267, lng: -97.743 },{ name: "Miami", st: "FL", lat: 25.762, lng: -80.192 },
  { name: "Boca Raton", st: "FL", lat: 26.359, lng: -80.083 },{ name: "Tampa", st: "FL", lat: 27.951, lng: -82.457 },
  { name: "Naples", st: "FL", lat: 26.142, lng: -81.795 },{ name: "Denver", st: "CO", lat: 39.739, lng: -104.990 },
  { name: "Scottsdale", st: "AZ", lat: 33.494, lng: -111.926 },{ name: "Nashville", st: "TN", lat: 36.163, lng: -86.782 },
  { name: "Charlotte", st: "NC", lat: 35.227, lng: -80.843 },{ name: "Boston", st: "MA", lat: 42.360, lng: -71.059 },
  { name: "Seattle", st: "WA", lat: 47.606, lng: -122.332 },{ name: "Minneapolis", st: "MN", lat: 44.978, lng: -93.265 },
  { name: "Bozeman", st: "MT", lat: 45.680, lng: -111.044 },{ name: "Salt Lake City", st: "UT", lat: 40.761, lng: -111.891 },
  { name: "Portland", st: "OR", lat: 45.505, lng: -122.675 },{ name: "Richmond", st: "VA", lat: 37.541, lng: -77.434 },
  { name: "McLean", st: "VA", lat: 38.934, lng: -77.178 },{ name: "Birmingham", st: "AL", lat: 33.521, lng: -86.802 },
  { name: "Charleston", st: "SC", lat: 32.777, lng: -79.931 },{ name: "Kansas City", st: "MO", lat: 39.100, lng: -94.579 },
  { name: "Philadelphia", st: "PA", lat: 39.952, lng: -75.164 },{ name: "Pittsburgh", st: "PA", lat: 40.441, lng: -79.996 },
  { name: "Las Vegas", st: "NV", lat: 36.169, lng: -115.140 },{ name: "Raleigh", st: "NC", lat: 35.780, lng: -78.639 },
];

function SearchInput<T>({ items, selected, onToggle, placeholder, labelFn, matchFn, multi = true }: { items: T[]; selected: T[]; onToggle: (item: T) => void; placeholder: string; labelFn: (item: T) => string; matchFn: (item: T, query: string) => boolean; multi?: boolean }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const filtered = q.trim() ? items.filter((i) => matchFn(i, q.toLowerCase())).slice(0, 25) : items.slice(0, 25);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div ref={ref} className="relative">
      <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className="w-full px-3.5 py-2.5 bg-[#0f172a] border border-[#334155] rounded-lg text-[#f8fafc] text-sm outline-none font-mono focus:border-[#38bdf8] transition-colors" />
      {selected.length > 0 && (
        <div className="flex gap-1.5 flex-wrap mt-2">
          {selected.map((s, i) => (
            <span key={i} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded bg-[#0c4a6e] border border-[#38bdf8]/30 text-[#7dd3fc] font-bold font-mono">
              {typeof s === "string" ? s : labelFn(s)}
              <span onClick={() => onToggle(s)} className="cursor-pointer opacity-70 hover:opacity-100 text-sm">×</span>
            </span>
          ))}
        </div>
      )}
      {open && filtered.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-[#1e293b] border border-[#334155] rounded-lg z-50 shadow-2xl">
          {filtered.map((item, i) => {
            const isSel = multi
              ? selected.some((s) => labelFn(s) === labelFn(item))
              : selected[0] && labelFn(selected[0]) === labelFn(item);
            return (
              <div key={i} onClick={() => { onToggle(item); if (!multi) setOpen(false); setQ(""); }}
                className={`px-3.5 py-2 cursor-pointer text-sm font-mono border-b border-[#334155]/30 hover:bg-[#0c4a6e]/30 ${isSel ? "text-[#38bdf8] bg-[#0c4a6e]/20" : "text-[#f1f5f9]"}`}>
                {labelFn(item)} {isSel && "✓"}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ScoreArc({ score, size = 50, pending }: { score: number; size?: number; pending?: boolean }) {
  const r = (size - 5) / 2, circ = 2 * Math.PI * r;
  const s = score ?? 0;
  const off = circ - (s / 100) * circ;
  const c = s >= 60 ? "#4ade80" : s >= 35 ? "#fde047" : s > 0 ? "#cbd5e1" : "#475569";
  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1e293b" strokeWidth={3} />
        {!pending && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c} strokeWidth={3} strokeDasharray={circ} strokeDashoffset={off} strokeLinecap="round" style={{ transition: "stroke-dashoffset 0.6s" }} />}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center font-mono font-extrabold" style={{ fontSize: pending ? 10 : 14, color: pending ? "#475569" : c }}>
        {pending ? "···" : s}
      </div>
    </div>
  );
}

function AdvisorCard({ a, onScore, onDeep, onScrape, scoring, analyzing, scraping }: { a: Advisor; onScore: (id: string) => void; onDeep: (id: string) => void; onScrape: (id: string) => void; scoring: boolean; analyzing: boolean; scraping: boolean }) {
  const [open, setOpen] = useState(false);
  const sc = a.ai_score ?? a.kw_pre_score ?? 0;
  const tc = sc >= 60 ? "#4ade80" : sc >= 35 ? "#fde047" : "#cbd5e1";
  const tier = sc >= 60 ? "HIGH" : sc >= 35 ? "MED" : "LOW";
  const regColors = { RIA: "text-indigo-300 bg-indigo-950 border-indigo-500/30", BD: "text-blue-300 bg-blue-950 border-blue-500/30", Hybrid: "text-lime-300 bg-lime-950 border-lime-500/30", Unknown: "text-gray-400 bg-gray-800 border-gray-600/30" };

  const fmtClient = (v) => { if (!v) return "?"; return v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1000)}K`; };

  return (
    <div className="bg-[#111827] border border-[#1f2937] rounded-lg mb-2 transition-colors" style={{ borderLeftWidth: 3, borderLeftColor: tc }}>
      <div className="p-3.5 flex gap-3.5 items-center">
        <ScoreArc score={sc} pending={scoring} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-[#f8fafc] text-[15px] font-extrabold font-mono">{a.name}</span>
            <span className="text-[9px] font-extrabold font-mono tracking-widest" style={{ color: tc }}>{a.ai_score !== null ? tier : `~${tier}`}</span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border font-mono ${regColors[a.reg_type] || regColors.Unknown}`}>{a.reg_type || "?"}</span>
            {a.ai_score === null && <span className="text-[8px] text-[#fde047] font-mono opacity-80">KW</span>}
            {a.ai_confidence && <span className={`text-[8px] font-mono ${a.ai_confidence === "high" ? "text-[#4ade80]" : "text-[#fde047]"}`}>{a.ai_confidence.toUpperCase()}</span>}
            {a.distance_miles > 0 && <span className="text-[9px] text-[#cbd5e1] font-mono">{a.distance_miles}mi</span>}
          </div>
          <div className="text-[#e2e8f0] text-xs mb-1.5">
            {a.firm_name} <span className="text-[#374151]">·</span> {a.city}, {a.state}
            {a.reps_at_firm && <><span className="text-[#374151]"> · </span><span className={a.reps_at_firm <= 3 ? "text-[#38bdf8]" : "text-[#e2e8f0]"}>{a.reps_at_firm} reps</span></>}
            {a.avg_client_size && <><span className="text-[#374151]"> · </span><span className={a.avg_client_size >= 2e6 ? "text-[#4ade80]" : "text-[#e2e8f0]"}>{fmtClient(a.avg_client_size)} avg</span></>}
          </div>
          <div className="flex gap-1 flex-wrap">
            {(a.ai_signals || []).slice(0, 5).map((s, i) => {
              const colors = { strong: "text-[#86efac] bg-[#052e16]/60 border-[#4ade80]/20", moderate: "text-[#fef08a] bg-[#422006]/60 border-[#fde047]/20", weak: "text-[#e2e8f0] bg-[#1e293b]/60 border-[#cbd5e1]/20", negative: "text-[#fda4af] bg-[#2a0808]/60 border-[#fb7185]/20" };
              return <span key={i} className={`text-[9px] font-bold px-2 py-0.5 rounded border ${colors[s.strength] || colors.weak}`}>{s.label}</span>;
            })}
          </div>
        </div>
        <div className="flex gap-1.5 flex-shrink-0">
          <button onClick={() => onScrape(a.id)} disabled={scraping || (a.scrape_status as string) === "done"}
            className={`px-2.5 py-1.5 rounded text-[10px] font-bold font-mono border transition-colors ${a.scrape_status === 'done' ? "text-[#4ade80] border-[#4ade80]/20 bg-[#052e16]/40" : "text-[#94a3b8] border-[#334155] bg-[#111827] hover:border-[#38bdf8]/40"} ${scraping ? "opacity-40" : ""}`}>
            {scraping ? "⟳" : a.scrape_status === 'done' ? "✓ WEB" : "SCRAPE"}
          </button>
          <button onClick={() => onScore(a.id)} disabled={scoring || a.ai_score !== null}
            className={`px-2.5 py-1.5 rounded text-[10px] font-bold font-mono border transition-colors ${a.ai_score !== null ? "text-[#4ade80] border-[#4ade80]/20 bg-[#052e16]/40" : "text-[#38bdf8] border-[#334155] bg-[#111827] hover:border-[#38bdf8]/40"} ${scoring ? "opacity-40" : ""}`}>
            {scoring ? "⟳" : a.ai_score !== null ? "✓ AI" : "SONNET"}
          </button>
          <button onClick={() => onDeep(a.id!)} disabled={analyzing || !!a.opus_analysis || !a.ai_score}
            className={`px-2.5 py-1.5 rounded text-[10px] font-bold font-mono border transition-colors ${a.opus_analysis ? "text-[#a78bfa] border-[#a78bfa]/20 bg-[#1e1b4b]/40" : a.ai_score ? "text-[#a78bfa] border-[#334155] bg-[#111827] hover:border-[#a78bfa]/40" : "text-[#475569] border-[#334155] bg-[#111827]"} ${analyzing ? "opacity-40" : !a.ai_score ? "opacity-30" : ""}`}>
            {analyzing ? "⟳" : a.opus_analysis ? "✓ OPUS" : "OPUS"}
          </button>
          <button onClick={() => setOpen(!open)} className="px-2.5 py-1.5 rounded text-[10px] font-mono text-[#e2e8f0] border border-[#334155] hover:border-[#475569]">
            {open ? "▲" : "▼"}
          </button>
        </div>
      </div>

      {open && (
        <div className="px-4 pb-4 border-t border-[#1f2937]/30 animate-fadeUp">
          {a.ai_reasoning && (
            <div className="p-3 mt-3 mb-2.5 bg-[#0c1631] rounded-lg border border-[#38bdf8]/10">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[#38bdf8] text-[9px] tracking-widest font-bold font-mono">SONNET INTELLIGENCE</span>
                <span className="font-mono font-extrabold text-xs" style={{ color: tc }}>{a.ai_verdict}</span>
              </div>
              <p className="text-[#f1f5f9] text-xs leading-relaxed mb-2">{a.ai_reasoning}</p>
              {a.ai_client_note && <p className="text-[#e2e8f0] text-[11px]"><span className="text-[#4ade80] font-bold">CLIENT SIZE:</span> {a.ai_client_note}</p>}
              {a.ai_outreach && <p className="text-[#e2e8f0] text-[11px] mt-1"><span className="text-[#38bdf8] font-bold">OUTREACH:</span> {a.ai_outreach}</p>}
              {a.ai_anti_signals && a.ai_anti_signals !== "None" && <p className="text-[#fda4af] text-[11px] mt-1"><span className="font-bold">⚠ RISK:</span> {a.ai_anti_signals}</p>}
            </div>
          )}
          {a.opus_analysis && (
            <div className="p-3 mb-2.5 bg-[#0f0a2e] rounded-lg border border-[#a78bfa]/10">
              <span className="text-[#a78bfa] text-[9px] tracking-widest font-bold font-mono">OPUS DEEP ANALYSIS</span>
              <pre className="text-[#f1f5f9] text-xs leading-relaxed mt-2 whitespace-pre-wrap font-sans">{a.opus_analysis}</pre>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2.5 mt-2">
            <div className="bg-[#0f172a] rounded-lg p-3 border border-[#1f2937]/30">
              <div className="text-[#cbd5e1] text-[9px] tracking-widest font-bold font-mono mb-2">PROFILE</div>
              <div className="text-[11px] leading-relaxed space-y-0.5">
                {a.bio && <p><span className="text-[#94a3b8] font-bold">BIO:</span> <span className="text-[#f1f5f9]">{a.bio}</span></p>}
                <p><span className="text-[#94a3b8] font-bold">CERTS:</span> <span className="text-[#f8fafc]">{(a.certifications || []).join(", ") || "N/A"}</span></p>
                <p><span className="text-[#94a3b8] font-bold">AUM:</span> <span className="text-[#f8fafc]">${a.aum_millions || "?"}M</span></p>
                <p><span className="text-[#94a3b8] font-bold">AVG CLIENT:</span> <span className={a.avg_client_size >= 2e6 ? "text-[#4ade80]" : "text-[#f8fafc]"}>{fmtClient(a.avg_client_size)}</span></p>
                <p><span className="text-[#94a3b8] font-bold">CRD:</span> <span className="text-[#e2e8f0]">{a.crd_number || "?"}</span></p>
              </div>
            </div>
            <div className="bg-[#0f172a] rounded-lg p-3 border border-[#1f2937]/30">
              <div className="text-[#cbd5e1] text-[9px] tracking-widest font-bold font-mono mb-2">WEB INTEL</div>
              <div className="text-[11px] leading-relaxed space-y-0.5">
                {a.website_url ? <p><span className="text-[#94a3b8] font-bold">SITE:</span> <a href={a.website_url.startsWith("http") ? a.website_url : `https://${a.website_url}`} target="_blank" rel="noopener" className="text-[#38bdf8] hover:underline">{a.website_url}</a></p> : <p className="text-[#64748b]">No website</p>}
                {(a.blog_posts || []).length > 0 && <div><span className="text-[#94a3b8] font-bold">BLOGS:</span>{a.blog_posts.slice(0, 3).map((b, i) => <p key={i} className="text-[#e2e8f0] text-[10px] pl-1.5">→ {b}</p>)}</div>}
                {(a.news_mentions || []).length > 0 && <div><span className="text-[#94a3b8] font-bold">NEWS:</span>{a.news_mentions.slice(0, 2).map((n, i) => <p key={i} className="text-[#e2e8f0] text-[10px] pl-1.5">→ {n}</p>)}</div>}
              </div>
            </div>
            <div className="bg-[#0f172a] rounded-lg p-3 border border-[#1f2937]/30">
              <div className="text-[#cbd5e1] text-[9px] tracking-widest font-bold font-mono mb-2">ALL SIGNALS</div>
              <div className="flex flex-col gap-1">
                {(a.ai_signals || []).map((s, i) => {
                  const colors = { strong: "text-[#86efac] bg-[#052e16]/60 border-[#4ade80]/20", moderate: "text-[#fef08a] bg-[#422006]/60 border-[#fde047]/20", weak: "text-[#e2e8f0] bg-[#1e293b]/60 border-[#cbd5e1]/20", negative: "text-[#fda4af] bg-[#2a0808]/60 border-[#fb7185]/20" };
                  return <span key={i} className={`text-[9px] font-bold px-2 py-0.5 rounded border ${colors[s.strength] || colors.weak}`}>{s.label}</span>;
                })}
              </div>
            </div>
          </div>
          <div className="flex gap-1.5 mt-3 flex-wrap">
            {[
              a.crd_number && { l: "BrokerCheck", u: `https://brokercheck.finra.org/individual/summary/${a.crd_number}` },
              a.crd_number && { l: "SEC IAPD", u: `https://adviserinfo.sec.gov/individual/summary/${a.crd_number}` },
              a.website_url && { l: "Website", u: a.website_url.startsWith("http") ? a.website_url : `https://${a.website_url}` },
              { l: "LinkedIn", u: `https://linkedin.com/search/results/people/?keywords=${encodeURIComponent(a.name + " " + a.firm_name)}` },
              { l: "Google News", u: `https://google.com/search?q=%22${encodeURIComponent(a.name)}%22+%22${encodeURIComponent(a.firm_name)}%22&tbm=nws` },
            ].filter(Boolean).map((l, i) => (
              <a key={i} href={l.u} target="_blank" rel="noopener noreferrer" className="text-[10px] text-[#e2e8f0] no-underline px-2.5 py-1 border border-[#334155] rounded font-mono font-semibold hover:border-[#38bdf8]/40 transition-colors">
                {l.l} ↗
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const [view, setView] = useState<"search" | "results" | "lists">("search");
  const [selStates, setSelStates] = useState<string[]>([]);
  const [selCity, setSelCity] = useState<CityOption | null>(null);
  const [radius, setRadius] = useState(50);
  const [useRadius, setUseRadius] = useState(true);
  const [advisors, setAdvisors] = useState<Advisor[]>([]);
  const [loading, setLoading] = useState(false);
  const [sortBy, setSortBy] = useState("score");
  const [filterTier, setFilterTier] = useState("all");
  const [filterReg, setFilterReg] = useState("all");
  const [processingIds, setProcessingIds] = useState<Record<string, boolean>>({});
  const [searchId, setSearchId] = useState<string | null>(null);
  const [groupByFirm, setGroupByFirm] = useState(false);

  // ── Lists & checkboxes ──
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lists, setLists] = useState<any[]>([]);
  const [activeList, setActiveList] = useState<any | null>(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [listsLoading, setListsLoading] = useState(false);

  const toggleSelect = (id: string) => setSelectedIds(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const selectAll = () => setSelectedIds(new Set(filtered.map(a => a.id).filter(Boolean)));
  const selectNone = () => setSelectedIds(new Set());

  const fetchLists = async () => {
    const res = await fetch("/api/lists", { headers: { Authorization: `Bearer ${process.env.NEXT_PUBLIC_SCOUT_API_KEY || ""}` } });
    if (res.ok) setLists(await res.json());
  };

  const fetchListDetail = async (listId: string) => {
    const res = await fetch(`/api/lists?id=${listId}`, { headers: { Authorization: `Bearer ${process.env.NEXT_PUBLIC_SCOUT_API_KEY || ""}` } });
    if (res.ok) setActiveList(await res.json());
  };

  const createListAndSave = async () => {
    if (!newListName.trim() || selectedIds.size === 0) return;
    const res = await api("/api/lists", { action: "create", name: newListName.trim() });
    if (res.id) {
      await api("/api/lists", { action: "add", listId: res.id, advisorIds: Array.from(selectedIds) });
      setShowSaveModal(false);
      setNewListName("");
      setSelectedIds(new Set());
      fetchLists();
    }
  };

  const saveToExistingList = async (listId: string) => {
    if (selectedIds.size === 0) return;
    await api("/api/lists", { action: "add", listId, advisorIds: Array.from(selectedIds) });
    setShowSaveModal(false);
    setSelectedIds(new Set());
    fetchLists();
  };

  const removeFromList = async (listId: string, advisorId: string) => {
    await api("/api/lists", { action: "remove", listId, advisorId });
    if (activeList?.id === listId) fetchListDetail(listId);
  };

  useEffect(() => { fetchLists(); }, []);

  const toggleState = (s: StateOption): void => setSelStates((p) => p.includes(s.c) ? p.filter((x) => x !== s.c) : [...p, s.c]);
  const toggleCity = (c: CityOption): void => setSelCity((prev) => prev && prev.name === c.name ? null : c);

  const api = async (path: string, body: Record<string, unknown>): Promise<any> => {
    const res = await fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.NEXT_PUBLIC_SCOUT_API_KEY || ""}`,
      },
      body: JSON.stringify(body),
    });
    if (res.status === 429) {
      const data = await res.json();
      alert(`Rate limited: ${data.error || "Too many requests. Check /api/usage for details."}`);
      return { rateLimited: true };
    }
    if (res.status === 401) {
      alert("Unauthorized. Check SCOUT_API_KEY configuration.");
      return { error: "Unauthorized" };
    }
    return res.json();
  };

  const runSearch = async () => {
    setLoading(true); setView("results");
    const result = await api("/api/search", {
      states: selStates.length ? selStates : selCity ? [selCity.st] : ["GA"],
      centerCity: selCity?.name, centerLat: useRadius ? selCity?.lat : null, centerLng: useRadius ? selCity?.lng : null,
      radiusMiles: useRadius ? radius : null,
    });
    setAdvisors(result.advisors || []);
    setSearchId(result.searchId);
    setLoading(false);
  };

  const doAction = async (advisorId, action) => {
    setProcessingIds((p) => ({ ...p, [`${action}-${advisorId}`]: true }));
    const result = await api(`/api/${action}`, { advisorId });
    // Refresh advisor in list
    if (result.success !== false) {
      const res = await fetch(`/api/advisor?id=${advisorId}`);
      const updated = await res.json();
      setAdvisors((p) => p.map((a) => a.id === advisorId ? updated : a).filter((a) => !a.hidden));
    }
    setProcessingIds((p) => { const n = { ...p }; delete n[`${action}-${advisorId}`]; return n; });
  };

  const batchScore = async () => {
    for (const a of advisors.filter((a) => a.ai_score === null)) {
      await doAction(a.id, "ai-score");
      await new Promise((r) => setTimeout(r, 300));
    }
  };
  // No batchDeep — Opus is expensive ($0.02/call) and should only run one lead at a time via the OPUS button on each card

  const getScore = (a: Advisor): number => a.ai_score ?? a.kw_pre_score ?? 0;
  const filtered = (() => {
    let l = advisors.filter((a) => !a.hidden);
    if (filterTier === "high") l = l.filter((a) => getScore(a) >= 60);
    else if (filterTier === "med") l = l.filter((a) => { const s = getScore(a); return s >= 35 && s < 60; });
    else if (filterTier === "low") l = l.filter((a) => getScore(a) < 35);
    if (filterReg !== "all") l = l.filter((a) => a.reg_type === filterReg);
    if (sortBy === "score") l.sort((a, b) => getScore(b) - getScore(a));
    else if (sortBy === "distance") l.sort((a, b) => (a.distance_miles || 999) - (b.distance_miles || 999));
    else if (sortBy === "client_size") l.sort((a, b) => (b.avg_client_size || 0) - (a.avg_client_size || 0));
    else if (sortBy === "aum") l.sort((a, b) => (b.aum_millions || 0) - (a.aum_millions || 0));
    else if (sortBy === "firm_size") l.sort((a, b) => (a.reps_at_firm || 999) - (b.reps_at_firm || 999));
    else if (sortBy === "name") l.sort((a, b) => a.name.localeCompare(b.name));
    return l;
  })();

  const stats = advisors.length ? {
    t: advisors.filter((a) => !a.hidden).length, h: advisors.filter((a) => !a.hidden && getScore(a) >= 60).length,
    m: advisors.filter((a) => !a.hidden && getScore(a) >= 35 && getScore(a) < 60).length,
    l: advisors.filter((a) => !a.hidden && getScore(a) < 35).length,
    ai: advisors.filter((a) => a.ai_score !== null).length, dp: advisors.filter((a) => a.opus_analysis).length,
  } : null;

  const exportCSV = () => {
    const h = ["Name","Firm","Reps","RegType","City","State","CRD","AUM_M","Avg_Client","Certs","AI_Score","Verdict","Confidence","Reasoning","Outreach","Website","BrokerCheck","LinkedIn"];
    const rows = filtered.map((a) => [a.name, a.firm_name, a.reps_at_firm, a.reg_type, a.city, a.state, a.crd_number, a.aum_millions, a.avg_client_size, (a.certifications || []).join(";"), a.ai_score || a.kw_pre_score, a.ai_verdict, a.ai_confidence, a.ai_reasoning, a.ai_outreach, a.website_url, `https://brokercheck.finra.org/individual/summary/${a.crd_number}`, `https://linkedin.com/search/results/people/?keywords=${encodeURIComponent(a.name + " " + a.firm_name)}`]);
    const csv = [h, ...rows].map((r) => r.map((c) => `"${c || ""}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" }); const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: `advisor-scout-${Date.now()}.csv` }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="px-6 py-3.5 border-b border-[#1f2937] flex justify-between items-center bg-[#111827]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#0c4a6e] to-[#312e81] border border-[#38bdf8]/15 flex items-center justify-center text-[#38bdf8] text-base">◎</div>
          <div>
            <span className="text-[17px] font-black text-[#f8fafc]">Advisor Scout</span>
            <span className="text-[9px] text-[#94a3b8] tracking-[3px] font-mono font-semibold ml-2.5">LIVE · SONNET + OPUS</span>
          </div>
        </div>
        {view === "results" && (
          <div className="flex gap-1.5">
            {selectedIds.size > 0 && (
              <button onClick={() => setShowSaveModal(true)} className="px-3 py-1.5 rounded-md text-[10px] font-bold font-mono border border-[#f59e0b]/40 text-[#f59e0b] bg-[#111827] hover:border-[#f59e0b]/70 transition-colors">
                ★ SAVE {selectedIds.size} TO LIST
              </button>
            )}
            <button onClick={batchScore} className="px-3 py-1.5 rounded-md text-[10px] font-bold font-mono border border-[#38bdf8]/25 text-[#38bdf8] bg-[#111827] hover:border-[#38bdf8]/50 transition-colors">◈ SONNET ALL</button>
            <button onClick={exportCSV} className="px-3 py-1.5 rounded-md text-[10px] font-bold font-mono border border-[#4ade80]/25 text-[#4ade80] bg-[#111827] hover:border-[#4ade80]/50 transition-colors">↓ CSV</button>
            <button onClick={() => { setView("lists"); fetchLists(); }} className="px-3 py-1.5 rounded-md text-[10px] font-bold font-mono border border-[#f59e0b]/25 text-[#f59e0b] bg-[#111827] hover:border-[#f59e0b]/50 transition-colors">★ LISTS</button>
            <button onClick={() => { setView("search"); setAdvisors([]); setSelectedIds(new Set()); }} className="px-3 py-1.5 rounded-md text-[10px] font-mono text-[#e2e8f0] border border-[#334155] hover:border-[#475569] transition-colors">← NEW</button>
          </div>
        )}
        {view === "lists" && (
          <div className="flex gap-1.5">
            <button onClick={() => setView(advisors.length ? "results" : "search")} className="px-3 py-1.5 rounded-md text-[10px] font-mono text-[#e2e8f0] border border-[#334155] hover:border-[#475569] transition-colors">← BACK</button>
          </div>
        )}
      </div>

      {/* Search */}
      {view === "search" && (
        <div className="max-w-[700px] mx-auto mt-12 px-5 animate-fadeUp">
          <div className="text-center mb-9">
            <h1 className="text-[34px] font-black text-[#f8fafc] leading-tight mb-2.5">Find reps who <span className="text-[#38bdf8]">actually sell alts</span></h1>
            <p className="text-[#e2e8f0] text-sm max-w-[480px] mx-auto leading-relaxed">Live SEC IAPD + FINRA BrokerCheck data · Sonnet batch scoring · Opus deep analysis per lead</p>
          </div>

          <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-5 mb-3.5">
            <div className="text-[#e2e8f0] text-[10px] tracking-[2.5px] font-mono font-bold mb-2.5">STATES</div>
            <SearchInput items={STATES} selected={selStates.map((c) => STATES.find((s) => s.c === c)).filter(Boolean)}
              onToggle={toggleState} placeholder="Search states... e.g. Georgia, Texas"
              labelFn={(s) => `${s.n} (${s.c})`} matchFn={(s, q) => s.n.toLowerCase().includes(q) || s.c.toLowerCase().includes(q)} />
          </div>

          <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-5 mb-3.5">
            <div className="flex items-center gap-2.5 mb-2.5">
              <span className="text-[#e2e8f0] text-[10px] tracking-[2.5px] font-mono font-bold">PROXIMITY</span>
              <button onClick={() => setUseRadius(!useRadius)}
                className={`px-3 py-1 rounded text-[10px] font-mono font-bold ${useRadius ? "bg-[#0c4a6e] border-[#38bdf8]/30 text-[#38bdf8]" : "bg-[#1f2937] border-[#334155] text-[#94a3b8]"} border`}>
                {useRadius ? "ON" : "OFF"}
              </button>
            </div>
            {useRadius && (
              <>
                <SearchInput items={CITIES} selected={selCity ? [selCity] : []}
                  onToggle={toggleCity} placeholder="Search city... e.g. Atlanta, Buckhead, Scottsdale"
                  labelFn={(c) => `${c.name}, ${c.st}`} matchFn={(c, q) => c.name.toLowerCase().includes(q) || c.st.toLowerCase().includes(q)} multi={false} />
                <div className="flex gap-1.5 mt-2.5 items-center">
                  <span className="text-[#e2e8f0] text-[10px] font-mono font-semibold">RADIUS:</span>
                  {[25, 50, 100, 150, 250].map((r) => (
                    <button key={r} onClick={() => setRadius(r)}
                      className={`px-2.5 py-1.5 rounded text-xs font-mono font-bold ${radius === r ? "bg-[#0c4a6e] border-[#38bdf8]/30 text-[#38bdf8]" : "bg-[#0f172a] border-[#334155] text-[#e2e8f0]"} border`}>
                      {r}mi
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button onClick={runSearch} disabled={!selStates.length && !selCity}
            className={`w-full py-4 rounded-xl text-[15px] font-extrabold tracking-wide ${selStates.length || selCity ? "bg-gradient-to-r from-[#0369a1] to-[#6d28d9] text-[#f8fafc] cursor-pointer hover:opacity-90" : "bg-[#1e293b] text-[#64748b] cursor-not-allowed"} transition-opacity`}>
            SEARCH{selStates.length ? ` ${selStates.length} STATE${selStates.length > 1 ? "S" : ""}` : ""}{useRadius && selCity ? ` · ${radius}mi from ${selCity.name}` : ""}
          </button>
        </div>
      )}

      {/* Results */}
      {view === "results" && (
        <div className="px-6 py-4 animate-fadeUp">
          {loading ? (
            <div className="text-center py-20">
              <div className="w-[52px] h-[52px] mx-auto mb-5 rounded-xl bg-[#111827] border border-[#1f2937] relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#38bdf8]/10 to-transparent animate-scan" />
                <div className="absolute inset-0 flex items-center justify-center text-xl text-[#38bdf8] animate-pulse-slow">◎</div>
              </div>
              <div className="text-[#38bdf8] text-xs font-mono tracking-[3px] font-bold">QUERYING LIVE DATA</div>
              <p className="text-[#e2e8f0] text-xs mt-2">SEC IAPD + FINRA BrokerCheck + Pre-filtering non-alt advisors</p>
            </div>
          ) : (
            <>
              {stats && (
                <div className="grid grid-cols-6 gap-2 mb-4">
                  {[{ l: "SHOWING", v: stats.t, c: "#f8fafc" }, { l: "HIGH 60+", v: stats.h, c: "#4ade80" }, { l: "MED 35-59", v: stats.m, c: "#fde047" }, { l: "LOW <35", v: stats.l, c: "#cbd5e1" }, { l: "AI SCORED", v: stats.ai, c: "#38bdf8" }, { l: "OPUS DEEP", v: stats.dp, c: "#a78bfa" }].map((s, i) => (
                    <div key={i} className="bg-[#111827] border border-[#1f2937] rounded-lg px-2 py-3 text-center">
                      <div className="font-mono font-black text-xl" style={{ color: s.c }}>{s.v}</div>
                      <div className="text-[#94a3b8] text-[7px] tracking-widest font-mono font-bold mt-0.5">{s.l}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-between items-center mb-3 px-3.5 py-2.5 bg-[#111827] border border-[#1f2937] rounded-lg">
                <div className="flex gap-1">
                  {["all", "high", "med", "low"].map((f) => (
                    <button key={f} onClick={() => setFilterTier(f)}
                      className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold tracking-wide ${filterTier === f ? "bg-[#1e293b] border-[#475569] text-[#f8fafc]" : "text-[#94a3b8] border-transparent"} border`}>
                      {f.toUpperCase()}
                    </button>
                  ))}
                  <div className="w-px bg-[#334155] mx-1" />
                  {["all", "RIA", "BD", "Hybrid"].map((f) => (
                    <button key={f} onClick={() => setFilterReg(f)}
                      className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold tracking-wide ${filterReg === f ? "bg-[#1e293b] border-[#475569] text-[#f8fafc]" : "text-[#94a3b8] border-transparent"} border`}>
                      {f}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 items-center">
                  <span className="text-[#cbd5e1] text-[9px] tracking-widest font-mono font-bold">SORT</span>
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
                    className="bg-[#0f172a] border border-[#334155] rounded px-2 py-1 text-[#f8fafc] text-[10px] font-mono">
                    <option value="score">SCORE</option>
                    <option value="distance">DISTANCE</option>
                    <option value="client_size">CLIENT SIZE</option>
                    <option value="aum">AUM</option>
                    <option value="firm_size">FIRM SIZE ↑</option>
                    <option value="name">NAME</option>
                  </select>
                </div>
              </div>

              <p className="text-[#94a3b8] text-[11px] font-mono mb-2">
                {filtered.length} advisors shown (non-alt advisors pre-filtered)
              </p>

              {/* Select bar */}
              <div className="flex items-center gap-2 mb-2 px-2">
                <button onClick={selectedIds.size === filtered.length ? selectNone : selectAll}
                  className="px-2.5 py-1 rounded text-[10px] font-mono font-bold text-[#e2e8f0] border border-[#334155] hover:border-[#475569]">
                  {selectedIds.size === filtered.length && filtered.length > 0 ? "☑ DESELECT ALL" : "☐ SELECT ALL"}
                </button>
                {selectedIds.size > 0 && (
                  <>
                    <span className="text-[#f59e0b] text-[10px] font-mono font-bold">{selectedIds.size} selected</span>
                    <button onClick={() => setShowSaveModal(true)}
                      className="px-2.5 py-1 rounded text-[10px] font-mono font-bold text-[#f59e0b] border border-[#f59e0b]/30 hover:border-[#f59e0b]/60">
                      ★ SAVE TO LIST
                    </button>
                  </>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button onClick={() => setGroupByFirm(!groupByFirm)}
                    className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold border ${groupByFirm ? "text-[#38bdf8] border-[#38bdf8]/30 bg-[#0c4a6e]/20" : "text-[#94a3b8] border-[#334155]"}`}>
                    {groupByFirm ? "◉ GROUPED BY FIRM" : "○ GROUP BY FIRM"}
                  </button>
                </div>
              </div>

              {/* Results — grouped or flat */}
              {groupByFirm ? (
                // Group by firm
                Object.entries(
                  filtered.reduce((acc: Record<string, Advisor[]>, a) => {
                    const firm = a.firm_name || "Unknown Firm";
                    (acc[firm] = acc[firm] || []).push(a);
                    return acc;
                  }, {})
                ).sort(([, a], [, b]) => b.length - a.length).map(([firmName, firmAdvisors]) => (
                  <div key={firmName} className="mb-4">
                    <div className="flex items-center gap-2 px-3 py-2 bg-[#0f172a] border border-[#1f2937] rounded-t-lg">
                      <button onClick={() => {
                        const ids = firmAdvisors.map(a => a.id).filter(Boolean) as string[];
                        const allSelected = ids.every(id => selectedIds.has(id));
                        setSelectedIds(prev => {
                          const next = new Set(prev);
                          ids.forEach(id => allSelected ? next.delete(id) : next.add(id));
                          return next;
                        });
                      }} className="text-[#94a3b8] hover:text-[#f8fafc] text-sm">
                        {firmAdvisors.every(a => a.id && selectedIds.has(a.id)) ? "☑" : "☐"}
                      </button>
                      <span className="text-[#f8fafc] text-sm font-bold">{firmName}</span>
                      <span className="text-[#94a3b8] text-[10px] font-mono">{firmAdvisors.length} rep{firmAdvisors.length > 1 ? "s" : ""}</span>
                      {firmAdvisors[0]?.firm_crd && (
                        <span className="text-[#475569] text-[9px] font-mono">CRD {firmAdvisors[0].firm_crd}</span>
                      )}
                    </div>
                    {firmAdvisors.map(a => (
                      <div key={a.id} className="flex items-start gap-2 border-x border-b border-[#1f2937] last:rounded-b-lg">
                        <div className="flex items-center px-2 pt-3">
                          <button onClick={() => a.id && toggleSelect(a.id)} className="text-lg hover:text-[#f8fafc] text-[#94a3b8]">
                            {a.id && selectedIds.has(a.id) ? "☑" : "☐"}
                          </button>
                        </div>
                        <div className="flex-1">
                          <AdvisorCard a={a}
                            onScore={(id) => doAction(id, "ai-score")} onDeep={(id) => doAction(id, "ai-deep")} onScrape={(id) => doAction(id, "scrape")}
                            scoring={!!processingIds[`ai-score-${a.id}`]} analyzing={!!processingIds[`ai-deep-${a.id}`]} scraping={!!processingIds[`scrape-${a.id}`]} />
                        </div>
                      </div>
                    ))}
                  </div>
                ))
              ) : (
                // Flat list with checkboxes
                filtered.map((a) => (
                  <div key={a.id} className="flex items-start gap-2">
                    <div className="flex items-center pt-3 pl-1">
                      <button onClick={() => a.id && toggleSelect(a.id)} className="text-lg hover:text-[#f8fafc] text-[#94a3b8]">
                        {a.id && selectedIds.has(a.id) ? "☑" : "☐"}
                      </button>
                    </div>
                    <div className="flex-1">
                      <AdvisorCard a={a}
                        onScore={(id) => doAction(id, "ai-score")} onDeep={(id) => doAction(id, "ai-deep")} onScrape={(id) => doAction(id, "scrape")}
                        scoring={!!processingIds[`ai-score-${a.id}`]} analyzing={!!processingIds[`ai-deep-${a.id}`]} scraping={!!processingIds[`scrape-${a.id}`]} />
                    </div>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      )}

      {/* Lists Tab */}
      {view === "lists" && (
        <div className="px-6 py-4 animate-fadeUp max-w-[900px] mx-auto">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-black text-[#f8fafc]">Saved Lists</h2>
            <button onClick={() => { setNewListName(""); setSelectedIds(new Set()); setShowSaveModal(true); }}
              className="px-4 py-2 rounded-lg text-xs font-bold font-mono border border-[#f59e0b]/30 text-[#f59e0b] hover:border-[#f59e0b]/60">+ NEW LIST</button>
          </div>
          {!activeList ? (
            lists.length === 0 ? (
              <div className="text-center py-16">
                <div className="text-3xl mb-3 text-[#f59e0b]">★</div>
                <p className="text-[#94a3b8] text-sm">No saved lists yet</p>
                <p className="text-[#64748b] text-xs mt-1">Search for advisors, check the boxes, and hit Save to List</p>
              </div>
            ) : (
              <div className="space-y-2">
                {lists.map((list: any) => (
                  <div key={list.id} onClick={() => fetchListDetail(list.id)} className="bg-[#111827] border border-[#1f2937] rounded-lg px-5 py-4 cursor-pointer hover:border-[#334155] transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: list.color || "#38bdf8" }} />
                        <span className="text-[#f8fafc] font-bold">{list.name}</span>
                      </div>
                      <div className="text-[#f8fafc] font-mono font-bold">{list.list_items?.[0]?.count || 0} <span className="text-[#64748b] text-[9px]">leads</span></div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div>
              <button onClick={() => setActiveList(null)} className="text-[#94a3b8] text-xs font-mono mb-4 hover:text-[#f8fafc]">← All Lists</button>
              <h3 className="text-lg font-bold text-[#f8fafc] mb-4">{activeList.name} <span className="text-[#94a3b8] text-xs font-mono ml-2">{activeList.items?.length || 0} leads</span></h3>
              {(activeList.items || []).length === 0 ? (
                <p className="text-[#64748b] text-sm py-8 text-center">This list is empty</p>
              ) : (
                Object.entries(
                  (activeList.items || []).reduce((acc: Record<string, any[]>, item: any) => {
                    const firm = item.advisor_snapshot?.firm || "Unknown";
                    (acc[firm] = acc[firm] || []).push(item); return acc;
                  }, {})
                ).sort(([, a]: any, [, b]: any) => b.length - a.length).map(([firm, items]: [string, any[]]) => (
                  <div key={firm} className="mb-3">
                    <div className="px-3 py-2 bg-[#0f172a] border border-[#1f2937] rounded-t-lg">
                      <span className="text-[#e2e8f0] text-sm font-bold">{firm}</span>
                      <span className="text-[#64748b] text-[10px] font-mono ml-2">{items.length} rep{items.length > 1 ? "s" : ""}</span>
                    </div>
                    {items.map((item: any) => {
                      const s = item.advisor_snapshot || {};
                      const sc = (s.score||0)>=60?"#4ade80":(s.score||0)>=35?"#fde047":"#cbd5e1";
                      return (
                        <div key={item.id} className="flex items-center gap-3 px-4 py-3 border-x border-b border-[#1f2937] last:rounded-b-lg bg-[#111827]">
                          <div className="font-mono font-bold text-sm" style={{color:sc}}>{s.score||0}</div>
                          <div className="flex-1">
                            <span className="text-[#f8fafc] text-sm font-semibold">{s.name}</span>
                            {s.reg && <span className={`text-[10px] font-mono font-bold ml-2 ${s.reg==="Hybrid"?"text-[#f59e0b]":s.reg==="BD"?"text-[#38bdf8]":"text-[#a78bfa]"}`}>{s.reg}</span>}
                            <div className="text-[#94a3b8] text-xs">{s.city&&`${s.city}, ${s.state}`}{s.crd&&<span className="text-[#475569] ml-2">CRD {s.crd}</span>}</div>
                          </div>
                          <button onClick={()=>removeFromList(activeList.id,item.advisor_id)} className="text-[#475569] hover:text-[#ef4444] text-xs px-2">✕</button>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Save to List Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={()=>setShowSaveModal(false)}>
          <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-6 w-[420px]" onClick={e=>e.stopPropagation()}>
            <h3 className="text-[#f8fafc] font-bold text-lg mb-4">{selectedIds.size>0?`Save ${selectedIds.size} lead${selectedIds.size>1?"s":""}`:"Create new list"}</h3>
            {lists.length>0&&selectedIds.size>0&&(
              <div className="mb-4">
                <div className="text-[#94a3b8] text-[10px] font-mono font-bold mb-2">ADD TO EXISTING LIST</div>
                {lists.map((l:any)=>(
                  <button key={l.id} onClick={()=>saveToExistingList(l.id)}
                    className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#0f172a] border border-[#1f2937] hover:border-[#334155] text-left mb-1">
                    <div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor:l.color||"#38bdf8"}}/>
                    <span className="text-[#e2e8f0] text-sm">{l.name}</span>
                    <span className="text-[#475569] text-[10px] font-mono ml-auto">{l.list_items?.[0]?.count||0}</span>
                  </button>
                ))}
                <div className="border-t border-[#1f2937] my-3"/>
              </div>
            )}
            <div className="text-[#94a3b8] text-[10px] font-mono font-bold mb-2">CREATE NEW LIST</div>
            <input value={newListName} onChange={e=>setNewListName(e.target.value)} placeholder="List name..."
              className="w-full px-3 py-2.5 rounded-lg bg-[#0f172a] border border-[#1f2937] text-[#f8fafc] text-sm font-mono placeholder:text-[#475569] focus:outline-none focus:border-[#38bdf8]/40 mb-3"/>
            <div className="flex gap-2">
              <button onClick={createListAndSave} disabled={!newListName.trim()}
                className={`flex-1 py-2.5 rounded-lg text-sm font-bold ${newListName.trim()?"bg-[#f59e0b] text-[#0f172a]":"bg-[#1e293b] text-[#475569] cursor-not-allowed"}`}>
                {selectedIds.size>0?"CREATE & SAVE":"CREATE LIST"}
              </button>
              <button onClick={()=>setShowSaveModal(false)} className="px-4 py-2.5 rounded-lg text-sm text-[#94a3b8] border border-[#334155]">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
