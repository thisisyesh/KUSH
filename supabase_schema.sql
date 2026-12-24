-- ============================================================================
-- KUSH — Supabase Free-Tier Schema (Append-Only / No-Delete Ledger + Events)
-- Run this once in your Supabase Project -> SQL Editor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id TEXT PRIMARY KEY,
  year INTEGER NOT NULL,
  festival_id TEXT NOT NULL DEFAULT 'ganesh',
  entry_type TEXT NOT NULL CHECK (
    entry_type IN ('chanda', 'member_donation', 'sponsor', 'expense', 'adjustment')
  ),
  date TEXT NOT NULL,
  name_or_item TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  category TEXT DEFAULT '',
  member_name TEXT NOT NULL,
  mobile TEXT DEFAULT '',
  in_kind_item TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  ref_entry_id TEXT DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  device_id TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_ledger_year ON public.ledger_entries (year);
CREATE INDEX IF NOT EXISTS idx_ledger_type ON public.ledger_entries (entry_type);
CREATE INDEX IF NOT EXISTS idx_ledger_created_at ON public.ledger_entries (created_at DESC);

ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow team read" ON public.ledger_entries;
CREATE POLICY "Allow team read"
  ON public.ledger_entries FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow team insert" ON public.ledger_entries;
CREATE POLICY "Allow team insert"
  ON public.ledger_entries FOR INSERT TO anon, authenticated WITH CHECK (true);

-- Public Events Calendar (managed from /admin, viewed by everyone on /)
CREATE TABLE IF NOT EXISTS public.festival_events (
  year INTEGER PRIMARY KEY,
  events JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.festival_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read events" ON public.festival_events;
CREATE POLICY "Allow public read events"
  ON public.festival_events FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow admin insert events" ON public.festival_events;
CREATE POLICY "Allow admin insert events"
  ON public.festival_events FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow admin update events" ON public.festival_events;
CREATE POLICY "Allow admin update events"
  ON public.festival_events FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
