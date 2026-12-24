// KUSH — Shared Events Calendar Storage & Helpers
import { escapeHTML, generateUUID, todayISO } from './constants.js';
import { getTeluguMonthMeta, getTeluguDayInfo, getTeluguMonthEntries, getTeluguDailyTimings } from './telugu-calendar.js';
import {
  tr,
  formatMonthTitleBilingual,
  getWeekdayLabelsBilingual,
  translateVaaram,
  translateSamvatsaram,
  translateTeluguText
} from './i18n.js';

const EVENTS_STORAGE_KEY = 'kush_events_v1';
const VIDEO_STORAGE_KEY = 'kush_public_video_v1';
const SLIDES_STORAGE_KEY = 'kush_public_slides_v1';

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

export function parseMultipleYouTubeUrls(rawText) {
  const tokens = String(rawText || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const valid = [];
  const invalid = [];
  const seenIds = new Set();
  for (const token of tokens) {
    const videoId = parseYouTubeVideoId(token);
    if (!videoId) {
      invalid.push(token);
      continue;
    }
    if (seenIds.has(videoId)) continue;
    seenIds.add(videoId);
    const url = token.startsWith('http')
      ? token
      : `https://www.youtube.com/watch?v=${videoId}`;
    valid.push({ url, videoId });
  }
  return { valid, invalid };
}

function videoKey(year, festivalId = 'ganesh') {
  const y = String(Number(year) || 2026);
  const f = String(festivalId || 'ganesh');
  return f === 'ganesh' ? y : `${f}:${y}`;
}

function normalizeVideoRecord(item, year, festivalId = 'ganesh') {
  if (!item || typeof item !== 'object') return null;
  const videoId = parseYouTubeVideoId(item.videoId || item.url);
  if (!videoId) return null;
  return {
    id: String(item.id || videoId),
    year: Number(item.year || year) || 2026,
    festivalId: String(item.festivalId || festivalId || 'ganesh'),
    url: String(item.url || `https://www.youtube.com/watch?v=${videoId}`).trim(),
    videoId,
    title: String(item.title || '').trim(),
    updatedBy: String(item.updatedBy || 'Collector').trim(),
    updatedAt: String(item.updatedAt || new Date().toISOString())
  };
}

function readVideoStorageMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(VIDEO_STORAGE_KEY) || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  } catch {
    // ignore
  }
  return {};
}

export function getPublicVideos(year, festivalId = 'ganesh') {
  const key = videoKey(year, festivalId);
  const map = readVideoStorageMap();
  const entry = map[key];
  const rawList = Array.isArray(entry) ? entry : entry ? [entry] : [];
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    const norm = normalizeVideoRecord(item, year, festivalId);
    if (!norm || seen.has(norm.videoId)) continue;
    seen.add(norm.videoId);
    out.push(norm);
  }
  return out;
}

export function savePublicVideos(year, list, festivalId = 'ganesh') {
  const key = videoKey(year, festivalId);
  const map = readVideoStorageMap();
  const rawList = Array.isArray(list) ? list : list ? [list] : [];
  const seen = new Set();
  const normalized = [];
  for (const item of rawList) {
    const norm = normalizeVideoRecord(item, year, festivalId);
    if (!norm || seen.has(norm.videoId)) continue;
    seen.add(norm.videoId);
    normalized.push(norm);
  }
  if (normalized.length === 0) {
    delete map[key];
  } else {
    map[key] = normalized;
  }
  localStorage.setItem(VIDEO_STORAGE_KEY, JSON.stringify(map));
  return normalized;
}

export function addPublicVideos(year, rawText, title = '', updatedBy = 'Collector', festivalId = 'ganesh') {
  const { valid, invalid } = parseMultipleYouTubeUrls(rawText);
  if (valid.length === 0) {
    throw new Error('Paste one or more valid YouTube video or live stream links.');
  }
  const existing = getPublicVideos(year, festivalId);
  const byVideoId = new Map(existing.map((v) => [v.videoId, v]));
  const cleanTitle = String(title || '').trim();
  const newlyAdded = [];
  let skippedCount = 0;

  for (const item of valid) {
    if (byVideoId.has(item.videoId)) {
      skippedCount += 1;
      continue;
    }
    newlyAdded.push({
      id: generateUUID(),
      year: Number(year) || 2026,
      festivalId: String(festivalId || 'ganesh'),
      url: item.url,
      videoId: item.videoId,
      title: valid.length === 1 ? cleanTitle : (cleanTitle || ''),
      updatedBy: String(updatedBy || 'Collector').trim(),
      updatedAt: new Date().toISOString()
    });
  }

  const combined = [...newlyAdded, ...existing];
  const saved = savePublicVideos(year, combined, festivalId);
  return {
    addedCount: newlyAdded.length,
    skippedCount,
    invalidTokens: invalid,
    videos: saved
  };
}

export function updatePublicVideo(year, idOrVideoId, patch, festivalId = 'ganesh') {
  const existing = getPublicVideos(year, festivalId);
  const next = existing.map((v) => {
    if (v.id !== idOrVideoId && v.videoId !== idOrVideoId) return v;
    const nextUrl = patch?.url ? String(patch.url).trim() : v.url;
    const nextVideoId = patch?.url ? parseYouTubeVideoId(nextUrl) : v.videoId;
    if (!nextVideoId) throw new Error('Enter a valid YouTube URL.');
    return {
      ...v,
      url: nextUrl,
      videoId: nextVideoId,
      title: patch?.title !== undefined ? String(patch.title).trim() : v.title,
      updatedBy: patch?.updatedBy || v.updatedBy,
      updatedAt: new Date().toISOString()
    };
  });
  return savePublicVideos(year, next, festivalId);
}

export function deletePublicVideo(year, idOrVideoId, festivalId = 'ganesh') {
  const existing = getPublicVideos(year, festivalId);
  const next = existing.filter((v) => v.id !== idOrVideoId && v.videoId !== idOrVideoId);
  return savePublicVideos(year, next, festivalId);
}

export function getPublicVideo(year, festivalId = 'ganesh') {
  return getPublicVideos(year, festivalId)[0] || null;
}

export function savePublicVideo(year, payload, festivalId = 'ganesh') {
  if (!payload) return savePublicVideos(year, [], festivalId), null;
  const videoId = parseYouTubeVideoId(payload.url || payload.videoId);
  if (!videoId) throw new Error('Enter a valid YouTube video or live stream URL.');
  const existing = getPublicVideos(year, festivalId).filter((v) => v.videoId !== videoId);
  const rec = normalizeVideoRecord({ ...payload, id: payload.id || generateUUID(), videoId }, year, festivalId);
  savePublicVideos(year, [rec, ...existing], festivalId);
  return rec;
}

export function clearPublicVideo(year, festivalId = 'ganesh') {
  savePublicVideos(year, [], festivalId);
  return null;
}

export const EVENT_CATEGORIES = [
  'Pooja',
  'Annadanam',
  'Cultural',
  'Laddu Auction',
  'Nimajjanam',
  'Community'
];

export function getDefaultEventsForYear(year, festivalId = 'ganesh') {
  const y = Number(year) || 2026;
  const f = String(festivalId || 'ganesh');
  if (f === 'gangamma' || f.includes('gangamma')) {
    return [
      {
        id: `evt-${f}-${y}-1`,
        year: y,
        date: `${y}-05-12`,
        time: '06:00 AM',
        title: 'Suprabhatham & Ammavari Abhishekam',
        category: 'Pooja',
        venue: 'Kummarathopu Gangamma Temple & Pandal',
        description: 'Early morning Gangamma Thalli Panchamruta Abhishekam, Haldi-Kumkum Alankaram & first Aarati.',
        featured: true
      },
      {
        id: `evt-${f}-${y}-2`,
        year: y,
        date: `${y}-05-13`,
        time: '09:00 AM',
        title: 'Bonam & Pongali Offerings',
        category: 'Pooja',
        venue: 'Kummarathopu Gangamma Temple & Pandal',
        description: 'Traditional Bonam pots, Pongali naivedyam, and saree offerings by all devotees.',
        featured: true
      },
      {
        id: `evt-${f}-${y}-3`,
        year: y,
        date: `${y}-05-14`,
        time: '12:30 PM',
        title: 'Grand Gramadevata Annadanam',
        category: 'Annadanam',
        venue: 'KUSH Annadanam Hall',
        description: 'Community Annadanam feast served to all villagers, guests, and devotees.',
        featured: true
      },
      {
        id: `evt-${f}-${y}-4`,
        year: y,
        date: `${y}-05-15`,
        time: '06:30 PM',
        title: 'Jathara Shobha Yatra & Folk Drums',
        category: 'Cultural',
        venue: 'Starts at Kummarathopu Pandal',
        description: 'Traditional Jathara procession with dappu drums, kolatam, and evening Deepotsavam.',
        featured: true
      }
    ];
  }
  if (f !== 'ganesh') {
    return [
      {
        id: `evt-${f}-${y}-1`,
        year: y,
        date: `${y}-10-15`,
        time: '07:30 AM',
        title: 'Opening Maha Pooja & Kalasha Sthapana',
        category: 'Pooja',
        venue: 'KUSH Pandal, Kummarathopu',
        description: 'Auspicious opening ceremony and morning community prayers.',
        featured: true
      },
      {
        id: `evt-${f}-${y}-2`,
        year: y,
        date: `${y}-10-16`,
        time: '12:30 PM',
        title: 'Community Annadanam & Prasadam',
        category: 'Annadanam',
        venue: 'KUSH Annadanam Hall',
        description: 'Afternoon feast and prasadam distribution for all devotees.',
        featured: true
      }
    ];
  }
  const chavithiStartDay = y === 2027 ? 4 : 14;
  const isoDay = (offset) => `${y}-09-${String(chavithiStartDay + offset).padStart(2, '0')}`;
  return [
    {
      id: `evt-${y}-1`,
      year: y,
      date: isoDay(0),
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
      date: isoDay(1),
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
      date: isoDay(2),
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
      date: isoDay(3),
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
      date: isoDay(4),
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
      date: isoDay(5),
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

export function getEvents(year, festivalId = 'ganesh') {
  const yKey = videoKey(year, festivalId);
  const map = readAllEventsMap();
  if (!Object.prototype.hasOwnProperty.call(map, yKey)) {
    const defaults = getDefaultEventsForYear(Number(year) || 2026, festivalId);
    map[yKey] = defaults;
    writeAllEventsMap(map);
    return sortEvents(defaults);
  }
  const list = Array.isArray(map[yKey]) ? map[yKey] : [];
  return sortEvents(list);
}

export function saveEvents(year, list, festivalId = 'ganesh') {
  const yKey = videoKey(year, festivalId);
  const map = readAllEventsMap();
  map[yKey] = sortEvents(list);
  writeAllEventsMap(map);
  return map[yKey];
}

export function upsertEvent(year, payload, festivalId = 'ganesh') {
  const y = Number(year) || 2026;
  const current = getEvents(y, festivalId);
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
  saveEvents(y, current, festivalId);
  return record;
}

export function deleteEvent(year, eventId, festivalId = 'ganesh') {
  const y = Number(year) || 2026;
  const next = getEvents(y, festivalId).filter((e) => e.id !== eventId);
  return saveEvents(y, next, festivalId);
}

export function resetSampleEvents(year, festivalId = 'ganesh') {
  const y = Number(year) || 2026;
  return saveEvents(y, getDefaultEventsForYear(y, festivalId), festivalId);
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
  const monthLabel = formatMonthTitleBilingual(first);
  const todayStr = todayISO();
  const tMeta = getTeluguMonthMeta(year, monthIndex);
  const tEntries = getTeluguMonthEntries(year, monthIndex);
  const focusDate = /^\d{4}-\d{2}-\d{2}$/.test(selectedDate || '') ? selectedDate : todayStr;
  const dailyTimings = getTeluguDailyTimings(focusDate);
  const isShowingTodayMonth = Number(todayStr.slice(0, 4)) === Number(year) && (Number(todayStr.slice(5, 7)) - 1) === Number(monthIndex);

  const countByDate = {};
  events.forEach((e) => {
    countByDate[e.date] = (countByDate[e.date] || 0) + 1;
  });

  const weekdays = getWeekdayLabelsBilingual();
  const cells = [];
  for (let i = 0; i < startDow; i++) {
    cells.push('<div class="cal-cell cal-empty"></div>');
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const count = countByDate[iso] || 0;
    const tInfo = getTeluguDayInfo(iso);
    const isToday = iso === todayStr;
    const isSel = selectedDate === iso;
    const cls = [
      'cal-cell',
      'cal-day',
      count > 0 ? 'has-events' : '',
      tInfo.festival ? 'is-telugu-fest' : '',
      tInfo.pournami ? 'is-pournami' : '',
      tInfo.amavasya ? 'is-amavasya' : '',
      tInfo.ekadashi ? 'is-ekadashi' : '',
      isToday ? 'is-today' : '',
      isSel ? 'selected' : ''
    ].filter(Boolean).join(' ');

    const tip = [
      isToday ? tr('today', 'Today') : '',
      count > 0 ? `${count} ${tr('legend_kush_event', 'KUSH Event')}` : '',
      ...tInfo.labels.map((l) => translateTeluguText(l))
    ].filter(Boolean).join(' • ');

    cells.push(`
      <button type="button" class="${cls}" data-cal-date="${escapeHTML(iso)}" title="${escapeHTML(tip || iso)}" aria-label="${escapeHTML(tip || iso)}">
        <span class="cal-day-num">${d}</span>
        <span class="cal-dot-row">
          ${count > 0 ? `<span class="cal-dot cal-dot-event"></span>` : ''}
          ${tInfo.festival ? `<span class="cal-dot cal-dot-fest"></span>` : ''}
          ${tInfo.pournami ? `<span class="cal-dot cal-dot-pournami"></span>` : ''}
          ${tInfo.amavasya ? `<span class="cal-dot cal-dot-amavasya"></span>` : ''}
          ${tInfo.ekadashi ? `<span class="cal-dot cal-dot-ekadashi"></span>` : ''}
        </span>
      </button>
    `);
  }

  return `
    <div class="cal-widget">
      <div class="cal-head">
        <button type="button" class="btn btn-ghost btn-sm" id="cal-prev-month" aria-label="Previous month">‹</button>
        <div style="text-align:center;">
          <strong class="cal-month-title">${escapeHTML(monthLabel)}</strong>
          ${tMeta.supported ? `<div class="cal-telugu-sub">${escapeHTML(translateTeluguText(tMeta.masam))}</div>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:2px;">
          ${!isShowingTodayMonth ? `<button type="button" class="btn btn-ghost btn-sm" id="cal-jump-today" title="${escapeHTML(tr('today', 'Today'))}">${escapeHTML(tr('today', 'Today'))}</button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm" id="cal-next-month" aria-label="Next month">›</button>
        </div>
      </div>
      ${tMeta.supported ? `<div class="cal-samvatsaram-pill">${escapeHTML(translateSamvatsaram(tMeta.samvatsaram))}</div>` : ''}
      <div class="cal-grid">
        ${weekdays.map((w) => `<div class="cal-wd">${w}</div>`).join('')}
        ${cells.join('')}
      </div>
      <div class="cal-legend">
        <span><i class="cal-dot cal-dot-fest"></i> ${escapeHTML(tr('legend_festival', 'Festival'))}</span>
        <span><i class="cal-dot cal-dot-event"></i> ${escapeHTML(tr('legend_kush_event', 'KUSH Event'))}</span>
        <span><i class="cal-dot cal-dot-pournami"></i> ${escapeHTML(tr('legend_pournami', 'Pournami'))}</span>
        <span><i class="cal-dot cal-dot-amavasya"></i> ${escapeHTML(tr('legend_amavasya', 'Amavasya'))}</span>
        <span><i class="cal-dot cal-dot-ekadashi"></i> ${escapeHTML(tr('legend_ekadashi', 'Ekadashi'))}</span>
      </div>

      ${dailyTimings ? `
        <div class="cal-daily-panchang" id="cal-daily-panchang">
          <div class="cal-panchang-top">
            <div>
              <div class="cal-panchang-badge">${escapeHTML(focusDate === todayStr ? tr('todays_panchangam', "Today's Panchangam") : tr('selected_day_panchangam', 'Selected Day Panchangam'))}</div>
              <div class="cal-panchang-date">${escapeHTML(dailyTimings.weekdayLabel)} • ${escapeHTML(translateVaaram(dailyTimings.vaaram))}</div>
              ${dailyTimings.masam ? `<div class="kpi-sub">${escapeHTML(translateTeluguText(dailyTimings.masam))}</div>` : ''}
            </div>
          </div>
          ${dailyTimings.info.hasAny ? `
            <div class="cal-panchang-tithi">${escapeHTML(dailyTimings.info.labels.map((l) => translateTeluguText(l)).join(' • '))}</div>
          ` : ''}
          <div class="panchang-timing-grid">
            <div class="panchang-timing-box is-avoid">
              <span>${escapeHTML(tr('rahukalam', 'Rahukalam'))}</span>
              <strong>${escapeHTML(dailyTimings.rahukalam)}</strong>
            </div>
            <div class="panchang-timing-box is-avoid">
              <span>${escapeHTML(tr('yamagandam', 'Yamagandam'))}</span>
              <strong>${escapeHTML(dailyTimings.yamagandam)}</strong>
            </div>
            <div class="panchang-timing-box">
              <span>${escapeHTML(tr('gulika_kalam', 'Gulika Kalam'))}</span>
              <strong>${escapeHTML(dailyTimings.gulikakalam)}</strong>
            </div>
            <div class="panchang-timing-box is-avoid">
              <span>${escapeHTML(tr('durmuhurtam', 'Durmuhurtam'))}</span>
              <strong>${escapeHTML(dailyTimings.durmuhurtam)}</strong>
            </div>
            <div class="panchang-timing-box is-good">
              <span>${escapeHTML(tr('abhijit_muhurtam', 'Abhijit Muhurtham'))}</span>
              <strong>${escapeHTML(dailyTimings.abhijit === 'Not Observed' ? tr('not_observed', 'Not Observed') : dailyTimings.abhijit)}</strong>
            </div>
            <div class="panchang-timing-box is-good">
              <span>${escapeHTML(tr('brahma_muhurtam', 'Brahma Muhurtham'))}</span>
              <strong>${escapeHTML(dailyTimings.brahmaMuhurtham)}</strong>
            </div>
          </div>
          <div class="cal-panchang-note">${escapeHTML(tr('standard_sunrise_note', 'Standard 6:00 AM sunrise (IST)'))}</div>
        </div>
      ` : ''}

      ${tEntries.length > 0 ? `
        <div class="cal-panchang-list">
          <div class="cal-panchang-head">${escapeHTML(tr('telugu_panchangam', 'Telugu Panchangam'))} • ${escapeHTML(monthLabel)}</div>
          ${tEntries.map((item) => `
            <button type="button" class="cal-panchang-row ${selectedDate === item.date ? 'active' : ''}" data-cal-date="${escapeHTML(item.date)}">
              <span class="cal-panchang-day cal-kind-${escapeHTML(item.kind)}">${String(item.dayNum).padStart(2, '0')}</span>
              <span class="cal-panchang-label">${escapeHTML(item.labels.map((l) => translateTeluguText(l)).join(' • '))}</span>
            </button>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function readSlidesMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(SLIDES_STORAGE_KEY) || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  } catch {
    // ignore
  }
  return {};
}

function normalizeSlideRecord(item, year, festivalId = 'ganesh') {
  if (!item || typeof item !== 'object') return null;
  const dataUrl = String(item.dataUrl || '').trim();
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  return {
    id: String(item.id || generateUUID()),
    year: Number(item.year || year) || 2026,
    festivalId: String(item.festivalId || festivalId || 'ganesh'),
    dataUrl,
    caption: String(item.caption || '').trim(),
    uploadedBy: String(item.uploadedBy || 'Team').trim(),
    uploadedAt: String(item.uploadedAt || new Date().toISOString())
  };
}

export function getHeroSlides(year, festivalId = 'ganesh') {
  const key = videoKey(year, festivalId);
  const map = readSlidesMap();
  const list = Array.isArray(map[key]) ? map[key] : [];
  return list.map((s) => normalizeSlideRecord(s, year, festivalId)).filter(Boolean);
}

export function saveHeroSlides(year, list, festivalId = 'ganesh') {
  const key = videoKey(year, festivalId);
  const map = readSlidesMap();
  const clean = (Array.isArray(list) ? list : []).map((s) => normalizeSlideRecord(s, year, festivalId)).filter(Boolean);
  if (clean.length === 0) {
    delete map[key];
  } else {
    map[key] = clean;
  }
  localStorage.setItem(SLIDES_STORAGE_KEY, JSON.stringify(map));
  return clean;
}

let _webpSupport;
function getPreferredImageMime() {
  if (_webpSupport === undefined) {
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      _webpSupport = c.toDataURL('image/webp').startsWith('data:image/webp');
    } catch {
      _webpSupport = false;
    }
  }
  return _webpSupport ? 'image/webp' : 'image/jpeg';
}

export async function compressImageFileToDataUrl(file, maxWidth = 1080, quality = 0.78) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    throw new Error('Please select valid image files (JPG, PNG, WebP).');
  }

  let bitmap = null;
  let fallbackImg = null;
  let objectUrl = '';
  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
    }
  } catch {
    bitmap = null;
  }

  try {
    let srcW = bitmap?.width || 0;
    let srcH = bitmap?.height || 0;

    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      fallbackImg = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Unsupported image format: ${file.name || 'file'}`));
        img.src = objectUrl;
      });
      srcW = fallbackImg.naturalWidth || fallbackImg.width || 1200;
      srcH = fallbackImg.naturalHeight || fallbackImg.height || 675;
    }

    const maxHeight = 760;
    const scale = Math.min(1, maxWidth / Math.max(1, srcW), maxHeight / Math.max(1, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(bitmap || fallbackImg, 0, 0, targetW, targetH);

    const mime = getPreferredImageMime();
    const maxDataUrlLen = 128000; // ~95 KB binary target for fast mobile load & JSONB sync
    const qualities = [quality, 0.68, 0.58, 0.48];
    let best = '';
    for (const q of qualities) {
      best = canvas.toDataURL(mime, q);
      if (best.length <= maxDataUrlLen) break;
    }
    return best;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') bitmap.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export function addHeroSlides(year, slideItems, festivalId = 'ganesh') {
  const existing = getHeroSlides(year, festivalId);
  const added = (Array.isArray(slideItems) ? slideItems : [])
    .map((s) => normalizeSlideRecord({ ...s, id: s.id || generateUUID() }, year, festivalId))
    .filter(Boolean);
  return saveHeroSlides(year, [...existing, ...added], festivalId);
}

export function updateHeroSlide(year, slideId, patch, festivalId = 'ganesh') {
  const existing = getHeroSlides(year, festivalId);
  const next = existing.map((s) =>
    s.id === slideId
      ? { ...s, caption: patch?.caption !== undefined ? String(patch.caption).trim() : s.caption }
      : s
  );
  return saveHeroSlides(year, next, festivalId);
}

export function moveHeroSlide(year, slideId, delta, festivalId = 'ganesh') {
  const existing = [...getHeroSlides(year, festivalId)];
  const idx = existing.findIndex((s) => s.id === slideId);
  if (idx < 0) return existing;
  const target = idx + delta;
  if (target < 0 || target >= existing.length) return existing;
  const [item] = existing.splice(idx, 1);
  existing.splice(target, 0, item);
  return saveHeroSlides(year, existing, festivalId);
}

export function deleteHeroSlide(year, slideId, festivalId = 'ganesh') {
  const existing = getHeroSlides(year, festivalId);
  return saveHeroSlides(year, existing.filter((s) => s.id !== slideId), festivalId);
}

export function clearHeroSlides(year, festivalId = 'ganesh') {
  return saveHeroSlides(year, [], festivalId);
}
