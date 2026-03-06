// ═══════════════════════════════════════════════════════════════
// ADVISOR SCOUT — Architecture & AI Map
// ═══════════════════════════════════════════════════════════════
//
// ┌─────────────────────────────────────────────────────────────┐
// │  DIRECTORY STRUCTURE                                        │
// ├─────────────────────────────────────────────────────────────┤
// │                                                             │
// │  src/                                                       │
// │  ├── app/                   Next.js app router              │
// │  │   ├── page.tsx           Main page (thin orchestrator)   │
// │  │   ├── layout.tsx         Root layout                     │
// │  │   └── api/               API routes (8 endpoints)        │
// │  │       ├── search/        POST - Run advisor search       │
// │  │       ├── ai-score/      POST - Sonnet batch scoring     │
// │  │       ├── ai-deep/       POST - Opus per-lead analysis   │
// │  │       ├── scrape/        POST - Web intelligence         │
// │  │       ├── advisor/       GET/PATCH - CRUD                │
// │  │       ├── export/        GET/POST - CSV/JSON/CRM push    │
// │  │       ├── searches/      GET - List saved searches       │
// │  │       ├── usage/         GET - Rate limit dashboard      │
// │  │       └── embed/         POST - Generate embeddings      │
// │  │                                                          │
// │  ├── components/            UI components (broken out)       │
// │  │   ├── search/            Search form, state/city pickers │
// │  │   ├── results/           Advisor cards, filters, stats   │
// │  │   └── shared/            Score ring, pills, buttons      │
// │  │                                                          │
// │  └── lib/                   Business logic                  │
// │      ├── types.ts           All TypeScript interfaces       │
// │      ├── auth.ts            Authentication & validation     │
// │      │                                                      │
// │      ├── ai/                AI engine (by model)            │
// │      │   ├── sonnet.ts      Batch scoring + web scraping    │
// │      │   ├── opus.ts        Deep per-lead analysis          │
// │      │   ├── gemini.ts      Bulk SEC data + brochures       │
// │      │   └── embeddings.ts  Vector embeddings (Voyage/OAI)  │
// │      │                                                      │
// │      ├── data-sources/      External API integrations       │
// │      │   ├── sec-adv.ts     SEC Form ADV search             │
// │      │   ├── sec-formd.ts   SEC Form D sales comp           │
// │      │   ├── sec-free.ts    Free EDGAR/IAPD endpoints       │
// │      │   ├── finra.ts       FINRA BrokerCheck               │
// │      │   └── apify.ts       Website crawling                │
// │      │                                                      │
// │      ├── scoring/           Intelligence analysis           │
// │      │   ├── keyword.ts     Fast keyword pre-score          │
// │      │   ├── adv-signals.ts ADV allocation/disclosure/fund  │
// │      │   ├── prefilter.ts   Should-include logic            │
// │      │   └── composite.ts   Combined scoring model          │
// │      │                                                      │
// │      └── storage/           Data persistence                │
// │          ├── supabase.ts    Supabase client                 │
// │          ├── vectors.ts     pgvector operations             │
// │          ├── retention.ts   Data lifecycle management       │
// │          ├── crm-bridge.ts  Export + webhook push           │
// │          └── rate-limiter.ts API usage tracking             │
// │                                                             │
// └─────────────────────────────────────────────────────────────┘
//
// ═══════════════════════════════════════════════════════════════
// AI MODEL MAP — What runs at each step
// ═══════════════════════════════════════════════════════════════
//
// STEP 1: SEARCH
// ┌──────────────────────┬─────────────────┬──────────────────┐
// │ Action               │ AI Model        │ Why              │
// ├──────────────────────┼─────────────────┼──────────────────┤
// │ Query SEC Form ADV   │ None            │ API call only    │
// │ Query Form D         │ None            │ API call only    │
// │ Query FINRA          │ None            │ API call only    │
// │ Bulk data processing │ Gemini 2.5 Pro  │ 1M token context │
// │ Brochure analysis    │ Gemini 2.5 Pro  │ Long documents   │
// │ Pre-filter           │ None (rules)    │ No cost          │
// │ Keyword pre-score    │ None (rules)    │ No cost          │
// └──────────────────────┴─────────────────┴──────────────────┘
//
// STEP 2: SCORE (per advisor)
// ┌──────────────────────┬─────────────────┬──────────────────┐
// │ AI Score (batch)     │ Claude Sonnet   │ Fast, $0.003/ea  │
// │ "SONNET" button      │                 │ Good judgment    │
// └──────────────────────┴─────────────────┴──────────────────┘
//
// STEP 3: DEEP ANALYSIS (per lead, on demand)
// ┌──────────────────────┬─────────────────┬──────────────────┐
// │ Deep outreach plan   │ Claude Opus     │ Best accuracy    │
// │ "OPUS" button        │                 │ $0.02/ea         │
// └──────────────────────┴─────────────────┴──────────────────┘
//
// STEP 4: WEB SCRAPING (per advisor)
// ┌──────────────────────┬─────────────────┬──────────────────┐
// │ Website crawl        │ Apify actors    │ Multi-page crawl │
// │ Web discovery        │ Sonnet + search │ Finds websites   │
// │ Content analysis     │ Rule-based      │ Keyword matching │
// │ Re-scoring           │ Claude Sonnet   │ With enriched    │
// └──────────────────────┴─────────────────┴──────────────────┘
//
// STEP 5: VECTOR EMBEDDING (background)
// ┌──────────────────────┬─────────────────┬──────────────────┐
// │ Profile embedding    │ Voyage AI or    │ Similarity search│
// │                      │ OpenAI ada-002  │ across all leads │
// └──────────────────────┴─────────────────┴──────────────────┘
//
// ═══════════════════════════════════════════════════════════════
// DATA RETENTION POLICY
// ═══════════════════════════════════════════════════════════════
//
// All data stored permanently in Supabase PostgreSQL:
// - searches: every search query + parameters
// - advisors: every advisor found, scored, analyzed
// - api_usage: rate limit tracking
// - crm_pushes: log of CRM exports
// - saved_advisors: starred/bookmarked across searches
// - advisor_embeddings: vector representations for similarity
//
// Retention tiers:
// - Active research: full data, all fields, indefinite
// - Archived searches (>90 days): compressed, signals preserved
// - Embeddings: regenerated monthly with latest data
//
// Storage estimates:
// - 1,000 advisors ≈ 5MB (with all signals and analysis)
// - 10,000 advisors ≈ 50MB (well within Supabase free tier 500MB)
// - 100,000 advisors ≈ 500MB (need Supabase Pro $25/mo for 8GB)
//
export {};
