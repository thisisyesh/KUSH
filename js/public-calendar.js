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
  getHeroSlides,
  saveHeroSlides,
  formatEventDateParts,
  categoryBadgeClass,
  buildMonthGridHTML
} from './events.js';
import {
  consumeSyncLinkParam,
  pullFestivalConfigFromCloud,
  pullEventsFromCloud,
  pullPublicVideosFromCloud,
  pullHeroSlidesFromCloud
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
  monthIndex: 8,
  activeVideoIndex: 0,
  playingVideoId: '',
  activeSlideIndex: 0
};
let slideAutoTimer = null;

function closeCinemaVideoModal() {
  const ov = document.getElementById('video-cinema-overlay');
  if (!ov) return;
  ov.classList.add('hidden');
  ov.innerHTML = '';
}

function openCinemaVideoModal(video, titleText) {
  let ov = document.getElementById('video-cinema-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'video-cinema-overlay';
    ov.className = 'video-cinema-overlay hidden';
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => {
      if (e.target === ov) closeCinemaVideoModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeCinemaVideoModal();
    });
  }
  ov.innerHTML = `
    <div class="video-cinema-dialog" role="dialog" aria-modal="true" aria-label="${escapeHTML(titleText)}">
      <div class="video-cinema-head">
        <div class="video-cinema-title">${escapeHTML(titleText)}</div>
        <button type="button" class="video-cinema-close" id="video-cinema-close" aria-label="Close">✕</button>
      </div>
      <div class="video-embed-wrap">
        <iframe
          src="https://www.youtube.com/embed/${escapeHTML(video.videoId)}?autoplay=1&rel=0&playsinline=1"
          title="${escapeHTML(titleText)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen
        ></iframe>
      </div>
    </div>
  `;
  ov.classList.remove('hidden');
  document.getElementById('video-cinema-close')?.addEventListener('click', closeCinemaVideoModal);
}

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
  if (state.activeVideoIndex >= videos.length) state.activeVideoIndex = 0;
  if (state.activeVideoIndex < 0) state.activeVideoIndex = 0;
  const activeVideo = videos[state.activeVideoIndex] || null;
  const activeTitle = activeVideo ? (activeVideo.title || `${fest.name} ${state.year} Video ${state.activeVideoIndex + 1}`) : '';
  const isPlayingActive = Boolean(activeVideo && state.playingVideoId === activeVideo.videoId);

  const slides = getHeroSlides(state.year, fest.id);
  const displaySlides = slides.length > 0
    ? slides
    : [{
        id: 'default-kush-banner',
        dataUrl: `${APP_ROOT}assets/ganesha-banner.png`,
        caption: `KUSH ${fest.name} ${state.year}`
      }];
  if (state.activeSlideIndex >= displaySlides.length) state.activeSlideIndex = 0;
  if (state.activeSlideIndex < 0) state.activeSlideIndex = 0;

  if (slideAutoTimer) {
    clearInterval(slideAutoTimer);
    slideAutoTimer = null;
  }

  const root = document.getElementById('public-calendar-root');
  root.innerHTML = `
    <section class="hero-slideshow-card" id="hero-slideshow" aria-label="Festival Photo Slideshow">
      <div class="hero-slideshow-viewport">
        <div class="hero-slide-pill">${escapeHTML(`KUSH ${fest.name} ${state.year}`)}</div>
        ${displaySlides.length > 1 ? `<div class="hero-slide-count" id="hero-slide-count">${state.activeSlideIndex + 1} / ${displaySlides.length}</div>` : ''}

        ${displaySlides.map((s, idx) => `
          <div class="hero-slide ${idx === state.activeSlideIndex ? 'active' : ''}" data-slide-idx="${idx}">
            <img src="${escapeHTML(s.dataUrl)}" alt="${escapeHTML(s.caption || `KUSH ${fest.name} Photo ${idx + 1}`)}" />
            ${s.caption ? `
              <div class="hero-slide-scrim">
                <div class="hero-slide-caption">${escapeHTML(s.caption)}</div>
              </div>
            ` : ''}
          </div>
        `).join('')}

        ${displaySlides.length > 1 ? `
          <button type="button" class="hero-slide-nav hero-slide-prev" id="hero-slide-prev" aria-label="Previous photo">${iconSpan('chevronLeft')}</button>
          <button type="button" class="hero-slide-nav hero-slide-next" id="hero-slide-next" aria-label="Next photo">${iconSpan('chevronRight')}</button>
          <div class="hero-slide-dots" id="hero-slide-dots">
            ${displaySlides.map((_, idx) => `
              <button type="button" class="hero-slide-dot ${idx === state.activeSlideIndex ? 'active' : ''}" data-dot-idx="${idx}" aria-label="Go to slide ${idx + 1}"></button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    </section>

    ${activeVideo ? `
      <div class="card video-feature-card">
        <div class="video-sec-head">
          <div>
            <h3 class="section-title">${iconSpan('video')} ${escapeHTML(fest.name)} Videos</h3>
            <p class="kpi-sub">Shared by KUSH Team • Tap to play full-width</p>
          </div>
          <span class="badge badge-brand">${videos.length === 1 ? 'YouTube' : `${videos.length} Videos`}</span>
        </div>

        <div class="video-stage">
          <div class="video-embed-wrap video-stage-frame">
            ${isPlayingActive ? `
              <iframe
                src="https://www.youtube.com/embed/${escapeHTML(activeVideo.videoId)}?autoplay=1&rel=0&playsinline=1"
                title="${escapeHTML(activeTitle)}"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowfullscreen
              ></iframe>
            ` : `
              <button
                type="button"
                class="video-thumb-btn"
                id="pub-stage-play-btn"
                aria-label="Play ${escapeHTML(activeTitle)}"
              >
                <img
                  src="https://i.ytimg.com/vi/${escapeHTML(activeVideo.videoId)}/hqdefault.jpg"
                  alt="${escapeHTML(activeTitle)}"
                  class="video-thumb-img"
                />
                <div class="video-thumb-scrim">
                  <span class="video-play-pill video-play-pill-lg">
                    <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><polygon points="8 5 19 12 8 19 8 5"></polygon></svg>
                  </span>
                </div>
              </button>
            `}
          </div>

          <div class="video-stage-bar">
            <div class="video-stage-meta">
              <div class="video-stage-title">${escapeHTML(activeTitle)}</div>
              ${videos.length > 1 ? `<span class="video-item-index">Video ${state.activeVideoIndex + 1} of ${videos.length}</span>` : ''}
            </div>
            <div class="video-stage-actions">
              <button type="button" class="btn btn-secondary btn-sm" id="pub-video-cinema-btn">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
                Large View
              </button>
            </div>
          </div>
        </div>

        ${videos.length > 1 ? `
          <div class="video-playlist-strip" role="list" aria-label="Festival video playlist">
            ${videos.map((v, idx) => {
              const isAct = idx === state.activeVideoIndex;
              const cap = v.title || `Festival Video ${idx + 1}`;
              return `
                <button
                  type="button"
                  role="listitem"
                  class="video-playlist-item ${isAct ? 'active' : ''}"
                  data-vid-index="${idx}"
                >
                  <div class="video-playlist-thumb">
                    <img src="https://i.ytimg.com/vi/${escapeHTML(v.videoId)}/hqdefault.jpg" alt="${escapeHTML(cap)}" loading="lazy" />
                    <span class="video-playlist-num">${idx + 1}</span>
                  </div>
                  <div class="video-playlist-cap">${escapeHTML(cap)}</div>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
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

  const goToSlide = (nextIdx) => {
    if (displaySlides.length <= 1) return;
    const total = displaySlides.length;
    state.activeSlideIndex = ((nextIdx % total) + total) % total;
    root.querySelectorAll('.hero-slide').forEach((el, i) => {
      el.classList.toggle('active', i === state.activeSlideIndex);
    });
    root.querySelectorAll('.hero-slide-dot').forEach((el, i) => {
      el.classList.toggle('active', i === state.activeSlideIndex);
    });
    const cnt = document.getElementById('hero-slide-count');
    if (cnt) cnt.textContent = `${state.activeSlideIndex + 1} / ${total}`;
  };

  if (displaySlides.length > 1) {
    const startAuto = () => {
      if (slideAutoTimer) clearInterval(slideAutoTimer);
      slideAutoTimer = setInterval(() => goToSlide(state.activeSlideIndex + 1), 4500);
    };
    const stopAuto = () => {
      if (slideAutoTimer) {
        clearInterval(slideAutoTimer);
        slideAutoTimer = null;
      }
    };
    startAuto();

    const deck = document.getElementById('hero-slideshow');
    deck?.addEventListener('mouseenter', stopAuto);
    deck?.addEventListener('mouseleave', startAuto);
    let touchStartX = 0;
    deck?.addEventListener('touchstart', (e) => {
      touchStartX = e.touches?.[0]?.clientX || 0;
      stopAuto();
    }, { passive: true });
    deck?.addEventListener('touchend', (e) => {
      const dx = (e.changedTouches?.[0]?.clientX || 0) - touchStartX;
      if (Math.abs(dx) > 40) goToSlide(state.activeSlideIndex + (dx < 0 ? 1 : -1));
      startAuto();
    }, { passive: true });

    document.getElementById('hero-slide-prev')?.addEventListener('click', () => {
      stopAuto();
      goToSlide(state.activeSlideIndex - 1);
      startAuto();
    });
    document.getElementById('hero-slide-next')?.addEventListener('click', () => {
      stopAuto();
      goToSlide(state.activeSlideIndex + 1);
      startAuto();
    });
    root.querySelectorAll('.hero-slide-dot[data-dot-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopAuto();
        goToSlide(Number(btn.dataset.dotIdx));
        startAuto();
      });
    });
  }

  document.getElementById('pub-stage-play-btn')?.addEventListener('click', () => {
    if (!activeVideo) return;
    state.playingVideoId = activeVideo.videoId;
    render();
  });

  document.getElementById('pub-video-cinema-btn')?.addEventListener('click', () => {
    if (activeVideo) openCinemaVideoModal(activeVideo, activeTitle);
  });

  root.querySelectorAll('.video-playlist-item[data-vid-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.vidIndex);
      if (Number.isNaN(idx) || !videos[idx]) return;
      state.activeVideoIndex = idx;
      state.playingVideoId = videos[idx].videoId;
      render();
    });
  });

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

  const [remoteEvents, remoteVideos, remoteSlides] = await Promise.all([
    pullEventsFromCloud(state.year, state.festivalId),
    pullPublicVideosFromCloud(state.year, state.festivalId),
    pullHeroSlidesFromCloud(state.year, state.festivalId)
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
  if (remoteSlides !== undefined) {
    saveHeroSlides(state.year, remoteSlides, state.festivalId);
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
  if (['kush_events_v1', 'kush_public_video_v1', 'kush_public_slides_v1', 'kush_festivals_v1', 'kush_active_festival_v1'].includes(e.key)) {
    syncDefaultMonth();
    render();
  }
});
