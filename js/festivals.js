// KUSH — Multi-Festival Registry & Dynamic Theme Engine
import { generateUUID, escapeHTML } from './constants.js';

const FESTIVALS_KEY = 'kush_festivals_v1';
const ACTIVE_FESTIVAL_KEY = 'kush_active_festival_v1';

export const FESTIVAL_THEMES = {
  ganesh: {
    id: 'ganesh',
    label: 'Ganesh Maroon & Gold',
    brand: '#991b1b',
    brandHover: '#7f1d1d',
    brandSoft: '#fef2f2',
    tickerBg: '#6b1414',
    tickerText: '#fde68a',
    heroStart: '#6b1414',
    heroEnd: '#2d0909',
    bg: '#f6f4f0',
    bgSubtle: '#eeebe4'
  },
  gangamma: {
    id: 'gangamma',
    label: 'Gangamma Haldi & Vermilion',
    brand: '#c2410c',
    brandHover: '#9a3412',
    brandSoft: '#fff7ed',
    tickerBg: '#9a3412',
    tickerText: '#fef08a',
    heroStart: '#b45309',
    heroEnd: '#451a03',
    bg: '#fdf9ef',
    bgSubtle: '#f5ebd6'
  },
  devi: {
    id: 'devi',
    label: 'Devi Royal Crimson',
    brand: '#be123c',
    brandHover: '#9f1239',
    brandSoft: '#fff1f2',
    tickerBg: '#881337',
    tickerText: '#fde68a',
    heroStart: '#9f1239',
    heroEnd: '#3b0716',
    bg: '#faf5f6',
    bgSubtle: '#f2e6e9'
  },
  rama: {
    id: 'rama',
    label: 'Saffron & Sacred Indigo',
    brand: '#1d4ed8',
    brandHover: '#1e40af',
    brandSoft: '#eff6ff',
    tickerBg: '#1e3a8a',
    tickerText: '#fef08a',
    heroStart: '#1e40af',
    heroEnd: '#172554',
    bg: '#f5f7fb',
    bgSubtle: '#e5ebf5'
  },
  emerald: {
    id: 'emerald',
    label: 'Village Utsav Emerald',
    brand: '#047857',
    brandHover: '#065f46',
    brandSoft: '#ecfdf5',
    tickerBg: '#064e3b',
    tickerText: '#fde68a',
    heroStart: '#047857',
    heroEnd: '#022c22',
    bg: '#f4f8f5',
    bgSubtle: '#e5efe8'
  }
};

export const FESTIVAL_PRESETS = [
  {
    id: 'ganesh',
    name: 'Vinayaka Chavithi',
    themeId: 'ganesh',
    mantra: 'Om Sri Ganeshaya Namaha',
    blessing: 'May Lord Ganesha bless you and your family with peace & prosperity!',
    tagline: 'Kummarathopu Usthava Samithi Hungama — festival poojas, Annadanam timings, cultural programs & Nimajjanam schedule.',
    venue: 'KUSH Pandal, Kummarathopu'
  },
  {
    id: 'gangamma',
    name: 'Gangamma Jathara',
    themeId: 'gangamma',
    mantra: 'Om Sri Gangamma Thalli Namaha',
    blessing: 'May Sri Gangamma Thalli bless you and your family with health, protection & prosperity!',
    tagline: 'Kummarathopu Usthava Samithi Hungama — Ammavari darshan, Bonam & Pongali offerings, Annadanam & Jathara procession schedule.',
    venue: 'Kummarathopu Gangamma Temple & Pandal'
  },
  {
    id: 'devi',
    name: 'Devi Navaratri',
    themeId: 'devi',
    mantra: 'Om Sri Matre Namaha',
    blessing: 'May Goddess Durga Devi bless you and your family with strength, peace & prosperity!',
    tagline: 'Kummarathopu Usthava Samithi Hungama — Kumkum Archana, Alankaram darshan, Annadanam & Vijayadashami schedule.',
    venue: 'KUSH Pandal, Kummarathopu'
  },
  {
    id: 'rama',
    name: 'Sri Rama Navami',
    themeId: 'rama',
    mantra: 'Jai Sri Ram',
    blessing: 'May Lord Sri Rama bless you and your family with righteousness, peace & prosperity!',
    tagline: 'Kummarathopu Usthava Samithi Hungama — Sita Rama Kalyanotsavam, Bhajans & Panakam Prasad schedule.',
    venue: 'KUSH Pandal, Kummarathopu'
  },
  {
    id: 'emerald',
    name: 'Gramotsavam / Sankranti',
    themeId: 'emerald',
    mantra: 'Subham Bhuyat',
    blessing: 'Wishing you and your family joy, harmony, and abundance!',
    tagline: 'Kummarathopu Usthava Samithi Hungama — community sports, rangoli, cultural events & festival schedule.',
    venue: 'Kummarathopu Main Grounds'
  }
];

export function getDefaultFestivals() {
  return [
    { ...FESTIVAL_PRESETS[0], year: 2026 },
    { ...FESTIVAL_PRESETS[1], year: 2026 }
  ];
}

export function getFestivals() {
  try {
    const raw = JSON.parse(localStorage.getItem(FESTIVALS_KEY) || 'null');
    if (Array.isArray(raw) && raw.length > 0) return raw;
  } catch {
    // ignore
  }
  const defs = getDefaultFestivals();
  localStorage.setItem(FESTIVALS_KEY, JSON.stringify(defs));
  return defs;
}

export function saveFestivals(list) {
  const clean = Array.isArray(list) && list.length > 0 ? list : getDefaultFestivals();
  localStorage.setItem(FESTIVALS_KEY, JSON.stringify(clean));
  return clean;
}

export function getActiveFestivalId() {
  const saved = localStorage.getItem(ACTIVE_FESTIVAL_KEY);
  const all = getFestivals();
  if (saved && all.some((f) => f.id === saved)) return saved;
  return all[0].id;
}

export function getActiveFestival() {
  const all = getFestivals();
  const id = getActiveFestivalId();
  return all.find((f) => f.id === id) || all[0];
}

export function setActiveFestival(id) {
  const all = getFestivals();
  const match = all.find((f) => f.id === id) || all[0];
  localStorage.setItem(ACTIVE_FESTIVAL_KEY, match.id);
  if (match.year) {
    localStorage.setItem('kush_active_year', String(match.year));
  }
  return match;
}

export function upsertFestival(payload) {
  const all = getFestivals();
  const name = String(payload.name || '').trim();
  if (!name) throw new Error('Festival name is required.');
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 24) || 'festival';
  const id = String(payload.id || `${slug}-${generateUUID().slice(0, 4)}`);
  const themeId = FESTIVAL_THEMES[payload.themeId] ? payload.themeId : 'ganesh';
  const preset = FESTIVAL_PRESETS.find((p) => p.themeId === themeId) || FESTIVAL_PRESETS[0];

  const record = {
    id,
    name,
    year: Number(payload.year) || new Date().getFullYear(),
    themeId,
    mantra: String(payload.mantra || preset.mantra).trim(),
    blessing: String(payload.blessing || preset.blessing).trim(),
    tagline: String(payload.tagline || `Kummarathopu Usthava Samithi Hungama — ${name} poojas, Annadanam & festival schedule.`).trim(),
    venue: String(payload.venue || 'KUSH Pandal, Kummarathopu').trim(),
    customColor: String(payload.customColor || '').trim()
  };

  const idx = all.findIndex((f) => f.id === id);
  if (idx >= 0) all[idx] = record;
  else all.push(record);
  saveFestivals(all);
  return record;
}

export function deleteFestival(id) {
  const activeId = getActiveFestivalId();
  if (id === activeId) throw new Error('Switch to another festival before deleting the currently live festival.');
  const next = getFestivals().filter((f) => f.id !== id);
  if (next.length === 0) throw new Error('At least one festival must exist.');
  return saveFestivals(next);
}

export function resolveFestivalTheme(festival) {
  const base = FESTIVAL_THEMES[festival?.themeId] || FESTIVAL_THEMES.ganesh;
  const custom = /^#[0-9a-fA-F]{6}$/.test(festival?.customColor || '') ? festival.customColor : '';
  if (!custom) return base;
  return {
    ...base,
    brand: custom,
    brandHover: custom,
    tickerBg: custom,
    heroStart: custom
  };
}

export function applyFestivalTheme(festival) {
  const fest = festival || getActiveFestival();
  const theme = resolveFestivalTheme(fest);
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--brand', theme.brand);
  rootStyle.setProperty('--brand-hover', theme.brandHover);
  rootStyle.setProperty('--brand-soft', theme.brandSoft);
  rootStyle.setProperty('--ticker-bg', theme.tickerBg);
  rootStyle.setProperty('--ticker-text', theme.tickerText);
  rootStyle.setProperty('--hero-start', theme.heroStart);
  rootStyle.setProperty('--hero-end', theme.heroEnd);
  rootStyle.setProperty('--bg', theme.bg);
  rootStyle.setProperty('--bg-subtle', theme.bgSubtle);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', theme.bg);
  return theme;
}

const MANTRA_TELUGU_MAP = {
  'om sri ganeshaya namaha': 'ఓం శ్రీ గణేశాయ నమః',
  'om sri gangamma thalli namaha': 'ఓం శ్రీ గంగమ్మ తల్లి నమః',
  'om sri matre namaha': 'ఓం శ్రీ మాత్రే నమః',
  'jai sri ram': 'జై శ్రీ రామ్',
  'subham bhuyat': 'శుభం భూయాత్'
};

export function getTeluguMantra(festival) {
  const fest = festival || getActiveFestival();
  const raw = String(fest?.mantra || 'Om Sri Ganeshaya Namaha').trim();
  if (/[\u0C00-\u0C7F]/.test(raw)) return raw;
  const mapped = MANTRA_TELUGU_MAP[raw.toLowerCase()];
  if (mapped) return mapped;
  return MANTRA_TELUGU_MAP['om sri ganeshaya namaha'];
}

export function renderSacredHeaderHTML(festival) {
  const mantraTe = getTeluguMantra(festival);
  return `
    <div class="sacred-mantra-lintel" aria-label="Auspicious Invocation">
      <div class="sacred-mantra-row">
        <span class="sacred-rule"></span>
        <span class="sacred-mantra-text" lang="te">ॐ • ${escapeHTML(mantraTe)} • ॐ</span>
        <span class="sacred-rule"></span>
      </div>
      <div class="sacred-samithi-title">KUMMARATHOPU USTAVA SAMITHI HUNGAMA</div>
      <div class="sacred-samithi-ornament" aria-hidden="true"><span></span><i>✦</i><span></span></div>
    </div>
  `;
}
