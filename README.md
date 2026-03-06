# Advisor Scout — Alt Investment Prospecting Engine

Live SEC IAPD + FINRA BrokerCheck data, AI-powered scoring (Sonnet for batch, Opus for deep per-lead), web scraping, and intelligent pre-filtering.

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌──────────────┐
│  Next.js UI  │────▶│  API Routes   │────▶│   Supabase   │
│  (React)     │◀────│  (serverless) │◀────│  (Postgres)  │
└─────────────┘     └──────┬───────┘     └──────────────┘
                           │
              ┌────────────┼────────────┐
              ▼            ▼            ▼
        ┌──────────┐ ┌──────────┐ ┌──────────┐
        │ SEC IAPD │ │  FINRA   │ │ Anthropic│
        │ Form ADV │ │BrokerChk │ │ Sonnet + │
        │  API     │ │  API     │ │  Opus    │
        └──────────┘ └──────────┘ └──────────┘
```

## Setup (30 minutes)

### 1. Supabase

1. Go to [supabase.com](https://supabase.com) → New Project
2. Copy your **Project URL**, **anon key**, and **service role key** from Settings → API
3. Open SQL Editor → New Query → paste contents of `supabase-schema.sql` → Run
4. Enable Realtime on the `advisors` table (Database → Publications → check advisors)

### 2. SEC Form ADV API

1. Go to [sec-api.io](https://sec-api.io) → Sign up ($49/mo)
2. Copy your API key from Dashboard

### 3. Anthropic API

1. Go to [console.anthropic.com](https://console.anthropic.com) → API Keys
2. Create a key with access to claude-sonnet-4-20250514 and claude-opus-4-20250514

### 4. Deploy to Vercel

```bash
# Clone and install
git clone https://github.com/YOUR_USER/advisor-scout.git
cd advisor-scout
npm install

# Copy env template
cp .env.example .env.local
# Fill in your keys in .env.local

# Test locally
npm run dev
# Visit http://localhost:3000

# Deploy
vercel

# Set env vars in Vercel dashboard:
# NEXT_PUBLIC_SUPABASE_URL
# NEXT_PUBLIC_SUPABASE_ANON_KEY
# SUPABASE_SERVICE_ROLE_KEY
# ANTHROPIC_API_KEY
# SEC_API_KEY
# APIFY_API_TOKEN (optional)
```

### 5. Push to GitHub

```bash
git init
git add .
git commit -m "Advisor Scout v1"
gh repo create advisor-scout --private --push
```

Vercel will auto-deploy on every push.

## How It Works

### Search Flow
1. User selects states + optional city/radius
2. `/api/search` queries SEC Form ADV API for firms with alt-related ADV filings
3. For each firm, fetches individual reps via SEC API
4. Also queries FINRA BrokerCheck for individuals in the area
5. Deduplicates by CRD number
6. **Pre-filters**: removes advisors with zero alt signals (fee-only passive, annuity-only, group retirement)
7. Quick keyword pre-score for initial sort
8. Stores in Supabase, returns to client

### AI Scoring (Sonnet — batch)
- Click "SONNET" on any advisor or "SONNET ALL" for batch
- Sends full profile to claude-sonnet-4-20250514
- Returns structured JSON: score, verdict, confidence, signals, outreach angle
- Advisors scored "NOT A FIT" with high confidence are auto-hidden

### Deep Analysis (Opus — per lead)
- Click "OPUS" on any AI-scored advisor
- Sends to claude-opus-4-20250514 for deep analysis
- Returns: individual vs firm distinction, product fit, outreach strategy, talking points, competitive intel, risk flags

### Web Scraping
- Click "SCRAPE" to search the web for advisor's website, blogs, news
- Uses Sonnet + web search tool
- Discovered content enriches the profile and triggers re-scoring

## Scoring Model

| Signal | Max Points | Source |
|--------|-----------|--------|
| Individual bio/practice | 40 | SEC ADV, BrokerCheck, website |
| Website & blog content | 18 | Web scrape |
| News & media mentions | 12 | Web scrape |
| Firm ADV × rep count | 12 | SEC ADV (solo=12, 50-rep=1) |
| Average client size | 10 | SEC ADV Item 5F |
| Certifications (CAIA/CCIM) | 8 | BrokerCheck, SEC |

## Cost Estimates

| Service | Monthly Cost |
|---------|-------------|
| SEC API (sec-api.io) | ~$49 |
| Anthropic (Sonnet batch + Opus deep) | ~$10-30 |
| Supabase (Pro) | $25 |
| Vercel (Pro) | $20 |
| **Total** | **~$104-124/mo** |

## Optional: Apify Integration

For bulk FINRA BrokerCheck scraping, set `APIFY_API_TOKEN` in env vars. The app will use the `parseforge~finra-brokercheck-scraper` actor for detailed profile data beyond what the public API returns.

## File Structure

```
src/
├── app/
│   ├── layout.js          # Root layout
│   ├── page.js            # Main UI (search + results)
│   ├── globals.css         # Tailwind + custom styles
│   └── api/
│       ├── search/route.js # Main search endpoint
│       ├── ai-score/route.js # Sonnet scoring
│       ├── ai-deep/route.js  # Opus deep analysis
│       ├── scrape/route.js   # Web scraping
│       └── advisor/route.js  # CRUD operations
└── lib/
    ├── supabase.js         # Supabase client
    ├── sec-api.js          # SEC Form ADV integration
    ├── finra-api.js        # FINRA BrokerCheck integration
    └── ai-engine.js        # Sonnet + Opus AI logic
```
