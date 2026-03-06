-- ═══════════════════════════════════════════════════════════════
-- ADVISOR SCOUT - Supabase Schema
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New Query)
-- ═══════════════════════════════════════════════════════════════

-- Searches table: stores each search run
CREATE TABLE IF NOT EXISTS searches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  states TEXT[] NOT NULL,
  center_city TEXT,
  center_lat DOUBLE PRECISION,
  center_lng DOUBLE PRECISION,
  radius_miles INTEGER,
  total_results INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Advisors table: core advisor profiles
CREATE TABLE IF NOT EXISTS advisors (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  search_id UUID REFERENCES searches(id) ON DELETE CASCADE,
  
  -- Identity
  name TEXT NOT NULL,
  crd_number TEXT,
  firm_name TEXT,
  firm_crd TEXT,
  
  -- Registration
  reg_type TEXT CHECK (reg_type IN ('RIA', 'BD', 'Hybrid', 'Unknown')),
  reps_at_firm INTEGER,
  firm_adv_alts BOOLEAN DEFAULT FALSE,
  firm_focus TEXT,
  
  -- Location
  state TEXT,
  city TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  distance_miles INTEGER,
  
  -- Profile
  bio TEXT,
  certifications TEXT[],
  aum_millions NUMERIC,
  avg_client_size NUMERIC,
  years_experience INTEGER,
  
  -- Web intel
  website_url TEXT,
  website_content TEXT,
  blog_posts TEXT[],
  news_mentions TEXT[],
  linkedin_url TEXT,
  
  -- Scoring
  kw_pre_score INTEGER DEFAULT 0,
  ai_score INTEGER,
  ai_confidence TEXT,
  ai_verdict TEXT,
  ai_reasoning TEXT,
  ai_signals JSONB DEFAULT '[]'::jsonb,
  ai_outreach TEXT,
  ai_anti_signals TEXT,
  ai_client_note TEXT,
  
  -- ADV Deep Analysis
  adv_alt_allocation_pct NUMERIC,
  adv_allocations JSONB,
  adv_other_description TEXT,
  has_alt_disclosures BOOLEAN DEFAULT FALSE,
  disclosure_summary TEXT,
  is_barred BOOLEAN DEFAULT FALSE,
  private_fund_count INTEGER DEFAULT 0,
  private_fund_type TEXT CHECK (private_fund_type IN ('allocator','competitor','both',NULL)),
  private_fund_summary TEXT,
  form_d_confirmed BOOLEAN DEFAULT FALSE,
  form_d_summary TEXT,
  form_d_offerings JSONB,
  
  -- Deep analysis
  opus_analysis TEXT,
  opus_analyzed_at TIMESTAMPTZ,
  
  -- Scraping
  scrape_status TEXT DEFAULT 'pending' CHECK (scrape_status IN ('pending','running','done','error')),
  scraped_data JSONB,
  scraped_at TIMESTAMPTZ,
  
  -- Meta
  hidden BOOLEAN DEFAULT FALSE,
  starred BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_advisors_search ON advisors(search_id);
CREATE INDEX IF NOT EXISTS idx_advisors_score ON advisors(ai_score DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_advisors_state ON advisors(state);
CREATE INDEX IF NOT EXISTS idx_advisors_reg ON advisors(reg_type);
CREATE INDEX IF NOT EXISTS idx_advisors_crd ON advisors(crd_number);
CREATE INDEX IF NOT EXISTS idx_advisors_hidden ON advisors(hidden);

-- Enable realtime for live updates
ALTER PUBLICATION supabase_realtime ADD TABLE advisors;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER advisors_updated_at
  BEFORE UPDATE ON advisors
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- API Usage tracking (rate limiter)
CREATE TABLE IF NOT EXISTS api_usage (
  service TEXT PRIMARY KEY,
  daily_count INTEGER DEFAULT 0,
  monthly_count INTEGER DEFAULT 0,
  daily_cost NUMERIC DEFAULT 0,
  monthly_cost NUMERIC DEFAULT 0,
  last_reset_day TEXT,
  last_reset_month TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- CRM Push log
CREATE TABLE IF NOT EXISTS crm_pushes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  webhook_url TEXT,
  total_sent INTEGER DEFAULT 0,
  total_failed INTEGER DEFAULT 0,
  errors JSONB,
  pushed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Starred/saved advisors (persists across searches)
CREATE TABLE IF NOT EXISTS saved_advisors (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  advisor_id UUID REFERENCES advisors(id),
  crd_number TEXT,
  name TEXT,
  firm_name TEXT,
  notes TEXT,
  tags TEXT[],
  saved_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_crd ON saved_advisors(crd_number);

-- Lists (named collections of leads)
CREATE TABLE IF NOT EXISTS lists (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT DEFAULT '#38bdf8',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- List items (advisors saved to a list)
CREATE TABLE IF NOT EXISTS list_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  list_id UUID REFERENCES lists(id) ON DELETE CASCADE,
  advisor_id UUID REFERENCES advisors(id) ON DELETE CASCADE,
  advisor_snapshot JSONB, -- name, firm, score at time of save
  notes TEXT,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(list_id, advisor_id)
);

CREATE INDEX IF NOT EXISTS idx_list_items_list ON list_items(list_id);
CREATE INDEX IF NOT EXISTS idx_list_items_advisor ON list_items(advisor_id);

-- ═══════════════════════════════════════════════════
-- VECTOR STORAGE (requires pgvector extension)
-- ═══════════════════════════════════════════════════
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS advisor_embeddings (
  advisor_id UUID PRIMARY KEY REFERENCES advisors(id) ON DELETE CASCADE,
  embedding vector(1536), -- OpenAI text-embedding-3-small dimension
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Similarity search function
CREATE OR REPLACE FUNCTION match_advisors(
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 10
)
RETURNS TABLE (advisor_id UUID, similarity float)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ae.advisor_id,
    1 - (ae.embedding <=> query_embedding) AS similarity
  FROM advisor_embeddings ae
  WHERE 1 - (ae.embedding <=> query_embedding) > match_threshold
  ORDER BY ae.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Deduplication helper: find CRDs with multiple records
CREATE OR REPLACE FUNCTION find_duplicate_crds()
RETURNS TABLE (crd_number TEXT, count BIGINT)
LANGUAGE sql
AS $$
  SELECT crd_number, COUNT(*) as count
  FROM advisors
  WHERE crd_number IS NOT NULL
    AND hidden = false
  GROUP BY crd_number
  HAVING COUNT(*) > 1
  ORDER BY COUNT(*) DESC;
$$;

-- Search drill-down: index for fast reg_type filtering
CREATE INDEX IF NOT EXISTS idx_advisors_reg_score
  ON advisors(reg_type, ai_score DESC NULLS LAST)
  WHERE hidden = false;
