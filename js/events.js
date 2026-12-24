// KUSH — Shared Events Calendar Storage & Helpers
import { escapeHTML, generateUUID } from './constants.js';

const EVENTS_STORAGE_KEY = 'kush_events_v1';
const VIDEO_STORAGE_KEY = 'kush_public_video_v1';

export function parseYouTubeVideoId(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    let id = '';
    if (host === 'youtu.be') {
      id = u.pathname.replace(/^\/+/, '').split('/')[0];
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
      else {
        const parts = u.pathname.replace(/^\/+/, '').split('/');
        if (['embed', 'shorts', 'live', 'v'].includes(parts[0])) id = parts[1] || '';
      }
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

export function getPublicVideo(year) {
  const yKey = String(Number(year) || 2026);
  try {
    const map = JSON.parse(localStorage.getItem(VIDEO_STORAGE_KEY) || '{}');
    const item = map && typeof map === 'object' ? map[yKey] : null;
    if (item && item.videoId && /^[A-Za-z0-9_-]{11}$/.test(item.videoId)) return item;
  } catch {
    // ignore
  }
  return null;
}

export function savePublicVideo(year, payload) {
  const yKey = String(Number(year) || 2026);
  let map = {};
  try {
    const raw = JSON.parse(localStorage.getItem(VIDEO_STORAGE_KEY) || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) map = raw;
  } catch {
    map = {};
  }
  if (!payload) {
    delete map[yKey];
    localStorage.setItem(VIDEO_STORAGE_KEY, JSON.stringify(map));
    return null;
  }
  const videoId = parseYouTubeVideoId(payload.url || payload.videoId);
  if (!videoId) throw new Error('Enter a valid YouTube video or live stream URL.');
  const rec = {
    year: Number(yKey),
    url: String(payload.url || `https://www.youtube.com/watch?v=${videoId}`).trim(),
    videoId,
    title: String(payload.title || '').trim(),
    updatedBy: String(payload.updatedBy || 'Collector').trim(),
    updatedAt: String(payload.updatedAt || new Date().toISOString())
  };
  map[yKey] = rec;
  localStorage.setItem(VIDEO_STORAGE_KEY, JSON.stringify(map));
  return rec;
}

export function clearPublicVideo(year) {
  return savePublicVideo(year, null);
}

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
