// KUSH — Shared Events Calendar Storage & Helpers
import { escapeHTML, generateUUID } from './constants.js';

const EVENTS_STORAGE_KEY = 'kush_events_v1';

export const EVENT_CATEGORIES = [
  'Pooja',
  'Annadanam',
  'Cultural',
  'Laddu Auction',
  'Nimajjanam',
  'Community'
];

export function getDefaultEventsForYear(year) {
  const y = Number(year) || 2026;
  return [
    {
      id: `evt-${y}-1`,
      year: y,
      date: `${y}-09-14`,
      time: '07:30 AM',
      title: 'Prana Pratishtha & First Maha Pooja',
      category: 'Pooja',
      venue: 'KUSH Pandal, Kummarathopu',
      description: 'Idol installation, Sankalpam, and morning Vinayaka Vratham with all devotees.',
      featured: true
    },
    {
      id: `evt-${y}-2`,
      year: y,
      date: `${y}-09-15`,
      time: '06:30 PM',
      title: 'Evening Deeparadhana & Bhajans',
      category: 'Cultural',
      venue: 'KUSH Pandal, Kummarathopu',
      description: 'Evening Sahasranama Archana followed by community bhajans and prasadam.',
      featured: false
    },
    {
      id: `evt-${y}-3`,
      year: y,
      date: `${y}-09-16`,
      time: '12:30 PM',
      title: 'Maha Annadanam Feast',
      category: 'Annadanam',
      venue: 'KUSH Annadanam Hall',
      description: 'Afternoon community Annadanam served to all residents, guests, and devotees.',
      featured: true
    },
    {
      id: `evt-${y}-4`,
      year: y,
      date: `${y}-09-17`,
      time: '05:30 PM',
      title: 'Children Cultural Program & Prize Distribution',
      category: 'Cultural',
      venue: 'KUSH Main Stage',
      description: 'Fancy dress, devotional singing, and gift distribution for children.',
      featured: false
    },
    {
      id: `evt-${y}-5`,
      year: y,
      date: `${y}-09-18`,
      time: '07:00 PM',
      title: 'Maha Laddu Auction & Lucky Draw',
      category: 'Laddu Auction',
      venue: 'KUSH Pandal, Kummarathopu',
      description: 'Traditional auspicious Laddu auction followed by festival lucky draw announcements.',
      featured: true
    },
    {
      id: `evt-${y}-6`,
      year: y,
      date: `${y}-09-19`,
      time: '03:00 PM',
      title: 'Grand Nimajjanam Shobha Yatra',
      category: 'Nimajjanam',
      venue: 'Starts at KUSH Pandal',
      description: 'Grand immersion procession with traditional drums, kolatam, and evening Aarati.',
      featured: true
    }
  ];
}

function readAllEventsMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(EVENTS_STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  } catch {
    // ignore
  }
  return {};
}

function writeAllEventsMap(map) {
  localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(map));
}

function sortEvents(list) {
  return [...list].sort((a, b) =>
    (a.date || '').localeCompare(b.date || '') ||
    (a.time || '').localeCompare(b.time || '') ||
    (a.title || '').localeCompare(b.title || '')
  );
}

export function getEvents(year) {
  const yKey = String(Number(year) || 2026);
  const map = readAllEventsMap();
  if (!Object.prototype.hasOwnProperty.call(map, yKey)) {
    const defaults = getDefaultEventsForYear(Number(yKey));
    map[yKey] = defaults;
    writeAllEventsMap(map);
    return sortEvents(defaults);
  }
  const list = Array.isArray(map[yKey]) ? map[yKey] : [];
  return sortEvents(list);
}

export function saveEvents(year, list) {
  const yKey = String(Number(year) || 2026);
  const map = readAllEventsMap();
  map[yKey] = sortEvents(list);
  writeAllEventsMap(map);
  return map[yKey];
}

export function upsertEvent(year, payload) {
  const y = Number(year) || 2026;
  const current = getEvents(y);
  const record = {
    id: String(payload.id || `evt-${generateUUID().slice(0, 8)}`),
    year: y,
    date: String(payload.date || '').trim(),
    time: String(payload.time || '').trim(),
    title: String(payload.title || '').trim(),
    category: String(payload.category || 'Pooja').trim(),
    venue: String(payload.venue || '').trim(),
    description: String(payload.description || '').trim(),
    featured: Boolean(payload.featured)
  };
  if (!record.title || !record.date) {
    throw new Error('Event title and date are required.');
  }
  const idx = current.findIndex((e) => e.id === record.id);
  if (idx >= 0) current[idx] = record;
  else current.push(record);
  saveEvents(y, current);
  return record;
}

export function deleteEvent(year, eventId) {
  const y = Number(year) || 2026;
  const next = getEvents(y).filter((e) => e.id !== eventId);
  return saveEvents(y, next);
}

export function resetSampleEvents(year) {
  const y = Number(year) || 2026;
  return saveEvents(y, getDefaultEventsForYear(y));
}

export function formatEventDateParts(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) {
    return { day: '--', month: '---', weekday: '', full: dateStr || '' };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    day: String(d).padStart(2, '0'),
    month: dt.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase(),
    weekday: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
    full: dt.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  };
}

export function categoryBadgeClass(cat) {
  const low = String(cat || '').toLowerCase();
  if (low.includes('pooja') || low.includes('nimajjanam')) return 'badge-brand';
  if (low.includes('annadanam')) return 'badge-synced';
  if (low.includes('auction')) return 'badge-vip';
  if (low.includes('cultural')) return 'badge-transfer';
  return 'badge-upi';
}

export function buildMonthGridHTML(year, monthIndex, events, selectedDate = '') {
  const first = new Date(year, monthIndex, 1);
  const startDow = first.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthLabel = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  const countByDate = {};
  events.forEach((e) => {
    countByDate[e.date] = (countByDate[e.date] || 0) + 1;
  });

  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const cells = [];
  for (let i = 0; i < startDow; i++) {
    cells.push('<div class="cal-cell cal-empty"></div>');
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const count = countByDate[iso] || 0;
    const isSel = selectedDate === iso;
    cells.push(`
      <button type="button" class="cal-cell cal-day ${count > 0 ? 'has-events' : ''} ${isSel ? 'selected' : ''}" data-cal-date="${escapeHTML(iso)}" ${count === 0 ? 'aria-label="No events"' : ''}>
        <span class="cal-day-num">${d}</span>
        ${count > 0 ? `<span class="cal-dot-row">${'<span class="cal-dot"></span>'.repeat(Math.min(count, 3))}</span>` : ''}
      </button>
    `);
  }

  return `
    <div class="cal-widget">
      <div class="cal-head">
        <button type="button" class="btn btn-ghost btn-sm" id="cal-prev-month" aria-label="Previous month">‹</button>
        <strong class="cal-month-title">${escapeHTML(monthLabel)}</strong>
        <button type="button" class="btn btn-ghost btn-sm" id="cal-next-month" aria-label="Next month">›</button>
      </div>
      <div class="cal-grid">
        ${weekdays.map((w) => `<div class="cal-wd">${w}</div>`).join('')}
        ${cells.join('')}
      </div>
    </div>
  `;
}
