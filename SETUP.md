# ADVISOR SCOUT — COMPLETE SETUP GUIDE


## STEP 1: SUPABASE DATABASE (10 min)

### 1a. Create the project
1. Open https://supabase.com/dashboard
2. Click the green **"New Project"** button (top right)
3. Fill in:
   - **Organization**: select your org (or create one)
   - **Name**: `advisor-scout`
   - **Database Password**: generate a strong one, SAVE IT
   - **Region**: `US East (N. Virginia)` — closest to SEC/FINRA servers
   - **Pricing Plan**: Free tier is fine (500MB database, 2GB bandwidth)
4. Click **"Create new project"**
5. Wait ~2 minutes for provisioning (you'll see a loading screen)

### 1b. Copy your API keys
1. Once the project is ready, click **"Settings"** in the left sidebar
2. Click **"API"** under Settings
3. You'll see a panel with your keys. Copy these THREE values:
   - **Project URL**: `https://abcdefg.supabase.co` — copy the whole URL
   - **anon / public key**: the long `eyJ...` string under "Project API keys"
   - **service_role / secret key**: click "Reveal" to see it, copy it
4. Paste all three into a text file for now — you'll need them in Step 6

### 1c. Create the database tables
1. In the Supabase dashboard, click **"SQL Editor"** in the left sidebar
2. Click **"New Query"** (top right of the SQL editor)
3. Open the file `supabase-schema.sql` from your Advisor Scout project folder
4. Select ALL the text in that file (Cmd+A) and COPY it
5. PASTE it into the Supabase SQL editor
6. Click the green **"Run"** button (or press Cmd+Enter)
7. You should see: **"Success. No rows returned"** — this is correct
8. To verify: click **"Table Editor"** in the left sidebar
9. You should see these tables:
   - `searches`
   - `advisors`
   - `api_usage`
   - `crm_pushes`
   - `saved_advisors`

### 1d. Disable Row Level Security (for now)
Since this is a private tool, disable RLS for simplicity:
1. Go to **Table Editor**
2. Click on the `advisors` table
3. At the top, you'll see "RLS disabled" or "RLS enabled"
4. If RLS is enabled, click it and toggle it OFF
5. Repeat for `searches`, `api_usage`, `crm_pushes`, `saved_advisors`

(You can add proper RLS policies later when you add auth)


## STEP 2: GITHUB REPOSITORY (5 min)

### 2a. Extract the project files
Open your terminal:
```bash
# Navigate to where you downloaded the tar file
cd ~/Downloads  # or wherever the file is

# Extract
tar xzf advisor-scout.tar.gz
cd advisor-scout

# Install dependencies
npm install
```

### 2b. Create GitHub repo
```bash
# Initialize git
git init
git add .
git commit -m "Advisor Scout v1 — initial deploy"

# Create private GitHub repo and push
# Option A: Using GitHub CLI (if you have it):
gh repo create advisor-scout --private --push

# Option B: Manual
# 1. Go to https://github.com/new
# 2. Name: advisor-scout
# 3. Private: YES
# 4. Don't initialize with README (you already have files)
# 5. Click "Create repository"
# 6. Then run:
git remote add origin https://github.com/YOUR_USERNAME/advisor-scout.git
git branch -M main
git push -u origin main
```


## STEP 3: VERCEL DEPLOYMENT (10 min)

### 3a. Connect GitHub to Vercel
1. Open https://vercel.com/new
2. Click **"Import Git Repository"**
3. If you haven't connected GitHub, click "Add GitHub Account" and authorize
4. Find **"advisor-scout"** in the repo list and click **"Import"**

### 3b. Configure the project
On the "Configure Project" page:
1. **Framework Preset**: Should auto-detect as **Next.js** — if not, select it
2. **Root Directory**: Leave blank (it's the root)
3. **Build Command**: Leave as default (`next build`)
4. **Output Directory**: Leave as default
5. **DO NOT click Deploy yet** — we need to add environment variables first

### 3c. Add environment variables
On the same page, expand **"Environment Variables"** section.
Add each variable one by one:

| Name | Value | Notes |
|------|-------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxx.supabase.co` | From Step 1b |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJ...` | From Step 1b |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...` | From Step 1b (the secret one) |
| `ANTHROPIC_API_KEY` | `sk-ant-...` | From console.anthropic.com |
| `SEC_API_KEY` | your key | From sec-api.io dashboard |
| `GEMINI_API_KEY` | `AIza...` | From aistudio.google.com/apikey |
| `APIFY_API_TOKEN` | `apify_api_...` | From apify.com Settings |

For each one:
1. Type the **Name** in the left box
2. Paste the **Value** in the right box
3. Make sure all three checkboxes are checked (Production, Preview, Development)
4. Click **"Add"**

### 3d. Deploy
1. Click the **"Deploy"** button
2. Wait 1-2 minutes for the build
3. If it succeeds, you'll see a green checkmark and your URL
4. Your URL will be something like: `advisor-scout-xxxxx.vercel.app`
5. Click the URL to open your live app

### 3e. Configure Vercel Pro settings
Since you have Vercel Pro:
1. Go to your project on vercel.com
2. Click **"Settings"** tab
3. Click **"Functions"** in left sidebar
4. Set **"Max Duration"** to **60 seconds** (needed for multi-API searches)
5. Set **"Memory"** to **1024 MB**


## STEP 4: TEST YOUR DEPLOYMENT (5 min)

### 4a. Basic search test
1. Open your Vercel URL
2. Type "Georgia" in the state search → select it
3. Type "Atlanta" in the city search → select it
4. Set radius to 50mi
5. Click **"SEARCH"**
6. You should see results appearing (or a loading screen followed by results)

### 4b. Test AI scoring
1. Click **"SONNET"** on any advisor card
2. Should return a score, verdict, and signals within 5-10 seconds
3. Click **"OPUS"** on a scored advisor for deep analysis

### 4c. Test export
1. Click **"↓ CSV"** button in the header
2. Should download a CSV file with all visible advisors

### 4d. Check rate limits
1. Visit `your-app.vercel.app/api/usage` in your browser
2. Should show current usage counts for each service
3. After a few actions, refresh to see counts increasing

### 4e. Check Supabase
1. Go to your Supabase dashboard → Table Editor
2. Click `advisors` — you should see rows from your search
3. Click `api_usage` — you should see usage tracking entries


## STEP 5: VERIFY RATE LIMITS (2 min)

Default limits protect your budget:

| Service | Daily Cap | Monthly Cap | Daily Budget | Monthly Budget |
|---------|-----------|-------------|-------------|---------------|
| SEC API (ADV) | 20 calls | 90 calls | $0 (free) | $0 (free) |
| SEC API (Form D) | 25 calls | 90 calls | $0 (free) | $0 (free) |
| Sonnet scoring | 200 calls | 3,000 calls | $1.00 | $15.00 |
| Opus deep | 30 calls | 500 calls | $2.00 | $15.00 |
| Sonnet scraping | 100 calls | 1,500 calls | $1.00 | $10.00 |
| Gemini | 40 calls | 800 calls | $0.50 | $5.00 |
| Apify | 30 calls | 500 calls | $1.00 | $10.00 |

**Maximum possible monthly spend with defaults: ~$55**
**Typical monthly spend: ~$15-30**

When a limit is hit, the API returns a 429 error with a message
explaining which limit was reached. The UI will show this to you.

To adjust limits, add env vars in Vercel:
- `SONNET_DAILY_LIMIT=300` (raise Sonnet daily cap)
- `OPUS_MONTHLY_BUDGET=25.00` (raise Opus monthly budget)
- etc.


## STEP 6: CRM INTEGRATION (for later)

### Export endpoints ready now:
- `GET /api/export?searchId=xxx&format=csv` — CSV download
- `GET /api/export?searchId=xxx&format=json` — JSON data
- `GET /api/export?searchId=xxx&format=crm` — CRM-formatted JSON
- `GET /api/searches` — List all saved searches
- `GET /api/usage` — Current rate limit usage

### Webhook push (for Chief of Staff integration):
```
POST /api/export
Body: {
  "searchId": "uuid-of-search",
  "webhookUrl": "https://your-chief-of-staff-app.vercel.app/api/import",
  "minScore": 35,
  "tiers": ["HIGH", "MEDIUM"]
}
```

This pushes all scored advisors meeting the criteria to your CRM
as batches of 25 CRM-formatted contacts. Each contact includes:
- Full identity (name, firm, CRD, registrations)
- Scoring data (AI score, verdict, signals, reasoning)
- Intelligence (outreach strategy, talking points, risk flags)
- Source tracking (search ID, advisor ID, import timestamp)

### To connect Chief of Staff:
1. Build a `/api/import` endpoint in your Chief of Staff app that
   accepts POST requests with `{ contacts: [...], total, batch }`
2. Add the URL as `CRM_WEBHOOK_URL` in Vercel env vars
3. Use the "Push to CRM" button (or the API endpoint) after scoring

### Saved data:
All searches and advisors persist in Supabase. You can:
- Revisit any previous search by ID
- Star/save advisors across searches
- Add notes to individual advisors
- Export any search at any time


## TROUBLESHOOTING

**Build fails on Vercel:**
→ Check the build log for the specific error. Most common: missing env var.

**"SEC API error 401":**
→ Your SEC_API_KEY is wrong. Check sec-api.io dashboard, copy again.

**"Rate limited" errors:**
→ Working as intended. Check `/api/usage` to see what hit the limit.
   Increase limits via env vars if needed.

**Search returns 0 results:**
→ Check Vercel Functions logs: Dashboard → Deployments → Functions tab.
   Look for console.log output showing where the search stopped.

**Sonnet/Opus scoring fails:**
→ Check Anthropic credit balance at console.anthropic.com.
   Check rate limiter isn't blocking: visit `/api/usage`.

**Supabase errors:**
→ Verify schema was applied: check Table Editor for all 5 tables.
   Verify RLS is disabled on all tables.
   Verify service_role key (not anon key) is in SUPABASE_SERVICE_ROLE_KEY.


## WHAT TO DO FIRST

1. Run a search for **Georgia, 50mi from Atlanta**
2. Click **"SONNET ALL"** to batch score
3. Filter by **HIGH** — these are your best leads
4. Click **"OPUS"** on your top 5 for outreach strategies
5. Click **"SCRAPE"** on anyone with a website for deeper intel
6. Export CSV for your pipeline
7. Try **Texas** or **California** for the most Form D sales comp data
8. Check `/api/usage` to monitor your API spend
