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
  activeSlideIndex: 0,
  installDismissed: sessionStorage.getItem('kush_install_dismissed') === '1',
  installHint: ''
};
let slideAutoTimer = null;
let deferredInstallPrompt = null;

function isAppStandalone() {
  return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;
}

function isIosSafari() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}

async function triggerInstallShortcut() {
  if (deferredInstallPrompt) {
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice?.outcome === 'accepted') {
        state.installDismissed = true;
        state.installHint = '';
        render();
        return;
      }
    } catch {
      // fall through to manual hint
    }
  }
  state.installDismissed = false;
  state.installHint = isIosSafari()
    ? 'In Safari: tap the Share button at the bottom, then choose "Add to Home Screen".'
    : 'In your browser menu (⋮), tap "Install app" or "Add to Home screen".';
  render();
}

function syncInstallHeaderBtn() {
  const btn = document.getElementById('pub-install-header-btn');
  if (!btn) return;
  btn.classList.toggle('hidden', isAppStandalone());
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  state.installHint = '';
  syncInstallHeaderBtn();
  render();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  state.installDismissed = true;
  state.installHint = '';
  syncInstallHeaderBtn();
  render();
});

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

  const slides = getHeroSlides(state.year, fest.id);
  const displaySlides = slides.length > 0
    ? slides
    : [{
        id: 'default-kush-banner',
        dataUrl: `${APP_ROOT}assets/ganesha-banner.webp`,
        caption: '',
        isDefault: true
      }];
  if (state.activeSlideIndex >= displaySlides.length) state.activeSlideIndex = 0;
  if (state.activeSlideIndex < 0) state.activeSlideIndex = 0;

  if (slideAutoTimer) {
    clearInterval(slideAutoTimer);
    slideAutoTimer = null;
  }

  const showInstallBanner = !isAppStandalone() && !state.installDismissed;

  const root = document.getElementById('public-calendar-root');
  root.innerHTML = `
    ${showInstallBanner ? `
      <div class="install-banner-card" id="pub-install-banner">
        <div class="install-banner-main">
          <img src="${APP_ROOT}assets/ganesha-icon.png?v=22" alt="KUSH" class="install-banner-icon" />
          <div class="install-banner-copy">
            <strong>Install KUSH on Home Screen</strong>
            <span>${escapeHTML(state.installHint || 'Get a 1-tap shortcut for live festival photos, videos & schedule')}</span>
          </div>
        </div>
        <div class="install-banner-actions">
          <button type="button" class="btn btn-primary btn-sm" id="pub-install-btn">${iconSpan('download')} Install App</button>
          <button type="button" class="install-banner-close" id="pub-install-dismiss" aria-label="Dismiss install prompt">✕</button>
        </div>
      </div>
    ` : ''}

    <div class="sacred-mantra-lintel" aria-label="Auspicious Invocation">
      <span class="sacred-rule"></span>
      <span class="sacred-mantra-text">ॐ • ${escapeHTML(fest.mantra)} • ॐ</span>
      <span class="sacred-rule"></span>
    </div>

    <section class="hero-slideshow-card" id="hero-slideshow" aria-label="Festival Photo Slideshow">
      <div class="hero-slideshow-viewport">
        <div class="hero-slide-pill">${escapeHTML(`KUSH ${fest.name} ${state.year}`)}</div>
        ${displaySlides.length > 1 ? `<div class="hero-slide-count" id="hero-slide-count">${state.activeSlideIndex + 1} / ${displaySlides.length}</div>` : ''}

        ${displaySlides.map((s, idx) => `
          <div class="hero-slide ${idx === state.activeSlideIndex ? 'active' : ''} ${s.isDefault ? 'is-default' : ''}" data-slide-idx="${idx}">
            <img src="${escapeHTML(s.dataUrl)}" alt="${escapeHTML(s.caption || `KUSH ${fest.name} Photo ${idx + 1}`)}" ${idx === state.activeSlideIndex ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" />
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

    ${videos.length > 0 ? `
      <div class="card video-feature-card">
        <div class="video-sec-head">
          <div>
            <h3 class="section-title">${iconSpan('video')} ${escapeHTML(fest.name)} Videos</h3>
            <p class="kpi-sub">Shared by KUSH Team • Tap any video to watch on YouTube</p>
          </div>
          <span class="badge badge-brand">${videos.length === 1 ? 'YouTube' : `${videos.length} Videos`}</span>
        </div>
        <div class="video-gallery-grid ${videos.length > 1 ? 'multi' : ''}">
          ${videos.map((v, idx) => {
            const watchUrl = v.url || `https://www.youtube.com/watch?v=${v.videoId}`;
            const titleText = v.title || `Festival Video ${idx + 1}`;
            return `
              <a
                class="video-card-item video-card-link"
                href="${escapeHTML(watchUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Watch ${escapeHTML(titleText)} on YouTube"
              >
                <div class="video-embed-wrap">
                  <div class="video-thumb-btn">
                    <img
                      src="https://i.ytimg.com/vi/${escapeHTML(v.videoId)}/hqdefault.jpg"
                      alt="${escapeHTML(titleText)}"
                      class="video-thumb-img"
                      loading="lazy"
                    />
                    <div class="video-thumb-scrim">
                      <span class="video-play-pill">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><polygon points="8 5 19 12 8 19 8 5"></polygon></svg>
                      </span>
                    </div>
                  </div>
                </div>
                <div class="video-item-footer">
                  <div class="video-item-title">${escapeHTML(titleText)}</div>
                  <span class="video-watch-chip">Watch ↗</span>
                </div>
              </a>
            `;
          }).join('')}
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

    <footer class="sacred-footer">
      <div class="sacred-footer-divider"><span>✦</span></div>
      <p class="sacred-footer-blessing">${escapeHTML(fest.blessing || 'May Lord Ganesha bless you and your family with peace & prosperity!')}</p>
      <div class="sacred-footer-sub">Kummarathopu Usthava Samithi Hungama • ${escapeHTML(fest.venue || 'KUSH Pandal')}</div>
    </footer>
  `;

  syncInstallHeaderBtn();
  document.getElementById('pub-install-btn')?.addEventListener('click', triggerInstallShortcut);
  document.getElementById('pub-install-dismiss')?.addEventListener('click', () => {
    state.installDismissed = true;
    sessionStorage.setItem('kush_install_dismissed', '1');
    render();
  });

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
  const initialFestId = state.festivalId;
  const initialYear = state.year;
  const [cloudFest, remoteEvents, remoteVideos, remoteSlides] = await Promise.all([
    pullFestivalConfigFromCloud(),
    pullEventsFromCloud(initialYear, initialFestId),
    pullPublicVideosFromCloud(initialYear, initialFestId),
    pullHeroSlidesFromCloud(initialYear, initialFestId)
  ]);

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

  if (state.festivalId !== initialFestId || state.year !== initialYear) {
    const [fEvents, fVideos, fSlides] = await Promise.all([
      pullEventsFromCloud(state.year, state.festivalId),
      pullPublicVideosFromCloud(state.year, state.festivalId),
      pullHeroSlidesFromCloud(state.year, state.festivalId)
    ]);
    if (fEvents) { saveEvents(state.year, fEvents, state.festivalId); syncDefaultMonth(); changed = true; }
    if (fVideos !== undefined) { savePublicVideos(state.year, fVideos, state.festivalId); changed = true; }
    if (fSlides !== undefined) { saveHeroSlides(state.year, fSlides, state.festivalId); changed = true; }
  } else {
    if (remoteEvents) { saveEvents(state.year, remoteEvents, state.festivalId); syncDefaultMonth(); changed = true; }
    if (remoteVideos !== undefined) { savePublicVideos(state.year, remoteVideos, state.festivalId); changed = true; }
    if (remoteSlides !== undefined) { saveHeroSlides(state.year, remoteSlides, state.festivalId); changed = true; }
  }
  if (changed) {
    populateYears();
    render();
  }
}
refreshCloudEvents();

document.getElementById('pub-install-header-btn')?.addEventListener('click', triggerInstallShortcut);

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
