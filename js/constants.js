// KUSH — Domain Constants, Budgets & Helpers (derived from KUSH 2026.xlsx)

export const DEFAULT_MEMBERS = [
  'Nani Anna',
  'Prabhu Anna',
  'Yeshwanth',
  'Madhu Anna',
  'Vasu Anna',
  'Bhaskar Anna',
  'Afreed',
  'Tharun',
  'Puneeth',
  'Kittu',
  'Bhargav',
  'Dinesh Sai',
  'Manjunath',
  'Revanth',
  'Saketh',
  'Shyam',
  'Seenu',
  'Guna',
  'S. Pavan',
  'C. Pavan',
  'Vinay Anna'
];

export const CASH_AND_DIGITAL_MODES = [
  'Cash',
  'UPI'
];

export const PAYMENT_MODES = [
  'Cash',
  'UPI'
];

export const EXPENSE_CATEGORIES = [
  'Poojari',
  'Centring',
  'Pulla Malla',
  'Annadhanam',
  'Photo Studio',
  'Paper Blast',
  'Drums',
  'Light Decoration',
  'Stage Decoration',
  'Laddu Plates',
  'General Permission',
  'Suppliers',
  'Transport',
  'Police Permission',
  'Pooja Samagri',
  'Gifts for Children',
  'Kundan Work',
  'Banner',
  'Pandri for Street Lights',
  '10 Feet Ladders for Rent',
  'Aarati Chetlu',
  'Laddu',
  'Food for KUSH Members',
  'Electric Works Expenses',
  'Aswarth Donation',
  'Return Gifts',
  'Miscellaneous'
];

export const DEFAULT_2026_BUDGETS = {
  'Poojari': 8000,
  'Centring': 9000,
  'Pulla Malla': 10000,
  'Annadhanam': 45000,
  'Photo Studio': 15000,
  'Paper Blast': 10000,
  'Drums': 35000,
  'Light Decoration': 60000,
  'Stage Decoration': 10000,
  'Laddu Plates': 10500,
  'General Permission': 1000,
  'Suppliers': 7000,
  'Transport': 12000,
  'Police Permission': 1000,
  'Pooja Samagri': 15000,
  'Gifts for Children': 1000,
  'Kundan Work': 7000,
  'Banner': 4000,
  'Pandri for Street Lights': 22000,
  '10 Feet Ladders for Rent': 2500,
  'Aarati Chetlu': 2500,
  'Laddu': 8500,
  'Food for KUSH Members': 4000,
  'Electric Works Expenses': 5000,
  'Aswarth Donation': 30000,
  'Return Gifts': 13000,
  'Miscellaneous': 5000
};

export const SPONSOR_SUBTYPES = [
  'General Sponsor',
  'Laddu Auction / Amount',
  'Annadanam Sponsor (Cash/UPI)',
  'Annadanam Sponsor (In-Kind Item)',
  'Lucky Draw',
  'Hundi'
];

export const MEMBER_TIERS = [
  { label: '₹6,000 Contributor', amount: 6000 },
  { label: '₹3,600 Contributor', amount: 3600 },
  { label: 'Custom Amount', amount: 0 }
];

export const ENTRY_TYPES = {
  CHANDA: 'chanda',
  MEMBER_DONATION: 'member_donation',
  SPONSOR: 'sponsor',
  EXPENSE: 'expense',
  ADJUSTMENT: 'adjustment'
};

export const ENTRY_TYPE_LABELS = {
  chanda: 'Chanda Collection',
  member_donation: 'KUSH Member',
  sponsor: 'Sponsor / Laddu',
  expense: 'Expense',
  adjustment: 'Transfer / Reversal'
};

export const SUPABASE_SQL_SNIPPET = `CREATE TABLE IF NOT EXISTS public.ledger_entries (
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

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT ON public.ledger_entries TO anon, authenticated;

DROP POLICY IF EXISTS "Allow team read" ON public.ledger_entries;
CREATE POLICY "Allow team read"
  ON public.ledger_entries FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow team insert" ON public.ledger_entries;
CREATE POLICY "Allow team insert"
  ON public.ledger_entries FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.festival_events (
  year INTEGER PRIMARY KEY,
  events JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.festival_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.festival_events TO anon, authenticated;

DROP POLICY IF EXISTS "Allow public read events" ON public.festival_events;
CREATE POLICY "Allow public read events"
  ON public.festival_events FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow admin insert events" ON public.festival_events;
CREATE POLICY "Allow admin insert events"
  ON public.festival_events FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow admin update events" ON public.festival_events;
CREATE POLICY "Allow admin update events"
  ON public.festival_events FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);`;

export function formatINR(num) {
  const n = Number(num) || 0;
  const sign = n < 0 ? '-' : '';
  return sign + '₹' + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateTime(isoString, fallbackDate = '') {
  if (!isoString) return fallbackDate || todayISO();
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoString)) {
    const [y, m, d] = isoString.split('-').map(Number);
    const local = new Date(y, m - 1, d);
    return local.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return fallbackDate || isoString;
  const datePart = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const timePart = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return `${datePart}, ${timePart}`;
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }
  return dateStr;
}

export function normalizePaymentMode(raw) {
  const s = String(raw || '').trim();
  const low = s.toLowerCase();
  if (!low || low === 'cash' || low === 'kush/cash') return 'Cash';
  if (low.includes('writeoff') || low.includes('write-off')) return 'Write-Off';
  if (low.includes('in-kind') || low === 'item') return 'In-Kind (Item)';
  return 'UPI';
}

export function normalizeMemberName(raw) {
  const s = String(raw || '').trim();
  const low = s.toLowerCase();
  if (!low) return '';
  if (low.includes('prabhu')) return 'Prabhu Anna';
  if (low.includes('nani')) return 'Nani Anna';
  if (low.includes('yeshwanth') || low === 'yeshu') return 'Yeshwanth';
  if (low.includes('madhu')) return 'Madhu Anna';
  if (low.includes('vasu')) return 'Vasu Anna';
  if (low.includes('bhaskar')) return 'Bhaskar Anna';
  if (low.includes('vinay')) return 'Vinay Anna';
  return s;
}

export function isCashMode(mode) {
  return String(mode || '').toLowerCase().includes('cash');
}

export function isNonMonetaryMode(mode) {
  const low = String(mode || '').toLowerCase();
  return low.includes('in-kind') || low.includes('write-off');
}

export function isWriteOffMode(mode) {
  return String(mode || '').toLowerCase().includes('write-off');
}

export function isTransferCategory(cat) {
  return cat === 'Internal Transfer' || cat === 'Cash Handover';
}

export function formatWhatsAppPhone(rawMobile) {
  const digits = String(rawMobile || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '91' + digits.slice(1);
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return '';
}

export function generateUUID() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getDeviceId() {
  let id = localStorage.getItem('kush_device_id');
  if (!id) {
    id = 'dev-' + generateUUID().slice(0, 8);
    localStorage.setItem('kush_device_id', id);
  }
  return id;
}

export function getMemberRoster() {
  try {
    const saved = JSON.parse(localStorage.getItem('kush_member_roster') || 'null');
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch {
    // ignore
  }
  return [...DEFAULT_MEMBERS];
}

export function saveMemberRoster(list) {
  const clean = Array.from(new Set(list.map((s) => s.trim()).filter(Boolean)));
  localStorage.setItem('kush_member_roster', JSON.stringify(clean));
  return clean;
}

export function getFestivalYears() {
  const current = new Date().getFullYear();
  const base = [2026, 2027, 2028, current];
  try {
    const saved = JSON.parse(localStorage.getItem('kush_years') || '[]');
    if (Array.isArray(saved)) base.push(...saved.map(Number));
  } catch {
    // ignore
  }
  return Array.from(new Set(base.filter((y) => y >= 2020 && y <= 2100))).sort((a, b) => a - b);
}

export function addFestivalYear(year) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 2020 || y > 2100) return getFestivalYears();
  const list = Array.from(new Set([...getFestivalYears(), y])).sort((a, b) => a - b);
  localStorage.setItem('kush_years', JSON.stringify(list));
  return list;
}

export function getYearConfig(year) {
  const defaults = {
    collectionGoal: 450000,
    expenseBudget: 350000,
    categoryBudgets: { ...DEFAULT_2026_BUDGETS }
  };
  try {
    const raw = JSON.parse(localStorage.getItem(`kush_cfg_${year}`) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        collectionGoal: Number(raw.collectionGoal) || defaults.collectionGoal,
        expenseBudget: Number(raw.expenseBudget) || defaults.expenseBudget,
        categoryBudgets: { ...defaults.categoryBudgets, ...(raw.categoryBudgets || {}) }
      };
    }
  } catch {
    // ignore
  }
  return defaults;
}

export function saveYearConfig(year, cfg) {
  localStorage.setItem(`kush_cfg_${year}`, JSON.stringify(cfg));
}
