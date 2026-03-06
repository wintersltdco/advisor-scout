import type { Advisor } from "@/lib/types";
import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase";
import { masterSearch, checkSalesComp } from "@/lib/sec-unified";
import { searchIAPDDirect } from "@/lib/sec-api";
import { searchBrokerCheck } from "@/lib/finra-api";
import { shouldIncludeAdvisor } from "@/lib/ai-engine";
import { validateRequest, safeError, validateStates, sanitizeCity, validateCoordinate } from "@/lib/auth";
import { checkRateLimit, recordUsage } from "@/lib/rate-limiter";

export const maxDuration = 60;

export async function POST(request: Request) {
  // Auth check
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  // Rate limit check for the overall search
  const secLimit = await checkRateLimit("sec-api-adv");
  if (!secLimit.allowed) {
    return NextResponse.json({ error: secLimit.reason, rateLimited: true }, { status: 429 });
  }

  try {
    const body = await request.json();

    // Input validation
    const states = validateStates(body.states);
    if (!states) return NextResponse.json({ error: "Valid states array required" }, { status: 400 });
    const centerCity = sanitizeCity(body.centerCity);
    const centerLat = validateCoordinate(body.centerLat);
    const centerLng = validateCoordinate(body.centerLng);
    const radiusMiles = typeof body.radiusMiles === "number" && body.radiusMiles > 0 && body.radiusMiles <= 500
      ? body.radiusMiles : null;
    // Registration type drill-down: "RIA", "BD", "Hybrid", or "all"
    const regTypeFilter = ["RIA", "BD", "Hybrid"].includes(body.regType) ? body.regType : null;
    // Multi-firm filter: search within specific firms by name or CRD
    const firmFilters: string[] = Array.isArray(body.firms)
      ? body.firms.filter((f: unknown) => typeof f === "string").map((f: string) => f.trim()).slice(0, 20)
      : [];
    // Advisor name search
    const advisorNameQuery = typeof body.advisorName === "string" ? body.advisorName.trim().slice(0, 100) : null;
    // BD name filter (search reps at specific broker-dealers)
    const bdFilter = typeof body.bdName === "string" ? body.bdName.trim().slice(0, 100) : null;

    const supabase = getSupabaseServer();
    const { data: search, error: searchErr } = await supabase
      .from("searches")
      .insert({ states, center_city: centerCity, center_lat: centerLat, center_lng: centerLng, radius_miles: radiusMiles })
      .select().single();
    if (searchErr) throw searchErr;

    let allAdvisors: any[] = [];
    let salesCompMap = new Map();
    let dataSource = "free";

    // SEC API path
    const secKey = process.env.SEC_API_KEY;
    console.log(`SEC_API_KEY present: ${!!secKey}, length: ${secKey?.length || 0}`);

    if (secKey) {
      dataSource = "sec-api";
      try {
        console.log("Starting masterSearch with SEC API...");
        const secResults = await masterSearch({ states, city: centerCity || undefined });
        await recordUsage("sec-api-adv", 1);
        salesCompMap = secResults.salesCompMap;
        console.log(`masterSearch returned: ${secResults.firms.length} firms, ${secResults.individuals.length} individuals, ${secResults.salesCompMap.size} sales comp CRDs`);

        for (const ind of (secResults.individuals || [])) {
          const firm: any = ind.firmData || {};
          const salesComp = checkSalesComp(salesCompMap, ind.crd, firm.firmCRD);
          const exams = (ind.exams || []).map((e: any) => e.toString());
          const has7 = exams.some((e: string) => ["7", "S7"].some(x => e.includes(x)));
          const has65 = exams.some((e: string) => ["65", "66", "S65", "S66"].some(x => e.includes(x)));
          const regType = has7 && has65 ? "Hybrid" : has7 ? "BD" : has65 ? "RIA" : "Unknown";

          allAdvisors.push({
            search_id: search.id, name: ind.name, crd_number: ind.crd,
            firm_name: firm.firmName, firm_crd: firm.firmCRD, reg_type: regType,
            reps_at_firm: firm.repsAtFirm, firm_adv_alts: firm.hasAltBrochures || firm.hasPrivateFunds || false,
            firm_focus: firm.altBrochures?.join(", ") || null, state: firm.state,
            city: firm.city || centerCity, aum_millions: firm.aum, avg_client_size: firm.avgClientSize,
            certifications: ind.designations || [], website_url: firm.website,
            scraped_data: salesComp ? { formD: salesComp } : null,
            scrape_status: salesComp ? "done" : "pending",
            kw_pre_score: salesComp ? (salesComp.matchType === "individual" ? 95 : 80) : quickKW({
              firm_adv_alts: firm.hasAltBrochures || firm.hasPrivateFunds,
              reps_at_firm: firm.repsAtFirm, avg_client_size: firm.avgClientSize,
              certifications: ind.designations, bio: "", firm_focus: firm.altBrochures?.join(" "),
            }),
            ai_signals: salesComp ? [
              { label: salesComp.summary, strength: "strong" },
              ...salesComp.sponsors.slice(0, 3).map((s: string) => ({ label: `Sold: ${s}`, strength: "strong" as const })),
              { label: salesComp.matchType === "individual" ? "Individual CRD in Form D" : "Firm BD CRD in Form D", strength: salesComp.matchType === "individual" ? "strong" as const : "moderate" as const },
            ] : null,
          });
        }

        for (const firm of secResults.firms.filter((f: any) => f.isFormDIssuer)) {
          if (!allAdvisors.some((a: any) => a.firm_crd === firm.firmCRD)) {
            allAdvisors.push({
              search_id: search.id, name: firm.firmName + " (Firm)", firm_name: firm.firmName,
              firm_crd: firm.firmCRD, reg_type: firm.compensation === "Hybrid" ? "Hybrid" : "RIA",
              reps_at_firm: firm.repsAtFirm, firm_adv_alts: true, firm_focus: firm.altBrochures?.join(", "),
              state: firm.state, city: firm.city, aum_millions: firm.aum, avg_client_size: firm.avgClientSize,
              website_url: firm.website, scraped_data: { formDIssuer: firm.formDIssuerData },
              scrape_status: "done", kw_pre_score: 90,
              ai_signals: [{ label: firm.formDIssuerData?.summary || "Form D issuer", strength: "strong" }, { label: "Runs own private fund(s)", strength: "strong" }],
            });
          }
        }
      } catch (err: any) {
        console.error("SEC API failed, falling back:", err.message, err.stack?.slice(0, 300));
        dataSource = "free-fallback";
      }
    } else {
      console.log("No SEC_API_KEY found, using free path");
    }

    // Free fallback
    console.log(`After SEC path: ${allAdvisors.length} advisors, dataSource=${dataSource}`);
    if (allAdvisors.length === 0) {
      if (dataSource !== "free-fallback") dataSource = "free";
      for (const state of states) {
        try {
          const firms = await searchIAPDDirect({ state, city: centerCity || undefined });
          for (const firm of firms) {
            allAdvisors.push({
              search_id: search.id, name: firm.firmName + " (Firm)", firm_name: firm.firmName,
              firm_crd: firm.firmCRD, state: firm.state, city: firm.city, reg_type: "Unknown", kw_pre_score: 0,
            });
          }
          await pause(300);
        } catch (err) { console.error(`IAPD error ${state}:`, err); }
      }
    }

    // BrokerCheck + State RIAs
    const seen = new Set(allAdvisors.map((a: any) => a.crd_number).filter(Boolean));
    for (const state of states) {
      try {
        const { hits } = await searchBrokerCheck({ query: "financial advisor", state, city: centerCity || undefined, radius: radiusMiles || 50, limit: 500 });
        for (const ind of hits) {
          if (seen.has(ind.crd)) continue;
          seen.add(ind.crd);
          const salesComp = salesCompMap.size > 0 ? checkSalesComp(salesCompMap, ind.crd, ind.firmCRD) : null;
          allAdvisors.push({
            search_id: search.id, name: ind.name, crd_number: ind.crd,
            firm_name: ind.firmName, firm_crd: ind.firmCRD, reg_type: ind.regType,
            state: ind.branchState, city: ind.branchCity, certifications: ind.designations,
            years_experience: ind.yearsExperience,
            scraped_data: salesComp ? { formD: salesComp } : null,
            scrape_status: salesComp ? "done" : "pending", kw_pre_score: salesComp ? 90 : 0,
            ai_signals: salesComp ? [{ label: salesComp.summary, strength: "strong" }] : null,
          });
        }
        await pause(300);
      } catch (err) { console.error(`BrokerCheck error ${state}:`, err); }

      try {
        const stateRIAs = await searchIAPDDirect({ state, city: centerCity || undefined });
        for (const firm of stateRIAs) {
          if (!firm.firmCRD || seen.has(firm.firmCRD)) continue;
          seen.add(firm.firmCRD);
          allAdvisors.push({
            search_id: search.id, name: firm.firmName, firm_name: firm.firmName,
            firm_crd: firm.firmCRD, state: firm.state, city: firm.city || centerCity, reg_type: "RIA", kw_pre_score: 0,
          });
        }
        await pause(300);
      } catch (err) { console.error(`State RIA error ${state}:`, err); }
    }

    // Pre-filter
    const filtered: any[] = [];
    for (const a of allAdvisors) {
      // Apply registration type drill-down
      if (regTypeFilter && a.reg_type && a.reg_type !== regTypeFilter && a.reg_type !== "Unknown") continue;

      // Apply multi-firm filter (if specified, only show reps at these firms)
      if (firmFilters.length > 0) {
        const matchesFirm = firmFilters.some((f: string) => {
          const fl = f.toLowerCase();
          return (a.firm_name || "").toLowerCase().includes(fl) || (a.firm_crd || "") === f;
        });
        if (!matchesFirm) continue;
      }

      // Apply BD name filter
      if (bdFilter) {
        const bdLow = bdFilter.toLowerCase();
        if (!(a.firm_name || "").toLowerCase().includes(bdLow)) continue;
      }

      // Apply advisor name search
      if (advisorNameQuery) {
        const nameLow = advisorNameQuery.toLowerCase();
        if (!(a.name || "").toLowerCase().includes(nameLow)) continue;
      }

      if (a.scraped_data?.formD || a.scraped_data?.formDIssuer) {
        a.kw_pre_score = Math.max(a.kw_pre_score, 80);
        filtered.push(a);
        continue;
      }

      // On the free path (BrokerCheck/IAPD), we have minimal data about each advisor.
      // Don't pre-filter them out — include everyone and let AI scoring sort them later.
      // Only pre-filter when we have enough data to make a judgment (SEC API path).
      if (dataSource === "free" || dataSource === "free-fallback") {
        a.kw_pre_score = a.kw_pre_score || quickKW(a) || 1; // Ensure non-zero so they show
        filtered.push(a);
      } else if (await shouldIncludeAdvisor(a)) {
        a.kw_pre_score = a.kw_pre_score || quickKW(a);
        filtered.push(a);
      }
    }
    filtered.sort((a: any, b: any) => b.kw_pre_score - a.kw_pre_score);

    // Store in Supabase
    for (let i = 0; i < filtered.length; i += 50) {
      const { error } = await supabase.from("advisors").insert(filtered.slice(i, i + 50));
      if (error) console.error("Insert error:", error.message);
    }
    await supabase.from("searches").update({ total_results: filtered.length }).eq("id", search.id);

    return NextResponse.json({
      searchId: search.id, total: filtered.length, totalRaw: allAdvisors.length,
      confirmedAltSellers: filtered.filter((a: any) => a.scraped_data?.formD).length,
      riaIssuers: filtered.filter((a: any) => a.scraped_data?.formDIssuer).length,
      dataSource, advisors: filtered,
    });
  } catch (err) {
    return safeError(err, "Search");
  }
}

function quickKW(a: Partial<Advisor>): number {
  let s = 0;
  const text = `${a.bio || ""} ${a.firm_focus || ""} ${(a.certifications || []).join(" ")}`.toLowerCase();
  ["1031","dst","alternative","syndication","private placement","opportunity zone","non-traded","reit","private equity","private credit","accredited","interval fund"].forEach(k => { if (text.includes(k)) s += 5; });
  if ((a.reps_at_firm || 99) <= 2 && a.firm_adv_alts) s += 15;
  if ((a.avg_client_size || 0) >= 2000000) s += 10;
  if ((a.certifications || []).some(c => c.toLowerCase().includes("caia"))) s += 8;
  if ((a.certifications || []).some(c => c.toLowerCase().includes("ccim"))) s += 8;
  return Math.min(s, 100);
}

function pause(ms: number): Promise<void> { return new Promise(r => setTimeout(r, ms)); }
