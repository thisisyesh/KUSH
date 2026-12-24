// KUSH — Public Events Calendar (Follows Active Live Festival & Theme)
import { escapeHTML, getFestivalYears } from './constants.js';
import { ICONS } from './icons.js';
import { createInstallController } from './install.js';
import { getTeluguDayInfo } from './telugu-calendar.js';
import { tr, translateCategory, translateTeluguText, renderLangToggleHTML, bindLangToggle } from './i18n.js';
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
const todayNow = new Date();
const state = {
  festivalId: initialFest.id,
  year: Number(localStorage.getItem('kush_active_year')) || todayNow.getFullYear(),
  category: 'all',
  selectedDate: '',
  monthIndex: todayNow.getMonth(),
  activeSlideIndex: 0
};
let slideAutoTimer = null;

const installCtl = createInstallController({
  storageKey: 'kush_install_dismissed_public',
  appRoot: APP_ROOT,
  headerBtnId: 'pub-install-header-btn',
  titleKey: 'install_title_public',
  subtitleKey: 'install_sub_public',
  title: 'Install KUSH on Home Screen',
  subtitle: 'Get a 1-tap shortcut for live festival photos, videos & schedule',
  onUpdate: () => render()
});

function iconSpan(name) {
  return `<span class="icon">${ICONS[name] || ''}</span>`;
}

function syncDefaultMonth() {
  // Keep calendar defaulting to Today's month unless user explicitly navigated away
  if (state.monthIndex < 0 || state.monthIndex > 11) {
    state.monthIndex = new Date().getMonth();
  }
}

function populateYears() {
  const sel = document.getElementById('pub-year-select');
  const years = getFestivalYears();
  sel.innerHTML = years.map((y) => `<option value="${y}">KUSH ${y}</option>`).join('');
  sel.value = String(state.year);
}

function renderLangSlot() {
  const slot = document.getElementById('pub-lang-slot');
  if (!slot) return;
  slot.innerHTML = renderLangToggleHTML('pub');
  bindLangToggle(slot, () => {
    installCtl.syncHeaderButton();
    render();
  });
}

function render() {
  renderLangSlot();
  const fest = getActiveFestival();
  state.festivalId = fest.id;
  applyFestivalTheme(fest);
  document.title = `KUSH — ${fest.name} ${tr('events_calendar', 'Events Calendar')}`;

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

  const root = document.getElementById('public-calendar-root');
  root.innerHTML = `
    ${installCtl.renderBannerHTML()}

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
            <h3 class="section-title">${iconSpan('video')} ${escapeHTML(fest.name)} ${escapeHTML(tr('festival_videos', 'Videos'))}</h3>
            <p class="kpi-sub">${escapeHTML(tr('tap_watch_yt', 'Shared by KUSH Team • Tap any video to watch on YouTube'))}</p>
          </div>
          <span class="badge badge-brand">${videos.length === 1 ? 'YouTube' : `${videos.length} ${escapeHTML(tr('videos_word', 'Videos'))}`}</span>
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
                  <span class="video-watch-chip">${escapeHTML(tr('watch_yt_chip', 'Watch ↗'))}</span>
                </div>
              </a>
            `;
          }).join('')}
        </div>
        ${videos.length > 1 ? `<div class="video-swipe-hint">${escapeHTML(tr('swipe_more_videos', 'Swipe sideways for more videos →'))}</div>` : ''}
      </div>
    ` : ''}

    <div class="public-cal-layout">
      <div class="card">
        <h3 class="section-title" style="margin-bottom:10px;">${escapeHTML(tr('telugu_festival_cal', 'Telugu & Festival Calendar'))}</h3>
        ${buildMonthGridHTML(state.year, state.monthIndex, allEvents, state.selectedDate)}
      </div>

      <div class="card">
        <div class="section-header" style="margin-bottom:14px;">
          <div>
            <h3 class="section-title">${escapeHTML(tr('festival_schedule', 'Festival Schedule'))} (${filtered.length})</h3>
            <p class="kpi-sub">${escapeHTML(tr('all_times_ist', 'All times in IST • Kummarathopu Pandal'))}</p>
          </div>
          <div class="segmented-bar" id="pub-cat-filter">
            <button type="button" class="seg-btn ${state.category === 'all' ? 'active' : ''}" data-cat="all">${escapeHTML(tr('all', 'All'))}</button>
            ${EVENT_CATEGORIES.map((c) => `
              <button type="button" class="seg-btn ${state.category === c ? 'active' : ''}" data-cat="${escapeHTML(c)}">${escapeHTML(translateCategory(c))}</button>
            `).join('')}
          </div>
        </div>

        <div class="event-list">
          ${filtered.length === 0 ? `
            <div style="text-align:center;padding:36px 16px;color:var(--ink-3);">
              ${state.selectedDate && getTeluguDayInfo(state.selectedDate).hasAny ? `
                <p style="font-weight:700;color:var(--brand);margin-bottom:6px;">${escapeHTML(getTeluguDayInfo(state.selectedDate).labels.map((l) => translateTeluguText(l)).join(' • '))}</p>
                <p>${escapeHTML(tr('no_pandal_event_day', 'No KUSH Pandal event added on this date yet.'))}</p>
              ` : `<p>${escapeHTML(tr('no_events_selection', 'No events scheduled for this selection yet.'))}</p>`}
              ${(state.selectedDate || state.category !== 'all') ? `<button type="button" class="btn btn-secondary btn-sm" id="reset-pub-filters" style="margin-top:10px;">${escapeHTML(tr('show_all_events', 'Show All Events'))}</button>` : ''}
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
                    <span class="badge ${categoryBadgeClass(e.category)}">${escapeHTML(translateCategory(e.category))}</span>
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

  installCtl.syncHeaderButton();
  installCtl.bindEvents(root);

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
  document.getElementById('cal-jump-today')?.addEventListener('click', () => {
    const now = new Date();
    state.year = now.getFullYear();
    state.monthIndex = now.getMonth();
    state.selectedDate = '';
    populateYears();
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
