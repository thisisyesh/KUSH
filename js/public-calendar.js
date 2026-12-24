// KUSH — Public Events Calendar (General People View Only)
import { escapeHTML, getFestivalYears } from './constants.js';
import { ICONS } from './icons.js';
import {
  EVENT_CATEGORIES,
  getEvents,
  saveEvents,
  getPublicVideo,
  savePublicVideo,
  clearPublicVideo,
  formatEventDateParts,
  categoryBadgeClass,
  buildMonthGridHTML
} from './events.js';
import { consumeSyncLinkParam, pullEventsFromCloud, pullPublicVideoFromCloud } from './sync.js';

const APP_ROOT = new URL('../', import.meta.url).href;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${APP_ROOT}sw.js`, { scope: APP_ROOT, updateViaCache: 'none' }).catch(() => {});
}

const state = {
  year: Number(localStorage.getItem('kush_active_year')) || 2026,
  category: 'all',
  selectedDate: '',
  monthIndex: 8 // September by default, auto-syncs to first event month
};

function iconSpan(name) {
  return `<span class="icon">${ICONS[name] || ''}</span>`;
}

function syncDefaultMonth() {
  const all = getEvents(state.year);
  if (all.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(all[0].date)) {
    state.monthIndex = Number(all[0].date.split('-')[1]) - 1;
  } else {
    state.monthIndex = 8;
  }
}

function populateYears() {
  const sel = document.getElementById('pub-year-select');
  const years = getFestivalYears();
  sel.innerHTML = years.map((y) => `<option value="${y}">KUSH ${y}</option>`).join('');
  sel.value = String(state.year);
}

function render() {
  const allEvents = getEvents(state.year);
  const filtered = allEvents.filter((e) => {
    if (state.category !== 'all' && e.category !== state.category) return false;
    if (state.selectedDate && e.date !== state.selectedDate) return false;
    return true;
  });

  const video = getPublicVideo(state.year);

  const root = document.getElementById('public-calendar-root');
  root.innerHTML = `
    <div class="treasury-hero">
      <div class="treasury-main">
        <div>
          <div class="treasury-eyebrow">Om Sri Ganeshaya Namaha</div>
          <h1 class="page-title" style="font-size:1.75rem;margin-top:4px;">KUSH ${state.year} Events Calendar</h1>
          <p class="page-subtitle" style="margin-top:6px;">
            Kummarathopu Usthava Samithi Hungama — festival poojas, Annadanam timings, cultural programs &amp; Nimajjanam schedule.
          </p>
        </div>
        <div class="hero-meta">
          <span><strong>${allEvents.length}</strong> scheduled ${allEvents.length === 1 ? 'event' : 'events'}</span>
          ${state.selectedDate ? `<button type="button" class="btn btn-secondary btn-sm" id="clear-date-filter">Showing ${escapeHTML(formatEventDateParts(state.selectedDate).full)} ✕</button>` : ''}
        </div>
      </div>
      <div class="treasury-art">
        <img src="${APP_ROOT}assets/ganesha-banner.png" alt="KUSH Official Logo" />
      </div>
    </div>

    ${video ? `
      <div class="card video-feature-card">
        <div class="section-header" style="margin-bottom:12px;">
          <div>
            <h3 class="section-title">${iconSpan('video')} ${escapeHTML(video.title || `KUSH ${state.year} Featured Video`)}</h3>
            <p class="kpi-sub">Shared by KUSH Team</p>
          </div>
          <span class="badge badge-brand">YouTube</span>
        </div>
        <div class="video-embed-wrap">
          <iframe
            src="https://www.youtube.com/embed/${escapeHTML(video.videoId)}?rel=0"
            title="${escapeHTML(video.title || 'KUSH YouTube Video')}"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowfullscreen
          ></iframe>
        </div>
      </div>
    ` : ''}

    <div class="public-cal-layout">
      <div class="card">
        <h3 class="section-title" style="margin-bottom:10px;">Festival Calendar</h3>
        ${buildMonthGridHTML(state.year, state.monthIndex, allEvents, state.selectedDate)}
        <p class="kpi-sub" style="margin-top:10px;">Tap any highlighted date to filter that day's events.</p>
      </div>

      <div class="card">
        <div class="section-header" style="margin-bottom:14px;">
          <div>
            <h3 class="section-title">Festival Schedule (${filtered.length})</h3>
            <p class="kpi-sub">All times in IST • Kummarathopu Pandal</p>
          </div>
          <div class="segmented-bar" id="pub-cat-filter">
            <button type="button" class="seg-btn ${state.category === 'all' ? 'active' : ''}" data-cat="all">All</button>
            ${EVENT_CATEGORIES.map((c) => `
              <button type="button" class="seg-btn ${state.category === c ? 'active' : ''}" data-cat="${escapeHTML(c)}">${escapeHTML(c)}</button>
            `).join('')}
          </div>
        </div>

        <div class="event-list">
          ${filtered.length === 0 ? `
            <div style="text-align:center;padding:36px 16px;color:var(--ink-3);">
              <p>No events scheduled for this selection yet.</p>
              ${(state.selectedDate || state.category !== 'all') ? '<button type="button" class="btn btn-secondary btn-sm" id="reset-pub-filters" style="margin-top:10px;">Show All Events</button>' : ''}
            </div>
          ` : filtered.map((e) => {
            const dp = formatEventDateParts(e.date);
            return `
              <article class="event-card ${e.featured ? 'featured' : ''}">
                <div class="event-date-box">
                  <span class="event-month">${escapeHTML(dp.month)}</span>
                  <strong class="event-day">${escapeHTML(dp.day)}</strong>
                  <span class="event-wd">${escapeHTML(dp.weekday)}</span>
                </div>
                <div class="event-body">
                  <div class="event-top">
                    <h4 class="event-title">${escapeHTML(e.title)}</h4>
                    <span class="badge ${categoryBadgeClass(e.category)}">${escapeHTML(e.category)}</span>
                  </div>
                  <div class="event-meta">
                    ${e.time ? `<span>${iconSpan('clock')} ${escapeHTML(e.time)}</span>` : ''}
                    ${e.venue ? `<span>${iconSpan('pin')} ${escapeHTML(e.venue)}</span>` : ''}
                  </div>
                  ${e.description ? `<p class="event-desc">${escapeHTML(e.description)}</p>` : ''}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('cal-prev-month')?.addEventListener('click', () => {
    state.monthIndex = (state.monthIndex + 11) % 12;
    render();
  });
  document.getElementById('cal-next-month')?.addEventListener('click', () => {
    state.monthIndex = (state.monthIndex + 1) % 12;
    render();
  });
  root.querySelectorAll('[data-cal-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = btn.dataset.calDate;
      state.selectedDate = state.selectedDate === d ? '' : d;
      render();
    });
  });
  document.getElementById('clear-date-filter')?.addEventListener('click', () => {
    state.selectedDate = '';
    render();
  });
  document.getElementById('reset-pub-filters')?.addEventListener('click', () => {
    state.selectedDate = '';
    state.category = 'all';
    render();
  });
  root.querySelectorAll('#pub-cat-filter [data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.cat;
      render();
    });
  });
}

consumeSyncLinkParam();
populateYears();
syncDefaultMonth();
render();

async function refreshCloudEvents() {
  const [remoteEvents, remoteVideo] = await Promise.all([
    pullEventsFromCloud(state.year),
    pullPublicVideoFromCloud(state.year)
  ]);
  let changed = false;
  if (remoteEvents) {
    saveEvents(state.year, remoteEvents);
    syncDefaultMonth();
    changed = true;
  }
  if (remoteVideo !== undefined) {
    if (remoteVideo) savePublicVideo(state.year, remoteVideo);
    else clearPublicVideo(state.year);
    changed = true;
  }
  if (changed) render();
}
refreshCloudEvents();

document.getElementById('pub-year-select').addEventListener('change', (e) => {
  state.year = Number(e.target.value);
  state.selectedDate = '';
  localStorage.setItem('kush_active_year', String(state.year));
  syncDefaultMonth();
  render();
  refreshCloudEvents();
});

window.addEventListener('storage', (e) => {
  if (e.key === 'kush_events_v1' || e.key === 'kush_public_video_v1') render();
});
