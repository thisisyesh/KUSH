// KUSH — Public Events Calendar (Follows Active Live Festival & Theme)
import { escapeHTML, getFestivalYears } from './constants.js';
import { ICONS } from './icons.js';
import {
  getActiveFestival,
  saveFestivals,
  setActiveFestival,
  applyFestivalTheme
} from './festivals.js';
import {
  EVENT_CATEGORIES,
  getEvents,
  saveEvents,
  getPublicVideos,
  savePublicVideos,
  bindVideoPlayButtons,
  formatEventDateParts,
  categoryBadgeClass,
  buildMonthGridHTML
} from './events.js';
import {
  consumeSyncLinkParam,
  pullFestivalConfigFromCloud,
  pullEventsFromCloud,
  pullPublicVideosFromCloud
} from './sync.js';

const APP_ROOT = new URL('../', import.meta.url).href;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${APP_ROOT}sw.js`, { scope: APP_ROOT, updateViaCache: 'none' }).catch(() => {});
}

const initialFest = getActiveFestival();
const state = {
  festivalId: initialFest.id,
  year: Number(localStorage.getItem('kush_active_year')) || initialFest.year || 2026,
  category: 'all',
  selectedDate: '',
  monthIndex: 8
};

function iconSpan(name) {
  return `<span class="icon">${ICONS[name] || ''}</span>`;
}

function syncDefaultMonth() {
  const all = getEvents(state.year, state.festivalId);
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
  const fest = getActiveFestival();
  state.festivalId = fest.id;
  applyFestivalTheme(fest);
  document.title = `KUSH — ${fest.name} Events Calendar`;

  const subEl = document.querySelector('.public-brand .brand-sub');
  if (subEl) subEl.textContent = fest.name;

  const allEvents = getEvents(state.year, fest.id);
  const filtered = allEvents.filter((e) => {
    if (state.category !== 'all' && e.category !== state.category) return false;
    if (state.selectedDate && e.date !== state.selectedDate) return false;
    return true;
  });
  const videos = getPublicVideos(state.year, fest.id);

  const root = document.getElementById('public-calendar-root');
  root.innerHTML = `
    <div class="treasury-hero">
      <div class="treasury-main">
        <div>
          <div class="treasury-eyebrow">${escapeHTML(fest.mantra)}</div>
          <h1 class="page-title" style="font-size:1.75rem;margin-top:4px;">KUSH ${escapeHTML(fest.name)} ${state.year}</h1>
          <p class="page-subtitle" style="margin-top:6px;">${escapeHTML(fest.tagline)}</p>
        </div>
        <div class="hero-meta">
          <span><strong>${allEvents.length}</strong> scheduled ${allEvents.length === 1 ? 'event' : 'events'}</span>
          ${state.selectedDate ? `<button type="button" class="btn btn-secondary btn-sm" id="clear-date-filter">Showing ${escapeHTML(formatEventDateParts(state.selectedDate).full)} ✕</button>` : ''}
        </div>
      </div>
      <div class="treasury-art">
        <img src="${APP_ROOT}assets/ganesha-icon.png?v=22" alt="KUSH Official Logo" />
      </div>
    </div>

    ${videos.length > 0 ? `
      <div class="card video-feature-card">
        <div class="video-sec-head">
          <div>
            <h3 class="section-title">${iconSpan('video')} ${videos.length === 1 ? escapeHTML(videos[0].title || `${fest.name} ${state.year} Video`) : `${escapeHTML(fest.name)} Videos`}</h3>
            <p class="kpi-sub">Shared by KUSH Team • Tap to play</p>
          </div>
          <span class="badge badge-brand">${videos.length === 1 ? 'YouTube' : `${videos.length} Videos`}</span>
        </div>
        <div class="video-gallery-grid ${videos.length > 1 ? 'multi' : ''}">
          ${videos.map((v, idx) => `
            <div class="video-card-item" data-vid-item="${escapeHTML(v.videoId)}">
              <div class="video-embed-wrap">
                <button
                  type="button"
                  class="video-thumb-btn"
                  data-play-vid="${escapeHTML(v.videoId)}"
                  data-play-title="${escapeHTML(v.title || `KUSH Video ${idx + 1}`)}"
                  aria-label="Play ${escapeHTML(v.title || `Festival Video ${idx + 1}`)}"
                >
                  <img
                    src="https://i.ytimg.com/vi/${escapeHTML(v.videoId)}/hqdefault.jpg"
                    alt="${escapeHTML(v.title || `Festival Video ${idx + 1}`)}"
                    class="video-thumb-img"
                    loading="lazy"
                  />
                  <div class="video-thumb-scrim">
                    <span class="video-play-pill">
                      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><polygon points="8 5 19 12 8 19 8 5"></polygon></svg>
                    </span>
                  </div>
                </button>
              </div>
              ${(videos.length > 1 || v.title) ? `
                <div class="video-item-footer">
                  <div class="video-item-title">${escapeHTML(v.title || `Festival Video ${idx + 1}`)}</div>
                  ${videos.length > 1 ? `<span class="video-item-index">${idx + 1} / ${videos.length}</span>` : ''}
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
        ${videos.length > 1 ? `<div class="video-swipe-hint">Swipe sideways for more videos →</div>` : ''}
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
            <p class="kpi-sub">All times in IST • ${escapeHTML(fest.venue || 'Kummarathopu Pandal')}</p>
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

  bindVideoPlayButtons(root);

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
  const cloudFest = await pullFestivalConfigFromCloud();
  let changed = false;
  if (cloudFest) {
    saveFestivals(cloudFest.festivals);
    if (cloudFest.activeFestivalId) {
      const active = setActiveFestival(cloudFest.activeFestivalId);
      state.festivalId = active.id;
      if (active.year) state.year = active.year;
    }
    syncDefaultMonth();
    changed = true;
  }

  const [remoteEvents, remoteVideos] = await Promise.all([
    pullEventsFromCloud(state.year, state.festivalId),
    pullPublicVideosFromCloud(state.year, state.festivalId)
  ]);
  if (remoteEvents) {
    saveEvents(state.year, remoteEvents, state.festivalId);
    syncDefaultMonth();
    changed = true;
  }
  if (remoteVideos !== undefined) {
    savePublicVideos(state.year, remoteVideos, state.festivalId);
    changed = true;
  }
  if (changed) {
    populateYears();
    render();
  }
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
  if (['kush_events_v1', 'kush_public_video_v1', 'kush_festivals_v1', 'kush_active_festival_v1'].includes(e.key)) {
    syncDefaultMonth();
    render();
  }
});
