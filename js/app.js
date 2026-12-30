import {
  DEFAULT_MEMBERS,
  CASH_AND_DIGITAL_MODES,
  PAYMENT_MODES,
  EXPENSE_CATEGORIES,
  DEFAULT_2026_BUDGETS,
  SPONSOR_SUBTYPES,
  MEMBER_TIERS,
  ENTRY_TYPES,
  ENTRY_TYPE_LABELS,
  formatINR,
  todayISO,
  formatDateTime,
  formatShortDate,
  normalizeMemberName,
  isCashMode,
  isNonMonetaryMode,
  isWriteOffMode,
  isTransferCategory,
  formatWhatsAppPhone,
  escapeHTML,
  getDeviceId,
  getMemberRoster,
  saveMemberRoster,
  getFestivalYears,
  addFestivalYear,
  getYearConfig,
  saveYearConfig
} from './constants.js';
import { ICONS } from './icons.js';
import { createInstallController, registerScopedServiceWorker } from './install.js';
import { tr, translateCategory, translateFestivalName, renderLangToggleHTML, bindLangToggle } from './i18n.js';
import {
  appendEntry,
  getAllEntries,
  getEntriesByYear,
  getPendingEntries,
  mergeExternalEntries
} from './db.js';
import {
  isSupabaseConfigured,
  consumeSyncLinkParam,
  pushEventsToCloud,
  pullEventsFromCloud,
  pushPublicVideoToCloud,
  pullPublicVideosFromCloud,
  pushHeroSlidesToCloud,
  pullHeroSlidesFromCloud,
  pushFestivalConfigToCloud,
  pullFestivalConfigFromCloud,
  syncWithSupabase
} from './sync.js';
import {
  FESTIVAL_THEMES,
  FESTIVAL_PRESETS,
  getFestivals,
  saveFestivals,
  getActiveFestival,
  setActiveFestival,
  upsertFestival,
  deleteFestival,
  resolveFestivalTheme,
  applyFestivalTheme,
  renderSacredHeaderHTML,
  getTeluguMantra
} from './festivals.js';
import { exportLedgerToExcel, parseMemberExcelFiles } from './excel.js';
import {
  EVENT_CATEGORIES,
  getEvents,
  saveEvents,
  upsertEvent,
  deleteEvent,
  resetSampleEvents,
  getPublicVideos,
  savePublicVideos,
  addPublicVideos,
  updatePublicVideo,
  deletePublicVideo,
  clearPublicVideo,
  parseYouTubeVideoId,
  renderVideoThumbHTML,
  getHeroSlides,
  saveHeroSlides,
  compressImageFileToDataUrl,
  addHeroSlides,
  updateHeroSlide,
  moveHeroSlide,
  deleteHeroSlide,
  clearHeroSlides,
  formatEventDateParts,
  categoryBadgeClass,
  buildMonthGridHTML
} from './events.js';

const QUICK_AMOUNTS = [101, 501, 1001, 1116, 2001, 5001];
const APP_ROOT = new URL('../', import.meta.url).href;
const isAdminRoute = window.__KUSH_ROUTE__ === 'admin' || /(?:^|\/)admin(?:\/|$)/.test(window.location.pathname);
const ADMIN_PASSWORD_KEY = 'kush_admin_password';
const DEFAULT_ADMIN_PASSWORD = 'laddu';

const initialFestival = getActiveFestival();
const state = {
  tab: 'dashboard',
  adminSubTab: 'dashboard',
  adminUnlocked: sessionStorage.getItem('kush_admin_unlocked') === '1',
  festivalId: initialFestival.id,
  year: Number(localStorage.getItem('kush_active_year')) || new Date().getFullYear(),
  memberName: localStorage.getItem('kush_member_name') || '',
  entries: [],
  pendingCount: 0,
  isSyncing: false,
  lastSyncError: '',
  // Chanda state
  chandaView: 'register', // register | vip
  chandaFilter: 'all',
  chandaSearch: '',
  chandaFrom: '',
  chandaTo: '',
  chandaSort: { key: 'date', dir: 'desc' },
  chandaCalCategory: 'all',
  chandaCalDate: '',
  chandaCalMonth: new Date().getMonth(),
  // Expenses state
  expenseView: 'list', // list | by_member | by_category | budget
  expenseSearch: '',
  expenseCatFilter: 'all',
  expenseFrom: '',
  expenseTo: '',
  expenseSort: { key: 'date', dir: 'desc' },
  // Members & Sponsors state
  memberSubTab: 'all', // all | members | laddu | annadanam | other
  memberSearch: '',
  // Audit state
  auditSearch: '',
  auditTypeFilter: 'all',
  auditMemberFilter: 'all',
  auditFrom: '',
  auditTo: '',
  highlightEntryId: '',
  consolidatedPreview: null
};

function iconSpan(name) {
  return `<span class="icon">${ICONS[name] || ''}</span>`;
}

registerScopedServiceWorker();

// Non-blocking actionable toasts (max 2 stacked)
function showToast(msg, actionLabel = '', onAction = null) {
  const container = document.getElementById('toast-container');
  while (container.children.length >= 2) {
    container.firstElementChild.remove();
  }
  const el = document.createElement('div');
  el.className = 'toast';
  const span = document.createElement('span');
  span.textContent = msg;
  el.appendChild(span);
  if (actionLabel && typeof onAction === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      el.remove();
      onAction();
    });
    el.appendChild(btn);
  }
  container.appendChild(el);
  setTimeout(() => el.remove(), actionLabel ? 4500 : 2800);
}

let modalLocked = false;

function openModal(title, html, { locked = false } = {}) {
  modalLocked = Boolean(locked);
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-close')?.classList.toggle('hidden', modalLocked);
  document.getElementById('modal-backdrop').classList.remove('hidden');
  document.body.classList.add('modal-open');
}

function closeModal(force = false) {
  if (modalLocked && !force) return;
  modalLocked = false;
  document.getElementById('modal-close')?.classList.remove('hidden');
  document.getElementById('modal-backdrop').classList.add('hidden');
  document.body.classList.remove('modal-open');
}

document.getElementById('modal-close').addEventListener('click', () => closeModal(false));
document.getElementById('modal-backdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modal-backdrop') closeModal(false);
});

// Keyboard shortcuts: Escape closes modal; c/e/t open drawers; / focuses search
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!document.getElementById('modal-backdrop').classList.contains('hidden')) {
      closeModal(false);
    }
    return;
  }
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!document.getElementById('modal-backdrop').classList.contains('hidden')) return;
  if (e.key === 'c') openChandaDrawer();
  else if (e.key === 'e') openExpenseDrawer();
  else if (isAdminRoute && e.key === 't') openTransferDrawer();
  else if (e.key === '/') {
    const search = document.querySelector('#main-content input[type="search"]');
    if (search) {
      e.preventDefault();
      search.focus();
    }
  }
});

function withSubmitLock(form, handler) {
  let busy = false;
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (busy) return;
    busy = true;
    const btn = form.querySelector('button[type="submit"]');
    const origHTML = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Saving…';
    }
    try {
      await handler(ev);
    } catch (err) {
      showToast(err?.message || 'Could not save entry');
    } finally {
      busy = false;
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origHTML;
      }
    }
  });
}

function populateYearSelector() {
  const sel = document.getElementById('year-select');
  const years = getFestivalYears();
  if (!years.includes(state.year)) addFestivalYear(state.year);
  if (!isAdminRoute) {
    const activeYear = Number(getActiveFestival().year) || new Date().getFullYear();
    state.year = activeYear;
    sel.innerHTML = `<option value="${activeYear}">KUSH ${activeYear}</option>`;
    sel.value = String(activeYear);
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  sel.innerHTML = years
    .map((y) => `<option value="${y}">KUSH ${y}</option>`)
    .join('');
  sel.value = String(state.year);
}

function buildNav() {
  if (isAdminRoute) {
    const adminQuickPill = document.getElementById('mobile-quick-pill');
    if (!state.adminUnlocked) {
      adminQuickPill?.classList.add('hidden');
      document.getElementById('desktop-nav').innerHTML = `
        <a class="nav-item" href="${APP_ROOT}chanda/" style="text-decoration:none;">
          ${iconSpan('chanda')}<span>Collector App</span>
        </a>
        <a class="nav-item" href="${APP_ROOT}home/" style="text-decoration:none;">
          ${iconSpan('calendar')}<span>Events Calendar</span>
        </a>
      `;
      document.getElementById('mobile-nav').innerHTML = `
        <a class="mobile-nav-item" href="${APP_ROOT}chanda/" style="text-decoration:none;">
          ${iconSpan('chanda')}<small>Collector</small>
        </a>
        <a class="mobile-nav-item" href="${APP_ROOT}home/" style="text-decoration:none;">
          ${iconSpan('calendar')}<small>Events</small>
        </a>
      `;
      return;
    }

    if (adminQuickPill) {
      adminQuickPill.classList.remove('hidden');
      adminQuickPill.textContent = tr('quick_entry_pill', '+ Quick Entry');
    }

    const adminItems = [
      { id: 'dashboard', label: tr('admin_nav_home', 'Home'), full: tr('admin_nav_home_full', 'Dashboard'), icon: 'home' },
      { id: 'festivals', label: tr('admin_nav_festivals', 'Festivals'), full: tr('admin_nav_festivals_full', 'Festivals & Theme'), icon: 'star' },
      { id: 'blueprint', label: tr('admin_nav_treasury', 'Treasury'), full: tr('admin_nav_treasury_full', 'Treasury Control'), icon: 'layers' },
      { id: 'expenses', label: tr('admin_nav_expenses', 'Expenses'), full: tr('admin_nav_expenses_full', 'Expenses'), icon: 'expense' },
      { id: 'settlements', label: tr('admin_nav_settle', 'Settle'), full: tr('admin_nav_settle_full', 'Settlements & Roster'), icon: 'members' },
      { id: 'consolidate', label: tr('admin_nav_excel', 'Excel'), full: tr('admin_nav_excel_full', 'Excel & Backups'), icon: 'upload' },
      { id: 'calendar', label: tr('admin_nav_events', 'Events'), full: tr('admin_nav_events_full', 'Events Calendar'), icon: 'calendar' },
      { id: 'slides', label: tr('admin_nav_slides', 'Slides'), full: tr('admin_nav_slides_full', 'Home Slideshow'), icon: 'image' },
      { id: 'audit', label: tr('admin_nav_audit', 'Audit'), full: tr('admin_nav_audit_full', 'Audit Trail'), icon: 'shield' }
    ];

    document.getElementById('desktop-nav').innerHTML = `
      ${adminItems.map((it) => `
        <button class="nav-item ${state.adminSubTab === it.id ? 'active' : ''}" data-sub="${it.id}">
          ${iconSpan(it.icon)}<span>${it.full}</span>
        </button>
      `).join('')}
      <div class="nav-divider"></div>
      <a class="nav-item" href="${APP_ROOT}chanda/" style="text-decoration:none;">
        ${iconSpan('chanda')}<span>Collector (/chanda)</span>
      </a>
      <a class="nav-item" href="${APP_ROOT}home/" style="text-decoration:none;">
        ${iconSpan('calendar')}<span>Public Calendar (/)</span>
      </a>
      <button type="button" class="nav-item" id="nav-admin-logout">
        ${iconSpan('lock')}<span>Logout</span>
      </button>
    `;

    const primaryIds = new Set(['dashboard', 'blueprint', 'expenses', 'settlements']);
    const primaryMobileItems = adminItems.filter((it) => primaryIds.has(it.id));
    const moreMobileItems = adminItems.filter((it) => !primaryIds.has(it.id));
    const isMoreActive = moreMobileItems.some((it) => it.id === state.adminSubTab);

    document.getElementById('mobile-nav').innerHTML = `
      ${primaryMobileItems.map((it) => `
        <button class="mobile-nav-item ${state.adminSubTab === it.id ? 'active' : ''}" data-sub="${it.id}">
          ${iconSpan(it.icon)}<small>${it.label}</small>
        </button>
      `).join('')}
      <button type="button" class="mobile-nav-item ${isMoreActive ? 'active' : ''}" id="mobile-admin-more-btn" aria-label="More admin options">
        ${iconSpan('more')}<small>${escapeHTML(tr('admin_nav_more', 'More'))}</small>
      </button>
    `;

    document.querySelectorAll('#desktop-nav [data-sub], #mobile-nav [data-sub]').forEach((el) => {
      el.addEventListener('click', () => {
        state.adminSubTab = el.dataset.sub;
        buildNav();
        renderCurrentTab();
      });
    });
    document.getElementById('mobile-admin-more-btn')?.addEventListener('click', () => {
      openAdminMoreModal(moreMobileItems);
    });
    document.getElementById('nav-admin-logout')?.addEventListener('click', logoutAdmin);
    return;
  }

  const items = [
    { id: 'chanda', label: tr('chanda_today_nav', 'Today'), full: tr('chanda_today_full', "Today's Collection"), icon: 'chanda' },
    { id: 'calendar', label: tr('chanda_events_nav', 'Events'), full: tr('chanda_events_full', 'Manage Events'), icon: 'calendar' },
    { id: 'videos', label: tr('chanda_videos_nav', 'Videos'), full: tr('chanda_videos_full', 'Video Links'), icon: 'video' },
    { id: 'slides', label: tr('chanda_slides_nav', 'Slides'), full: tr('chanda_slides_full', 'Home Slideshow'), icon: 'image' }
  ];

  if (!['chanda', 'calendar', 'videos', 'slides'].includes(state.tab)) {
    state.tab = 'chanda';
  }

  document.getElementById('desktop-nav').innerHTML = items.map((it) => `
    <button class="nav-item ${state.tab === it.id ? 'active' : ''}" data-tab="${it.id}">
      ${iconSpan(it.icon)}<span>${it.full}</span>
    </button>
  `).join('');

  const quickBtnHTML = `
    <button type="button" class="mobile-nav-quick" id="mobile-quick-pill" aria-label="Quick Entry">
      ${iconSpan('plus')}<small>${escapeHTML(tr('quick_btn', 'Quick'))}</small>
    </button>
  `;
  const chandaMid = Math.floor(items.length / 2);
  document.getElementById('mobile-nav').innerHTML = items
    .map((it, idx) => `${idx === chandaMid ? quickBtnHTML : ''}<button class="mobile-nav-item ${state.tab === it.id ? 'active' : ''}" data-tab="${it.id}">${iconSpan(it.icon)}<small>${it.label}</small></button>`)
    .join('');

  document.getElementById('mobile-quick-pill')?.addEventListener('click', openCollectorQuickMenu);
  document.querySelectorAll('.nav-item[data-tab], .mobile-nav-item[data-tab]').forEach((el) => {
    el.addEventListener('click', () => switchTab(el.dataset.tab));
  });
}

async function updateSyncStatusUI() {
  const pending = await getPendingEntries();
  state.pendingCount = pending.length;
}

async function runSync(silent = false) {
  if (!navigator.onLine || !isSupabaseConfigured()) {
    await updateSyncStatusUI();
    return;
  }
  state.isSyncing = true;
  state.lastSyncError = '';
  await updateSyncStatusUI();
  try {
    const res = await syncWithSupabase(state.year);
    if (res.ok) {
      await loadData();
      if (!silent && (res.pushed > 0 || res.pulled > 0)) {
        showToast(`Synced: ${res.pushed} pushed, ${res.pulled} pulled`);
      } else if (!silent) {
        showToast('Everything is up to date');
      }
    }
  } catch (err) {
    state.lastSyncError = err.message;
    if (!silent || err.message.includes('401') || err.message.includes('403') || err.message.includes('relation')) {
      showToast(`Sync issue: ${err.message}`);
    }
  } finally {
    state.isSyncing = false;
    await updateSyncStatusUI();
  }
}

window.addEventListener('online', () => {
  showToast('Online — auto-syncing pending entries');
  runSync(false);
});
window.addEventListener('offline', () => {
  showToast('Offline — entries save locally on device');
  updateSyncStatusUI();
});

async function loadData() {
  const fest = getActiveFestival();
  state.festivalId = fest.id;
  applyFestivalTheme(fest);
  state.entries = await getEntriesByYear(state.year, fest.id);
  await updateSyncStatusUI();
  renderCurrentTab();
}

function updateUserLabels() {
  if (isAdminRoute) return;
  const name = state.memberName || 'Select Member';
  const sName = document.getElementById('sidebar-user-name');
  const mLbl = document.getElementById('mobile-user-label');
  const sAva = document.getElementById('sidebar-avatar');
  if (sName) sName.textContent = name;
  if (mLbl) mLbl.textContent = name;
  if (sAva) sAva.textContent = name.charAt(0).toUpperCase();
}

// ============================================================================
// CORE ACCOUNTING ENGINE (Handles Reversals, Write-Offs, In-Kind & Transfers)
// ============================================================================
function computeStats(entries) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const reversedIds = new Set();

  const chanda = entries.filter((e) => e.entry_type === ENTRY_TYPES.CHANDA);
  const members = entries.filter((e) => e.entry_type === ENTRY_TYPES.MEMBER_DONATION);
  const sponsors = entries.filter((e) => e.entry_type === ENTRY_TYPES.SPONSOR);
  const expenses = entries.filter((e) => e.entry_type === ENTRY_TYPES.EXPENSE);
  const adjustments = entries.filter((e) => e.entry_type === ENTRY_TYPES.ADJUSTMENT);

  const sumRealized = (arr) => arr.reduce((s, e) => (isWriteOffMode(e.payment_mode) ? s : s + Number(e.amount || 0)), 0);

  let totalChanda = sumRealized(chanda);
  let totalMembers = sumRealized(members);
  let totalSponsors = sumRealized(sponsors);
  let totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  let writeOffTotal = [...chanda, ...members, ...sponsors]
    .filter((e) => isWriteOffMode(e.payment_mode))
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  let unlinkedAdj = 0;

  const modeMap = {};
  PAYMENT_MODES.forEach((m) => (modeMap[m] = { in: 0, out: 0 }));
  const ensureMode = (m) => {
    const key = m || 'Cash';
    if (!modeMap[key]) modeMap[key] = { in: 0, out: 0 };
    return modeMap[key];
  };

  [...chanda, ...members, ...sponsors].forEach((e) => {
    ensureMode(e.payment_mode).in += Number(e.amount || 0);
  });
  expenses.forEach((e) => {
    ensureMode(e.payment_mode).out += Number(e.amount || 0);
  });

  const catMap = {};
  expenses.forEach((e) => {
    const c = e.category || 'Miscellaneous';
    catMap[c] = (catMap[c] || 0) + Number(e.amount || 0);
  });

  const memberMap = {};
  const ensureMember = (m) => {
    const key = normalizeMemberName(m) || 'Unknown';
    if (!memberMap[key]) {
      memberMap[key] = { cashIn: 0, upiIn: 0, transferNet: 0, inKind: 0, collected: 0, spent: 0, count: 0 };
    }
    return memberMap[key];
  };

  [...chanda, ...members, ...sponsors].forEach((e) => {
    const amt = Number(e.amount || 0);
    const ms = ensureMember(e.member_name);
    ms.count += 1;
    if (isNonMonetaryMode(e.payment_mode)) {
      ms.inKind += amt;
    } else if (isCashMode(e.payment_mode)) {
      ms.cashIn += amt;
      ms.collected += amt;
    } else {
      ms.upiIn += amt;
      ms.collected += amt;
    }
  });
  expenses.forEach((e) => {
    const ms = ensureMember(e.member_name);
    ms.count += 1;
    ms.spent += Number(e.amount || 0);
  });

  adjustments.forEach((a) => {
    const amt = Number(a.amount || 0);

    // Internal Transfers & Cash Handovers move balances between members without changing Income/Expenses!
    if (isTransferCategory(a.category)) {
      const fromMs = ensureMember(a.member_name);
      fromMs.transferNet -= amt;
      fromMs.count += 1;
      if (a.in_kind_item) {
        const toMs = ensureMember(a.in_kind_item);
        toMs.transferNet += amt;
        toMs.count += 1;
      }
      return;
    }

    const ref = a.ref_entry_id ? byId.get(a.ref_entry_id) : null;
    if (ref) reversedIds.add(ref.id);

    const targetMode = ref?.payment_mode || a.payment_mode || 'Cash';
    const targetMember = ref?.member_name || a.member_name || 'Unknown';
    const ms = ensureMember(targetMember);

    if (ref?.entry_type === ENTRY_TYPES.EXPENSE) {
      totalExpenses -= amt;
      ensureMode(targetMode).out -= amt;
      const cat = ref.category || a.category || 'Miscellaneous';
      catMap[cat] = (catMap[cat] || 0) - amt;
      ms.spent -= amt;
    } else if (ref) {
      if (ref.entry_type === ENTRY_TYPES.CHANDA) totalChanda += amt;
      else if (ref.entry_type === ENTRY_TYPES.MEMBER_DONATION) totalMembers += amt;
      else if (ref.entry_type === ENTRY_TYPES.SPONSOR) totalSponsors += amt;
      ensureMode(targetMode).in += amt;
      if (isCashMode(targetMode)) {
        ms.cashIn += amt;
        ms.collected += amt;
      } else if (!isNonMonetaryMode(targetMode)) {
        ms.upiIn += amt;
        ms.collected += amt;
      }
    } else {
      unlinkedAdj += amt;
      if (amt >= 0) ensureMode(targetMode).in += amt;
      else ensureMode(targetMode).out += Math.abs(amt);
    }
  });

  const totalIncome = totalChanda + totalMembers + totalSponsors;
  const netBalance = totalIncome - totalExpenses + unlinkedAdj;
  const totalAdj = adjustments.reduce((s, a) => (isTransferCategory(a.category) ? s : s + Number(a.amount || 0)), 0);

  return {
    chanda, members, sponsors, expenses, adjustments,
    reversedIds,
    totalChanda, totalMembers, totalSponsors, totalExpenses, writeOffTotal, totalAdj, unlinkedAdj,
    totalIncome, netBalance,
    vipCount: chanda.filter((e) => Number(e.amount || 0) >= 1000 && !reversedIds.has(e.id)).length,
    modeMap, catMap, memberMap
  };
}

function renderModeBadge(mode) {
  if (isNonMonetaryMode(mode)) return `<span class="badge badge-inkind">${escapeHTML(mode)}</span>`;
  return `<span class="badge ${isCashMode(mode) ? 'badge-cash' : 'badge-upi'}">${escapeHTML(mode)}</span>`;
}

function renderSyncBadge(status) {
  return status === 'synced'
    ? `<span class="badge badge-synced">Synced</span>`
    : `<span class="badge badge-pending">Local</span>`;
}

function sortList(list, sortCfg) {
  const arr = [...list];
  const mult = sortCfg.dir === 'asc' ? 1 : -1;
  arr.sort((a, b) => {
    if (sortCfg.key === 'amount') return (Number(a.amount) - Number(b.amount)) * mult;
    if (sortCfg.key === 'name') return String(a.name_or_item || '').localeCompare(String(b.name_or_item || '')) * mult;
    if (sortCfg.key === 'member') return String(a.member_name || '').localeCompare(String(b.member_name || '')) * mult;
    return ((a.date || '').localeCompare(b.date || '') || (a.created_at || '').localeCompare(b.created_at || '')) * mult;
  });
  return arr;
}

function sortIndicator(sortCfg, key) {
  if (sortCfg.key !== key) return '';
  return sortCfg.dir === 'asc' ? ' ↑' : ' ↓';
}

// Shared helper for Collector & Payment Mode quick-pick pills inside drawers
function bindPickerPills(container, pillSelector, targetInputSelector) {
  const target = container.querySelector(targetInputSelector);
  if (!target) return;
  container.querySelectorAll(pillSelector).forEach((btn) => {
    btn.addEventListener('click', () => {
      target.value = btn.dataset.val;
      container.querySelectorAll(pillSelector).forEach((b) => b.classList.toggle('active', b === btn));
      target.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });
  target.addEventListener('input', () => {
    container.querySelectorAll(pillSelector).forEach((b) => b.classList.toggle('active', b.dataset.val === target.value));
  });
}

function renderPaymentModeField(selectId, qrBoxId = '', showQr = false) {
  return `
    <div class="form-group" style="grid-column: 1 / -1;">
      <label>Payment Mode *</label>
      <div class="chip-row" style="margin-bottom:6px;">
        ${CASH_AND_DIGITAL_MODES.map((m) => `<button type="button" class="amount-chip mode-pill ${m === 'Cash' ? 'active' : ''}" data-val="${escapeHTML(m)}">${escapeHTML(m)}</button>`).join('')}
      </div>
      <select name="payment_mode" id="${escapeHTML(selectId)}" class="form-control">
        ${CASH_AND_DIGITAL_MODES.map((m) => `<option value="${escapeHTML(m)}">${escapeHTML(m)}</option>`).join('')}
      </select>
      ${showQr && qrBoxId ? `
        <div id="${escapeHTML(qrBoxId)}" class="upi-qr-box hidden">
          <img src="${APP_ROOT}assets/upi-qr.png" alt="KUSH UPI QR Code" class="upi-qr-img" />
          <div class="upi-qr-caption">Scan to Pay via UPI</div>
        </div>
      ` : ''}
    </div>
  `;
}

function bindPaymentModeField(container, selectId, qrBoxId = '') {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  bindPickerPills(container, '.mode-pill', `#${selectId}`);
  const syncState = () => {
    container.querySelectorAll('.mode-pill').forEach((b) => b.classList.toggle('active', b.dataset.val === sel.value));
    if (qrBoxId) {
      const box = document.getElementById(qrBoxId);
      if (box) box.classList.toggle('hidden', sel.value !== 'UPI');
    }
  };
  sel.addEventListener('change', syncState);
  syncState();
}

// ============================================================================
// FOCUSED ENTRY DRAWERS (Chanda, Expense, Members, Sponsors, Internal Transfers)
// ============================================================================
function openChandaDrawer(prefillAmount = '') {
  const roster = getMemberRoster();
  const topCollectors = roster.slice(0, 5);
  const initAmt = Number(prefillAmount) > 0 ? String(prefillAmount) : '';
  openModal('New Chanda Entry', `
    <div class="kpi-label" style="margin-bottom:6px;">Quick Amount</div>
    <div class="chip-row" id="quick-amount-chips">
      ${QUICK_AMOUNTS.map((amt) => `<button type="button" class="amount-chip ${String(amt) === initAmt ? 'active' : ''}" data-amt="${amt}">₹${amt.toLocaleString('en-IN')}</button>`).join('')}
    </div>
    <form id="chanda-form" class="form-grid">
      <div class="form-group">
        <label>Donor Name *</label>
        <input type="text" name="name" class="form-control" placeholder="e.g. R. C. Reddy" required autofocus />
      </div>
      <div class="form-group">
        <label>Amount (₹) *</label>
        <input type="number" name="amount" id="chanda-amount-input" class="form-control" min="1" step="1" value="${escapeHTML(initAmt)}" placeholder="1116" required />
      </div>
      ${renderPaymentModeField('chanda-mode-select', 'chanda-qr-box', true)}
      <div class="form-group">
        <label>Mobile (WhatsApp Receipt)</label>
        <input type="tel" name="mobile" class="form-control" placeholder="10-digit mobile" />
      </div>
      <div class="form-group">
        <label>Date</label>
        <input type="date" name="date" class="form-control" value="${todayISO()}" ${isAdminRoute ? '' : 'readonly'} required />
      </div>
      ${isAdminRoute ? `
        <div class="form-group" style="grid-column: 1 / -1;">
          <label>Collected By *</label>
          <div class="chip-row" style="margin-bottom:6px;">
            ${topCollectors.map((m) => `<button type="button" class="amount-chip collector-pill ${state.memberName === m ? 'active' : ''}" data-val="${escapeHTML(m)}">${escapeHTML(m)}</button>`).join('')}
          </div>
          <input type="text" name="member_name" id="chanda-collector-input" list="chanda-collectors" class="form-control" value="${escapeHTML(state.memberName)}" placeholder="Select or type collector" required />
          <datalist id="chanda-collectors">
            ${roster.map((m) => `<option value="${escapeHTML(m)}"></option>`).join('')}
          </datalist>
        </div>
      ` : `
        <input type="hidden" name="member_name" value="${escapeHTML(state.memberName || 'Collector')}" />
        <div class="form-group" style="grid-column: 1 / -1;">
          <div class="summary-strip">
            <span>Collected By</span>
            <strong>${escapeHTML(state.memberName || 'Collector')}</strong>
          </div>
        </div>
      `}
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Notes (Optional)</label>
        <input type="text" name="notes" class="form-control" placeholder="Street / Shop / Remarks" />
      </div>
      <div style="grid-column: 1 / -1; margin-top:4px;">
        <button type="submit" class="btn btn-primary full-width">${iconSpan('receipt')} Save &amp; Generate Blessing Receipt</button>
      </div>
    </form>
  `);

  const form = document.getElementById('chanda-form');
  document.querySelectorAll('#quick-amount-chips .amount-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#quick-amount-chips .amount-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      document.getElementById('chanda-amount-input').value = chip.dataset.amt;
    });
  });

  bindPaymentModeField(form, 'chanda-mode-select', 'chanda-qr-box');
  bindPickerPills(form, '.collector-pill', '#chanda-collector-input');

  withSubmitLock(form, async (ev) => {
    const fd = new FormData(ev.target);
    const name = String(fd.get('name') || '').trim();
    const member = normalizeMemberName(fd.get('member_name'));
    const amount = Number(fd.get('amount'));
    if (!name || !member || !(amount > 0)) {
      throw new Error('Please enter valid donor name, collector, and amount.');
    }
    const saved = await appendEntry({
      year: state.year,
      entry_type: ENTRY_TYPES.CHANDA,
      date: fd.get('date'),
      name_or_item: name,
      mobile: String(fd.get('mobile') || '').trim(),
      amount,
      payment_mode: fd.get('payment_mode'),
      member_name: member,
      notes: String(fd.get('notes') || '').trim(),
      created_by: state.memberName || member
    });
    await loadData();
    showReceiptModal(saved);
    runSync(true);
  });
}

function openExpenseDrawer() {
  const roster = getMemberRoster();
  openModal('New Expense', `
    <form id="expense-form" class="form-grid">
      <div class="form-group">
        <label>Item / Description *</label>
        <input type="text" name="name" class="form-control" placeholder="e.g. Annadanam Veggies" required autofocus />
      </div>
      <div class="form-group">
        <label>Amount (₹) *</label>
        <input type="number" name="amount" class="form-control" min="1" step="1" placeholder="1500" required />
      </div>
      <div class="form-group">
        <label>Category *</label>
        <select name="category" class="form-control">
          ${EXPENSE_CATEGORIES.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Date</label>
        <input type="date" name="date" class="form-control" value="${todayISO()}" ${isAdminRoute ? '' : 'readonly'} required />
      </div>
      ${renderPaymentModeField('exp-mode-select')}
      ${isAdminRoute ? `
        <div class="form-group" style="grid-column: 1 / -1;">
          <label>Paid By (Member) *</label>
          <input type="text" name="member_name" list="exp-members" class="form-control" value="${escapeHTML(state.memberName)}" placeholder="Select member" required />
          <datalist id="exp-members">
            ${roster.map((m) => `<option value="${escapeHTML(m)}"></option>`).join('')}
          </datalist>
        </div>
      ` : `
        <input type="hidden" name="member_name" value="${escapeHTML(state.memberName || 'Collector')}" />
        <div class="form-group" style="grid-column: 1 / -1;">
          <div class="summary-strip">
            <span>Paid By</span>
            <strong>${escapeHTML(state.memberName || 'Collector')}</strong>
          </div>
        </div>
      `}
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Notes / Vendor / Bill Details</label>
        <input type="text" name="notes" class="form-control" placeholder="Optional bill/vendor info" />
      </div>
      <div style="grid-column: 1 / -1; margin-top:4px;">
        <button type="submit" class="btn btn-primary full-width">Save Expense</button>
      </div>
    </form>
  `);

  const form = document.getElementById('expense-form');
  bindPaymentModeField(form, 'exp-mode-select');

  withSubmitLock(form, async (ev) => {
    const fd = new FormData(ev.target);
    const name = String(fd.get('name') || '').trim();
    const member = normalizeMemberName(fd.get('member_name'));
    const amount = Number(fd.get('amount'));
    if (!name || !member || !(amount > 0)) {
      throw new Error('Please enter valid item, member, and amount.');
    }
    await appendEntry({
      year: state.year,
      entry_type: ENTRY_TYPES.EXPENSE,
      date: fd.get('date'),
      name_or_item: name,
      category: fd.get('category'),
      amount,
      payment_mode: fd.get('payment_mode'),
      member_name: member,
      notes: String(fd.get('notes') || '').trim(),
      created_by: state.memberName || member
    });
    closeModal();
    showToast(`Saved expense: ${name} (${formatINR(amount)})`);
    await loadData();
    runSync(true);
  });
}

function openTransferDrawer(prefillFrom = '', prefillAmt = 0) {
  const roster = [...getMemberRoster(), 'KUSH Bank'];
  const defaultAmt = prefillAmt > 0 ? Math.round(prefillAmt) : '';
  openModal('Internal Transfer / Cash Handover', `
    <p class="kpi-sub" style="margin-bottom:12px;">
      Move collected cash or funds between collectors or into <strong>KUSH Bank</strong> without inflating Festival Income or Expenses.
    </p>
    <form id="transfer-form" class="form-grid">
      <div class="form-group">
        <label>From (Giving Member) *</label>
        <input type="text" name="from_member" list="xfer-roster" class="form-control" value="${escapeHTML(prefillFrom || state.memberName)}" placeholder="e.g. Nani Anna" required />
      </div>
      <div class="form-group">
        <label>To (Receiving Member / Bank) *</label>
        <input type="text" name="to_member" list="xfer-roster" class="form-control" value="${prefillFrom ? 'KUSH Bank' : ''}" placeholder="e.g. Yeshwanth / KUSH Bank" required />
        <datalist id="xfer-roster">
          ${roster.map((m) => `<option value="${escapeHTML(m)}"></option>`).join('')}
        </datalist>
      </div>
      <div class="form-group">
        <label>Amount (₹) *</label>
        <input type="number" name="amount" class="form-control" min="1" step="1" value="${defaultAmt}" placeholder="5000" required />
      </div>
      <div class="form-group">
        <label>Transfer Type</label>
        <select name="category" class="form-control">
          <option value="Cash Handover">Cash Handover (Settlement)</option>
          <option value="Internal Transfer">Internal Transfer (Advance)</option>
        </select>
      </div>
      <div class="form-group">
        <label>Mode</label>
        <select name="payment_mode" class="form-control">
          ${CASH_AND_DIGITAL_MODES.map((m) => `<option value="${escapeHTML(m)}">${escapeHTML(m)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Date</label>
        <input type="date" name="date" class="form-control" value="${todayISO()}" ${isAdminRoute ? '' : 'readonly'} required />
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Notes</label>
        <input type="text" name="notes" class="form-control" placeholder="e.g. Handed over Chanda cash" />
      </div>
      <div style="grid-column: 1 / -1; margin-top:4px;">
        <button type="submit" class="btn btn-primary full-width">${iconSpan('transfer')} Record Handover / Transfer</button>
      </div>
    </form>
  `);

  withSubmitLock(document.getElementById('transfer-form'), async (ev) => {
    const fd = new FormData(ev.target);
    const fromMem = normalizeMemberName(fd.get('from_member'));
    const toMem = normalizeMemberName(fd.get('to_member'));
    const amount = Number(fd.get('amount'));
    if (!fromMem || !toMem || fromMem === toMem || !(amount > 0)) {
      throw new Error('Select different From/To members and an amount > 0.');
    }
    await appendEntry({
      year: state.year,
      entry_type: ENTRY_TYPES.ADJUSTMENT,
      date: fd.get('date'),
      name_or_item: `${fd.get('category')}: ${fromMem} → ${toMem}`,
      category: fd.get('category'),
      in_kind_item: toMem,
      amount,
      payment_mode: fd.get('payment_mode'),
      member_name: fromMem,
      notes: String(fd.get('notes') || '').trim(),
      created_by: state.memberName || fromMem
    });
    closeModal();
    showToast(`Recorded ${formatINR(amount)}: ${fromMem} → ${toMem}`);
    await loadData();
    runSync(true);
  });
}

function openMemberContributionDrawer() {
  const roster = getMemberRoster();
  openModal('New KUSH Member Contribution', `
    <form id="member-don-form" class="form-grid">
      <div class="form-group">
        <label>Member Name *</label>
        <input type="text" name="name" list="kush-members-datalist" class="form-control" placeholder="Select or type name" required autofocus />
        <datalist id="kush-members-datalist">
          ${roster.map((m) => `<option value="${escapeHTML(m)}"></option>`).join('')}
        </datalist>
      </div>
      <div class="form-group">
        <label>Tier Quick-Select</label>
        <select id="tier-select" class="form-control">
          ${MEMBER_TIERS.map((t) => `<option value="${t.amount}">${escapeHTML(t.label)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Amount (₹) *</label>
        <input type="number" name="amount" id="member-don-amount" class="form-control" value="6000" min="1" required />
      </div>
      ${renderPaymentModeField('member-mode-select', 'member-qr-box', true)}
      <div class="form-group">
        <label>Date</label>
        <input type="date" name="date" class="form-control" value="${todayISO()}" ${isAdminRoute ? '' : 'readonly'} required />
      </div>
      <div class="form-group">
        <label>Notes</label>
        <input type="text" name="notes" class="form-control" placeholder="Optional" />
      </div>
      <div style="grid-column: 1 / -1; margin-top:4px;">
        <button type="submit" class="btn btn-primary full-width">Save Contribution</button>
      </div>
    </form>
  `);

  const memberForm = document.getElementById('member-don-form');
  bindPaymentModeField(memberForm, 'member-mode-select', 'member-qr-box');
  document.getElementById('tier-select').addEventListener('change', (e) => {
    const val = Number(e.target.value);
    if (val > 0) document.getElementById('member-don-amount').value = val;
  });

  withSubmitLock(document.getElementById('member-don-form'), async (ev) => {
    const fd = new FormData(ev.target);
    const name = normalizeMemberName(fd.get('name'));
    const amount = Number(fd.get('amount'));
    if (!name || !(amount > 0)) throw new Error('Enter valid member name and amount.');
    await appendEntry({
      year: state.year,
      entry_type: ENTRY_TYPES.MEMBER_DONATION,
      date: fd.get('date'),
      name_or_item: name,
      amount,
      payment_mode: fd.get('payment_mode'),
      member_name: state.memberName || name,
      notes: String(fd.get('notes') || '').trim(),
      created_by: state.memberName || name
    });
    closeModal();
    showToast(`Saved member contribution: ${name}`);
    await loadData();
    runSync(true);
  });
}

function openSponsorDrawer() {
  openModal('New Sponsor / Laddu / Lucky Draw', `
    <form id="sponsor-form" class="form-grid">
      <div class="form-group">
        <label>Sponsor / Source Name *</label>
        <input type="text" name="name" class="form-control" placeholder="e.g. Radha Aunty / Lucky Draw" required autofocus />
      </div>
      <div class="form-group">
        <label>Category</label>
        <select name="category" class="form-control">
          ${SPONSOR_SUBTYPES.map((t) => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>In-Kind Item (if any)</label>
        <input type="text" name="in_kind_item" id="sponsor-item-input" class="form-control" placeholder="e.g. 1 Rice Bag / Tractor" />
      </div>
      <div class="form-group">
        <label>Amount (₹) (0 if item only)</label>
        <input type="number" name="amount" id="sponsor-amt-input" class="form-control" value="0" min="0" required />
      </div>
      ${renderPaymentModeField('sponsor-mode-select', 'sponsor-qr-box', true)}
      <div class="form-group">
        <label>Date</label>
        <input type="date" name="date" class="form-control" value="${todayISO()}" ${isAdminRoute ? '' : 'readonly'} required />
      </div>
      <div style="grid-column: 1 / -1; margin-top:4px;">
        <button type="submit" class="btn btn-primary full-width">Save Sponsor / Item</button>
      </div>
    </form>
  `);

  bindPaymentModeField(document.getElementById('sponsor-form'), 'sponsor-mode-select', 'sponsor-qr-box');
  withSubmitLock(document.getElementById('sponsor-form'), async (ev) => {
    const fd = new FormData(ev.target);
    const name = String(fd.get('name') || '').trim();
    const item = String(fd.get('in_kind_item') || '').trim();
    const amount = Number(fd.get('amount'));
    if (!name) throw new Error('Sponsor name is required.');
    if (!(amount > 0) && !item) throw new Error('Enter an amount (> 0) or an in-kind item.');
    await appendEntry({
      year: state.year,
      entry_type: ENTRY_TYPES.SPONSOR,
      date: fd.get('date'),
      name_or_item: name,
      category: fd.get('category'),
      in_kind_item: item,
      amount,
      payment_mode: fd.get('payment_mode'),
      member_name: state.memberName || 'KUSH Team',
      created_by: state.memberName || 'Member'
    });
    closeModal();
    showToast(`Saved sponsor: ${name}`);
    await loadData();
    runSync(true);
  });
}

// ============================================================================
// DIGITAL RECEIPT WITH PNG BLESSING CARD + EXACT DATE & TIME
// ============================================================================
function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawDevotionalDiya(ctx, cx, cy, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Soft warm glow behind flame
  const glow = ctx.createRadialGradient(0, -18, 2, 0, -18, 34);
  glow.addColorStop(0, 'rgba(253, 224, 71, 0.72)');
  glow.addColorStop(0.5, 'rgba(245, 158, 11, 0.24)');
  glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -18, 34, 0, Math.PI * 2);
  ctx.fill();

  // Flame
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(9, -18, 0, -8);
  ctx.quadraticCurveTo(-9, -18, 0, -34);
  ctx.fill();
  ctx.fillStyle = '#FFFBEB';
  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.quadraticCurveTo(4, -17, 0, -11);
  ctx.quadraticCurveTo(-4, -17, 0, -27);
  ctx.fill();

  // Brass bowl
  const bowlGrad = ctx.createLinearGradient(-22, -6, 22, 10);
  bowlGrad.addColorStop(0, '#F59E0B');
  bowlGrad.addColorStop(0.5, '#FDE68A');
  bowlGrad.addColorStop(1, '#B45309');
  ctx.fillStyle = bowlGrad;
  ctx.beginPath();
  ctx.moveTo(-22, -6);
  ctx.quadraticCurveTo(0, 12, 22, -6);
  ctx.quadraticCurveTo(0, -2, -22, -6);
  ctx.fill();

  // Stand
  ctx.fillStyle = '#D97706';
  ctx.fillRect(-6, 3, 12, 6);
  ctx.beginPath();
  ctx.ellipse(0, 10, 13, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTempleCorner(ctx, x, y, sx, sy, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 34);
  ctx.lineTo(0, 0);
  ctx.lineTo(34, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(10, 10, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(16, 4);
  ctx.quadraticCurveTo(22, 16, 4, 22);
  ctx.stroke();
  ctx.restore();
}

function wrapCanvasText(ctx, text, x, startY, maxWidth, lineHeight) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return startY;
  const lines = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${line} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, x, startY + idx * lineHeight);
  });
  return startY + lines.length * lineHeight;
}

async function renderReceiptCardBlob(entry, exactDateTime, receiptId) {
  if (document.fonts?.ready) {
    try { await document.fonts.ready; } catch { /* ignore */ }
  }
  const fest = getActiveFestival();
  const theme = resolveFestivalTheme(fest);
  const teluguMantra = getTeluguMantra(fest);
  const festUpper = `${String(fest.name || 'Vinayaka Chavithi').toUpperCase()} ${state.year}`;
  const canvas = document.createElement('canvas');
  canvas.width = 840;
  canvas.height = 1140;
  const ctx = canvas.getContext('2d');

  // Warm sacred sandalwood-ivory parchment backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, '#FFFDF7');
  bgGrad.addColorStop(0.55, '#FAF3E6');
  bgGrad.addColorStop(1, '#F6ECD8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle translucent lotus mandala watermark in receipt center
  ctx.save();
  ctx.translate(420, 560);
  ctx.strokeStyle = 'rgba(180, 83, 9, 0.065)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    ctx.save();
    ctx.rotate((Math.PI * 2 * i) / 16);
    ctx.beginPath();
    ctx.ellipse(0, -110, 26, 78, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 195, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Ornate curved royal temple header dome
  const hdrGrad = ctx.createRadialGradient(420, 145, 30, 420, 165, 450);
  hdrGrad.addColorStop(0, theme.heroStart || '#881337');
  hdrGrad.addColorStop(1, theme.heroEnd || '#3F0909');
  ctx.fillStyle = hdrGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(canvas.width, 0);
  ctx.lineTo(canvas.width, 330);
  ctx.quadraticCurveTo(420, 392, 0, 330);
  ctx.closePath();
  ctx.fill();

  // Gold curved arch rim along header bottom
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(22, 333);
  ctx.quadraticCurveTo(420, 394, canvas.width - 22, 333);
  ctx.stroke();

  // Delicate festive toran beads along top inside border
  for (let x = 56; x <= canvas.width - 56; x += 38) {
    ctx.fillStyle = x % 76 === 0 ? '#FBBF24' : '#FDE68A';
    ctx.beginPath();
    ctx.arc(x, 38, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing Brass Diyas flanking Bal Ganesh
  drawDevotionalDiya(ctx, 180, 168, 1.12);
  drawDevotionalDiya(ctx, 660, 168, 1.12);

  // Outer double gold frame
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);

  // Temple corner flourishes
  drawTempleCorner(ctx, 36, 36, 1, 1, '#FCD34D');
  drawTempleCorner(ctx, canvas.width - 36, 36, -1, 1, '#FCD34D');
  drawTempleCorner(ctx, 36, canvas.height - 36, 1, -1, '#B45309');
  drawTempleCorner(ctx, canvas.width - 36, canvas.height - 36, -1, -1, '#B45309');

  // Official Bal Ganesh circular seal with radiant double halo
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = `${APP_ROOT}assets/ganesha-icon.png?v=22`;
    });
    const aura = ctx.createRadialGradient(420, 134, 48, 420, 134, 112);
    aura.addColorStop(0, 'rgba(253, 224, 71, 0.48)');
    aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(420, 134, 112, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(420, 134, 80, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(340, 54, 160, 160);
    ctx.drawImage(img, 340, 54, 160, 160);
    ctx.restore();

    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(420, 134, 82, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(252, 211, 77, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(420, 134, 90, 0, Math.PI * 2);
    ctx.stroke();
  } catch {
    // ignore
  }

  // Telugu Mantra & Festival Title right below
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE68A';
  ctx.font = 'bold 31px "Noto Sans Telugu", "Kohinoor Telugu", sans-serif';
  ctx.fillText(`ॐ • ${teluguMantra} • ॐ`, 420, 268);

  ctx.fillStyle = '#FFFDF7';
  ctx.font = 'bold 21px Cinzel, Georgia, serif';
  ctx.fillText(festUpper, 420, 308);

  // Sacred Official Receipt Pill
  drawRoundedRectPath(ctx, 276, 396, 288, 36, 18);
  ctx.fillStyle = '#FEF3C7';
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#9A3412';
  ctx.font = 'bold 15px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('✦  OFFICIAL CHANDA RECEIPT  ✦', 420, 419);

  // Contributor Name
  const donorName = String(entry.name_or_item || 'Devotee').trim();
  const nameSize = donorName.length > 24 ? 28 : 35;
  ctx.fillStyle = '#1C1917';
  ctx.font = `bold ${nameSize}px Cinzel, Georgia, serif`;
  wrapCanvasText(ctx, donorName, 420, 476, 700, 38);

  // Amount in highlighted regal crimson with golden ornament rule below
  ctx.fillStyle = theme.brand || '#991B1B';
  ctx.font = 'bold 74px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(formatINR(entry.amount), 420, 560);

  ctx.strokeStyle = 'rgba(217, 119, 6, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(220, 586);
  ctx.lineTo(395, 586);
  ctx.moveTo(445, 586);
  ctx.lineTo(620, 586);
  ctx.stroke();
  ctx.fillStyle = '#D97706';
  ctx.font = '16px Georgia, serif';
  ctx.fillText('✦', 420, 591);

  // Framed Receipt Metadata Card
  drawRoundedRectPath(ctx, 72, 616, 696, 272, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E5D5B5';
  ctx.lineWidth = 2;
  ctx.stroke();

  const rows = [
    ['Receipt ID', `#${receiptId}`],
    ['Payment Mode', entry.payment_mode],
    ['Date & Time', exactDateTime],
    ['Collected By', entry.member_name]
  ];
  rows.forEach(([k, v], i) => {
    const y = 668 + i * 62;
    if (i > 0) {
      ctx.strokeStyle = '#F3ECE0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(104, y - 34);
      ctx.lineTo(736, y - 34);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#78716C';
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(k, 108, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 21px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(String(v || '').slice(0, 32), 732, y);
  });

  // Clean word-wrapped Gratitude & Blessing Message below the receipt card
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.brand || '#991B1B';
  ctx.font = 'bold 20px Georgia, serif';
  const festTitle = fest.name || 'Vinayaka Chavithi';
  const nextY = wrapCanvasText(
    ctx,
    `Thank you for your generous contribution towards the ${festTitle} ${state.year} festival!`,
    420,
    938,
    680,
    27
  );

  ctx.fillStyle = '#57534E';
  ctx.font = '500 18px -apple-system, BlinkMacSystemFont, sans-serif';
  wrapCanvasText(
    ctx,
    fest.blessing || 'May Lord Ganesha bless you and your family with peace, happiness & prosperity!',
    420,
    nextY + 12,
    680,
    24
  );

  // Subtle bottom Samithi Seal
  ctx.fillStyle = '#B45309';
  ctx.font = 'bold 13px Cinzel, Georgia, serif';
  ctx.fillText('ॐ  •  KUMMARATHOPU USTAVA SAMITHI HUNGAMA (KUSH)  •  ॐ', 420, 1094);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

function showReceiptModal(entry) {
  const fest = getActiveFestival();
  const exactDateTime = formatDateTime(entry.created_at, entry.date);
  const receiptId = entry.id.slice(0, 8).toUpperCase();
  const waPhone = formatWhatsAppPhone(entry.mobile);
  const isDesktopHost = /Mac|Win/i.test(navigator.platform || '') ||
    /macOS|Windows/i.test(navigator.userAgentData?.platform || '') ||
    (/iPhone|iPad|iPod/i.test(navigator.userAgent) && 'paintWorklet' in (window.CSS || {}));
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && !isDesktopHost;

  const lines = [
    `*${fest.mantra || 'Om Sri Ganeshaya Namaha'}!*`,
    ``,
    `Thank you *${entry.name_or_item}* for your generous Chanda of *₹${Number(entry.amount).toLocaleString('en-IN')}* (${entry.payment_mode}) towards *KUSH ${fest.name} ${state.year}*.`,
    ``,
    `• *Receipt ID:* #${receiptId}`,
    `• *Date & Time:* ${exactDateTime}`,
    `• *Collected By:* ${entry.member_name}`
  ];
  if (entry.notes) lines.push(`• *Notes:* ${entry.notes}`);
  lines.push(``, fest.blessing || `May blessings bring peace & prosperity to your family!`);
  const waText = lines.join('\n');

  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`
    : `https://wa.me/?text=${encodeURIComponent(waText)}`;

  const invalidPhoneNote = (entry.mobile && !waPhone)
    ? `<div class="kpi-sub text-red" style="margin-top:6px;">Mobile number looks incomplete; opening generic WhatsApp share.</div>`
    : '';

  openModal('Blessing Receipt', `
    <div class="receipt-card">
      <div id="receipt-img-wrap">
        <img src="${APP_ROOT}assets/ganesha-icon.png?v=22" alt="KUSH" class="receipt-emblem" />
        <div class="kpi-label">KUSH ${escapeHTML(fest.name)} ${state.year}</div>
        <div style="font-weight:700;font-size:1.1rem;">${escapeHTML(entry.name_or_item)}</div>
        <div class="receipt-amount">${formatINR(entry.amount)}</div>
        <div style="display:flex;justify-content:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
          ${renderModeBadge(entry.payment_mode)}
          <span class="badge badge-synced">#${escapeHTML(receiptId)}</span>
        </div>
        <div class="kpi-sub"><strong>Date &amp; Time:</strong> ${escapeHTML(exactDateTime)}</div>
        <div class="kpi-sub">Collected by ${escapeHTML(entry.member_name)}</div>
        ${entry.notes ? `<div class="kpi-sub">Note: ${escapeHTML(entry.notes)}</div>` : ''}
      </div>
      ${invalidPhoneNote}
    </div>

    <div id="wa-share-hint" class="kpi-sub" style="margin-top:10px;text-align:center;"></div>

    <div style="display:flex;flex-direction:column;gap:9px;margin-top:12px;">
      <button type="button" class="btn btn-whatsapp-solid full-width" id="btn-wa-one">
        ${iconSpan('whatsapp')} Share on WhatsApp
      </button>
    </div>
  `);

  let readyPngBlob = null;
  const cachedBlobPromise = renderReceiptCardBlob(entry, exactDateTime, receiptId).then((blob) => {
    readyPngBlob = blob;
    const wrap = document.getElementById('receipt-img-wrap');
    if (blob && wrap) {
      const url = URL.createObjectURL(blob);
      wrap.innerHTML = `<img src="${url}" alt="KUSH Ganesha Receipt" class="receipt-preview-img" />`;
    }
    return blob;
  });

  const setHint = (msg) => {
    const el = document.getElementById('wa-share-hint');
    if (el) el.innerHTML = msg;
  };

  const downloadBlob = (blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `KUSH_Blessing_${receiptId}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const waBtn = document.getElementById('btn-wa-one');
  waBtn.addEventListener('click', async () => {
    waBtn.disabled = true;
    waBtn.textContent = 'Preparing Blessing Image…';
    try {
      if (isMobile) {
        const pngBlob = readyPngBlob || (await cachedBlobPromise);
        if (pngBlob) {
          const pngFile = new File([pngBlob], `KUSH_Blessing_${receiptId}.png`, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [pngFile] })) {
            try {
              await navigator.share({ files: [pngFile], title: `KUSH Chanda Receipt #${receiptId}`, text: waText });
              showToast('Blessing image shared!');
              return;
            } catch (err) {
              if (err && err.name === 'AbortError') return;
              try {
                await navigator.share({ files: [pngFile] });
                try { await navigator.clipboard.writeText(waText); } catch { /* ignore */ }
                showToast('Image shared! Receipt text copied.');
                return;
              } catch (err2) {
                if (err2 && err2.name === 'AbortError') return;
              }
            }
          }
          downloadBlob(pngBlob);
          setHint('Blessing image saved — attach it in WhatsApp.');
        }
        window.open(waUrl, '_blank', 'noopener');
        return;
      }

      const pngBlob = readyPngBlob || (await cachedBlobPromise);
      if (pngBlob) {
        downloadBlob(pngBlob);
        setHint(`<strong>Blessing image saved!</strong> Attach or drag <code>KUSH_Blessing_${escapeHTML(receiptId)}.png</code> into WhatsApp.`);
        showToast('Blessing image saved — attach it in WhatsApp!');
      }
      window.open(waUrl, '_blank', 'noopener');
    } finally {
      waBtn.disabled = false;
      waBtn.innerHTML = `${iconSpan('whatsapp')} Share on WhatsApp`;
    }
  });
}

// ============================================================================
// BUILT-IN SAMPLE SEEDER (Matches KUSH 2026.xlsx Structure)
// ============================================================================
async function loadBuiltInSampleData() {
  const y = state.year;
  const sample = [
    { id: `sample-${y}-1`, year: y, entry_type: ENTRY_TYPES.CHANDA, date: `${y}-08-03`, name_or_item: 'Bala Bramaiah', mobile: '9966063489', amount: 1116, payment_mode: 'Cash', member_name: 'Prabhu Anna', created_by: 'Sample' },
    { id: `sample-${y}-2`, year: y, entry_type: ENTRY_TYPES.CHANDA, date: `${y}-08-04`, name_or_item: 'R. C. Reddy', mobile: '9552031810', amount: 1501, payment_mode: 'Cash', member_name: 'Prabhu Anna', created_by: 'Sample' },
    { id: `sample-${y}-3`, year: y, entry_type: ENTRY_TYPES.CHANDA, date: `${y}-08-04`, name_or_item: 'Puneeth', mobile: '8328052985', amount: 3116, payment_mode: 'UPI', member_name: 'Nani Anna', created_by: 'Sample' },
    { id: `sample-${y}-4`, year: y, entry_type: ENTRY_TYPES.CHANDA, date: `${y}-08-05`, name_or_item: 'R. Venkateswarlu', mobile: '9440012558', amount: 5116, payment_mode: 'Cash', member_name: 'Prabhu Anna', created_by: 'Sample' },
    { id: `sample-${y}-5`, year: y, entry_type: ENTRY_TYPES.CHANDA, date: `${y}-08-06`, name_or_item: 'Krishna Murthy', mobile: '9440586472', amount: 1500, payment_mode: 'Cash', member_name: 'Prabhu Anna', created_by: 'Sample' },
    { id: `sample-${y}-6`, year: y, entry_type: ENTRY_TYPES.MEMBER_DONATION, date: `${y}-08-01`, name_or_item: 'Madhu Anna', amount: 6000, payment_mode: 'UPI', member_name: 'Nani Anna', created_by: 'Sample' },
    { id: `sample-${y}-7`, year: y, entry_type: ENTRY_TYPES.MEMBER_DONATION, date: `${y}-08-01`, name_or_item: 'Prabhu Anna', amount: 6000, payment_mode: 'UPI', member_name: 'Prabhu Anna', created_by: 'Sample' },
    { id: `sample-${y}-8`, year: y, entry_type: ENTRY_TYPES.MEMBER_DONATION, date: `${y}-08-01`, name_or_item: 'Tharun', amount: 10116, payment_mode: 'UPI', member_name: 'Nani Anna', created_by: 'Sample' },
    { id: `sample-${y}-9`, year: y, entry_type: ENTRY_TYPES.SPONSOR, date: `${y}-08-10`, name_or_item: 'Radha Aunty', category: 'Annadanam Sponsor (Cash/UPI)', amount: 41000, payment_mode: 'UPI', member_name: 'Nani Anna', created_by: 'Sample' },
    { id: `sample-${y}-10`, year: y, entry_type: ENTRY_TYPES.SPONSOR, date: `${y}-08-10`, name_or_item: 'Bhagya & Siva', category: 'Annadanam Sponsor (In-Kind Item)', in_kind_item: '1 Rice Bag', amount: 0, payment_mode: 'Cash', member_name: 'Prabhu Anna', created_by: 'Sample' },
    { id: `sample-${y}-11`, year: y, entry_type: ENTRY_TYPES.SPONSOR, date: `${y}-09-18`, name_or_item: 'Kalpana', category: 'Laddu Auction / Amount', in_kind_item: 'Laddu', amount: 50600, payment_mode: 'UPI', member_name: 'Prabhu Anna', created_by: 'Sample' },
    { id: `sample-${y}-12`, year: y, entry_type: ENTRY_TYPES.EXPENSE, date: `${y}-09-09`, name_or_item: 'Stage Lights & Wiring', category: 'Light Decoration', amount: 29450, payment_mode: 'UPI', member_name: 'Nani Anna', created_by: 'Sample' },
    { id: `sample-${y}-13`, year: y, entry_type: ENTRY_TYPES.EXPENSE, date: `${y}-09-13`, name_or_item: 'Cloth Decoration & Kundans', category: 'Stage Decoration', amount: 11750, payment_mode: 'Cash', member_name: 'Prabhu Anna', created_by: 'Sample' },
    { id: `sample-${y}-14`, year: y, entry_type: ENTRY_TYPES.EXPENSE, date: `${y}-09-15`, name_or_item: 'Pooja Samagri & Fruits', category: 'Pooja Samagri', amount: 3120, payment_mode: 'Cash', member_name: 'Vinay Anna', created_by: 'Sample' },
    { id: `sample-${y}-15`, year: y, entry_type: ENTRY_TYPES.EXPENSE, date: `${y}-09-18`, name_or_item: 'Annadanam Groceries & Veggies', category: 'Annadhanam', amount: 22957, payment_mode: 'UPI', member_name: 'Nani Anna', created_by: 'Sample' },
    { id: `sample-${y}-16`, year: y, entry_type: ENTRY_TYPES.EXPENSE, date: `${y}-09-10`, name_or_item: 'Banners & Strip Lights', category: 'Banner', amount: 3500, payment_mode: 'Cash', member_name: 'Yeshwanth', created_by: 'Sample' },
    { id: `sample-${y}-17`, year: y, entry_type: ENTRY_TYPES.ADJUSTMENT, date: `${y}-09-10`, name_or_item: 'Internal Transfer: Nani Anna → Yeshwanth', category: 'Internal Transfer', in_kind_item: 'Yeshwanth', amount: 10000, payment_mode: 'UPI', member_name: 'Nani Anna', notes: 'Festival advance', created_by: 'Sample' }
  ];
  const scoped = sample.map((row) => ({ ...row, id: `${state.festivalId}-${row.id}`, festival_id: state.festivalId }));
  const added = await mergeExternalEntries(scoped, false);
  showToast(`Loaded ${added} sample entries for ${getActiveFestival().name} ${y}`);
  await loadData();
}

// ============================================================================
// PURE SVG TIMELINE CHART (Daily Collection vs Expense)
// ============================================================================
function renderDailyTimelineSVG(entries) {
  const byDate = new Map();
  entries.forEach((e) => {
    if (!e.date || isNonMonetaryMode(e.payment_mode) || isTransferCategory(e.category)) return;
    if (!byDate.has(e.date)) byDate.set(e.date, { in: 0, out: 0 });
    const bucket = byDate.get(e.date);
    if ([ENTRY_TYPES.CHANDA, ENTRY_TYPES.MEMBER_DONATION, ENTRY_TYPES.SPONSOR].includes(e.entry_type)) {
      bucket.in += Number(e.amount || 0);
    } else if (e.entry_type === ENTRY_TYPES.EXPENSE) {
      bucket.out += Number(e.amount || 0);
    }
  });

  const sortedDays = Array.from(byDate.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
  if (sortedDays.length === 0) {
    return `<p class="kpi-sub">Add dated entries to view the daily inflow vs. spend timeline.</p>`;
  }

  const maxVal = Math.max(...sortedDays.map(([, v]) => Math.max(v.in, v.out)), 1);
  const W = 560;
  const H = 148;
  const padB = 22;
  const chartH = H - padB - 10;
  const groupW = W / sortedDays.length;
  const barW = Math.max(4, Math.min(14, (groupW - 8) / 2));

  const bars = sortedDays.map(([dt, v], idx) => {
    const x0 = idx * groupW + (groupW - barW * 2 - 2) / 2;
    const hIn = v.in > 0 ? Math.max(3, Math.round((v.in / maxVal) * chartH)) : 0;
    const hOut = v.out > 0 ? Math.max(3, Math.round((v.out / maxVal) * chartH)) : 0;
    const yIn = H - padB - hIn;
    const yOut = H - padB - hOut;
    const label = formatShortDate(dt);
    const showLabel = sortedDays.length <= 7 || idx % 2 === 0 || idx === sortedDays.length - 1;
    return `
      <g>
        <title>${dt}: In ${formatINR(v.in)} | Out ${formatINR(v.out)}</title>
        ${hIn ? `<rect x="${x0}" y="${yIn}" width="${barW}" height="${hIn}" rx="3" fill="#15803d" opacity="0.88" />` : ''}
        ${hOut ? `<rect x="${x0 + barW + 2}" y="${yOut}" width="${barW}" height="${hOut}" rx="3" fill="#dc2626" opacity="0.85" />` : ''}
        ${showLabel ? `<text x="${idx * groupW + groupW / 2}" y="${H - 5}" text-anchor="middle" font-size="9.5" fill="#8c857b">${escapeHTML(label)}</text>` : ''}
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" class="timeline-svg" role="img" aria-label="Daily Collection vs Expense Chart">
      <line x1="0" y1="${H - padB}" x2="${W}" y2="${H - padB}" stroke="#e6e1d8" stroke-width="1" />
      ${bars}
    </svg>
  `;
}

// ============================================================================
// TAB RENDERERS
// ============================================================================
function renderAppSacredBanner() {
  const slot = document.getElementById('app-sacred-slot');
  if (!slot) return;
  slot.innerHTML = renderSacredHeaderHTML(getActiveFestival());
}

function renderCurrentTab() {
  renderAppSacredBanner();
  const root = document.getElementById('main-content');
  if (isAdminRoute) {
    renderAdminTab(root);
    return;
  }
  if (state.tab === 'calendar') {
    renderChandaCalendar(root);
    return;
  }
  if (state.tab === 'videos') {
    renderChandaVideos(root);
    return;
  }
  if (state.tab === 'slides') {
    renderSlidesManager(root, { includePageHeader: true });
    return;
  }
  renderChandaTab(root);
}

function renderDashboard(root, embedded = false) {
  const fest = getActiveFestival();
  const s = computeStats(state.entries);
  const cfg = getYearConfig(state.year);

  if (state.entries.length === 0) {
    root.innerHTML = `
      ${embedded ? '' : `
      <div class="page-head">
        <div>
          <h1 class="page-title">KUSH ${escapeHTML(translateFestivalName(fest.name))} ${state.year}</h1>
          <p class="page-subtitle">Offline-first festival ledger ready for ${state.memberName || 'your team'}</p>
        </div>
      </div>`}

      <div class="treasury-hero">
        <div class="treasury-main">
          <div>
            <div class="treasury-eyebrow">${escapeHTML(fest.mantra)}</div>
            <div class="hero-balance" style="font-size:1.85rem;">Ready for ${escapeHTML(translateFestivalName(fest.name))} ${state.year}</div>
            <p class="kpi-sub">Start recording daily Chanda offline, load a sample dataset to explore charts &amp; settlements, or import an Excel ledger.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="empty-chanda-btn">${iconSpan('plus')} Record First Chanda</button>
            <button class="btn btn-ghost btn-sm" id="empty-sample-btn">Load Sample Data</button>
          </div>
        </div>
        <div class="treasury-art">
          <img src="${APP_ROOT}assets/ganesha-icon.png?v=22" alt="KUSH Official Logo" />
        </div>
      </div>
    `;
    document.getElementById('empty-chanda-btn').addEventListener('click', () => openChandaDrawer());
    document.getElementById('empty-sample-btn').addEventListener('click', loadBuiltInSampleData);
    return;
  }

  const topCats = Object.entries(s.catMap).filter(([, amt]) => amt !== 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxCat = Math.max(topCats[0]?.[1] || 1, 1);
  const activeModes = Object.entries(s.modeMap).filter(([mode, v]) => !isWriteOffMode(mode) && (v.in !== 0 || v.out !== 0));
  const recent = state.entries.slice(0, 6);

  const flowTotal = Math.max(s.totalIncome + s.totalExpenses, 1);
  const inPct = Math.round((s.totalIncome / flowTotal) * 100);
  const outPct = 100 - inPct;

  const goalPct = Math.min(100, Math.round((s.totalIncome / Math.max(cfg.collectionGoal, 1)) * 100));
  const budgetPct = Math.round((s.totalExpenses / Math.max(cfg.expenseBudget, 1)) * 100);

  const topCollectors = Object.entries(s.memberMap)
    .filter(([m, v]) => v.collected > 0 && m !== 'KUSH Bank')
    .sort((a, b) => b[1].collected - a[1].collected)
    .slice(0, 5);

  root.innerHTML = `
    ${embedded ? '' : `
    <div class="page-head">
      <div>
        <h1 class="page-title">KUSH ${state.year} Treasury</h1>
        <p class="page-subtitle">Immutable offline-first ledger • ${state.entries.length} committed entries</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" id="dash-export-btn">${iconSpan('download')} Export Excel</button>
        <button class="btn btn-primary btn-sm" id="dash-chanda-btn">${iconSpan('plus')} New Chanda</button>
      </div>
    </div>`}

    <div class="treasury-hero">
      <div class="treasury-main">
        <div>
          <div class="treasury-eyebrow">Net Balance in Hand</div>
          <div class="hero-balance">${formatINR(s.netBalance)}</div>
        </div>
        <div>
          <div class="hero-flow-bar">
            <div class="flow-in" style="width:${inPct}%"></div>
            <div class="flow-out" style="width:${outPct}%"></div>
          </div>
          <div class="hero-meta">
            <span>Collected: <strong class="text-green">${formatINR(s.totalIncome)}</strong></span>
            <span>Spent: <strong class="text-red">${formatINR(s.totalExpenses)}</strong></span>
            ${s.writeOffTotal > 0 ? `<span>Written-Off: <strong>${formatINR(s.writeOffTotal)}</strong></span>` : ''}
          </div>
        </div>
      </div>
      <div class="treasury-art">
        <img src="${APP_ROOT}assets/ganesha-icon.png?v=22" alt="KUSH Official Logo" />
      </div>
    </div>

    <div class="grid-kpi">
      <div class="card">
        <div class="kpi-label">${escapeHTML(tr('net_treasury_balance', 'Chanda Collection'))}</div>
        <div class="kpi-value">${formatINR(s.totalChanda)}</div>
        <div class="kpi-sub">${s.chanda.length} donors • ${s.vipCount} VIP (₹1,000+)</div>
      </div>
      <div class="card">
        <div class="kpi-label">${escapeHTML(tr('active_donors_sponsors', 'KUSH Members'))}</div>
        <div class="kpi-value">${formatINR(s.totalMembers)}</div>
        <div class="kpi-sub">${s.members.length} contributions</div>
      </div>
      <div class="card">
        <div class="kpi-label">${escapeHTML(tr('payment_mode_split', 'Sponsors, Laddu & Hundi'))}</div>
        <div class="kpi-value">${formatINR(s.totalSponsors)}</div>
        <div class="kpi-sub">${s.sponsors.length} sponsors &amp; items</div>
      </div>
      <div class="card">
        <div class="kpi-label">${escapeHTML(tr('total_expenses', 'Total Expenses'))}</div>
        <div class="kpi-value text-red">${formatINR(s.totalExpenses)}</div>
        <div class="kpi-sub">${s.expenses.length} bills • ${budgetPct}% of budget</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="section-header">
          <h3 class="section-title">Daily Cashflow Timeline</h3>
          <div class="chart-legend">
            <span><i class="legend-dot" style="background:#15803d;"></i>Inflow</span>
            <span><i class="legend-dot" style="background:#dc2626;"></i>Spend</span>
          </div>
        </div>
        ${renderDailyTimelineSVG(state.entries)}
      </div>

      <div class="card">
        <div class="section-header">
          <h3 class="section-title">Festival Targets &amp; Top Collectors</h3>
          <span class="badge badge-vip">${goalPct}% of goal</span>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>Collection Goal (${formatINR(cfg.collectionGoal)})</span><strong>${goalPct}%</strong></div>
          <div class="bar-track"><div class="bar-fill" style="width:${goalPct}%;background:var(--green);"></div></div>
        </div>
        <div class="bar-row" style="margin-bottom:14px;">
          <div class="bar-label"><span>Expense Budget (${formatINR(cfg.expenseBudget)})</span><strong>${budgetPct}%</strong></div>
          <div class="bar-track"><div class="bar-fill ${budgetPct > 100 ? 'over-budget' : ''}" style="width:${Math.min(100, budgetPct)}%;"></div></div>
        </div>
        <div class="kpi-label">Top Collectors</div>
        ${topCollectors.length === 0 ? '<p class="kpi-sub">No collections yet.</p>' : topCollectors.map(([m, v], i) => `
          <div class="leaderboard-row">
            <div class="leaderboard-left">
              <span class="rank-badge ${i === 0 ? 'top1' : ''}">${i + 1}</span>
              <strong>${escapeHTML(m)}</strong>
            </div>
            <strong class="text-green">${formatINR(v.collected)}</strong>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="section-header">
          <h3 class="section-title">Payment Mode Vaults</h3>
          ${iconSpan('wallet')}
        </div>
        ${activeModes.length === 0 ? '<p class="kpi-sub">No transactions yet.</p>' : `
        <div class="table-wrap desktop-table">
          <table>
            <thead><tr><th>Mode</th><th>Inflow</th><th>Outflow</th><th>Balance</th></tr></thead>
            <tbody>
              ${activeModes.map(([mode, v]) => `
                <tr>
                  <td>${renderModeBadge(mode)}</td>
                  <td class="text-green">${formatINR(v.in)}</td>
                  <td class="text-red">${formatINR(v.out)}</td>
                  <td><strong>${formatINR(v.in - v.out)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="mobile-tx-list">
          ${activeModes.map(([mode, v]) => `
            <div class="tx-row">
              <div class="tx-row-top">${renderModeBadge(mode)}<strong>${formatINR(v.in - v.out)}</strong></div>
              <div class="tx-row-meta"><span class="text-green">In ${formatINR(v.in)}</span><span>•</span><span class="text-red">Out ${formatINR(v.out)}</span></div>
            </div>
          `).join('')}
        </div>`}
      </div>

      <div class="card">
        <div class="section-header">
          <h3 class="section-title">Top Expense Categories</h3>
        </div>
        ${topCats.length === 0 ? '<p class="kpi-sub">No expenses recorded yet.</p>' : topCats.map(([cat, amt]) => `
          <div class="bar-row">
            <div class="bar-label"><span>${escapeHTML(cat)}</span><strong>${formatINR(amt)}</strong></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, Math.round((amt / maxCat) * 100))}%"></div></div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="card">
      <div class="section-header">
        <h3 class="section-title">Recent Activity</h3>
        <div class="no-print" style="display:flex;gap:8px;">
          <button class="btn btn-ghost btn-sm" id="dash-transfer-btn">⇄ Handover</button>
          <button class="btn btn-ghost btn-sm" id="dash-add-exp-btn">+ Expense</button>
        </div>
      </div>
      <div class="table-wrap desktop-table">
        <table>
          <thead><tr><th>When</th><th>Type</th><th>Description</th><th>Mode</th><th>Member</th><th>Amount</th></tr></thead>
          <tbody>
            ${recent.map((e) => `
              <tr>
                <td>${escapeHTML(formatDateTime(e.created_at, e.date))}</td>
                <td><span class="badge ${isTransferCategory(e.category) ? 'badge-transfer' : 'badge-upi'}">${escapeHTML(e.category && isTransferCategory(e.category) ? e.category : (ENTRY_TYPE_LABELS[e.entry_type] || e.entry_type))}</span></td>
                <td class="wrap-cell"><strong>${escapeHTML(e.name_or_item)}</strong></td>
                <td>${renderModeBadge(e.payment_mode)}</td>
                <td>${escapeHTML(e.member_name)}</td>
                <td class="${e.entry_type === ENTRY_TYPES.EXPENSE ? 'text-red' : 'text-green'}"><strong>${e.entry_type === ENTRY_TYPES.EXPENSE ? '-' : ''}${formatINR(e.amount)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="mobile-tx-list">
        ${recent.map((e) => `
          <div class="tx-row">
            <div class="tx-row-top">
              <div><strong>${escapeHTML(e.name_or_item)}</strong><div class="kpi-sub">${escapeHTML(formatDateTime(e.created_at, e.date))}</div></div>
              <strong class="${e.entry_type === ENTRY_TYPES.EXPENSE ? 'text-red' : 'text-green'}">${e.entry_type === ENTRY_TYPES.EXPENSE ? '-' : ''}${formatINR(e.amount)}</strong>
            </div>
            <div class="tx-row-meta">${renderModeBadge(e.payment_mode)}<span>By ${escapeHTML(e.member_name)}</span></div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  document.getElementById('dash-export-btn')?.addEventListener('click', () => {
    const file = exportLedgerToExcel(state.entries, state.year, state.memberName || 'KUSH', getActiveFestival().name);
    showToast(`Downloaded ${file}`);
  });
  document.getElementById('dash-chanda-btn')?.addEventListener('click', () => openChandaDrawer());
  document.getElementById('dash-add-exp-btn').addEventListener('click', openExpenseDrawer);
  document.getElementById('dash-transfer-btn').addEventListener('click', () => openTransferDrawer());
}

// ============================================================================
// CHANDA COLLECTION + DEDICATED 1000+ VIP DONORS HUB
// ============================================================================
function getTodayChandaContext() {
  const today = todayISO();
  const sAll = computeStats(state.entries);
  const todayEntries = sAll.chanda.filter((e) => e.date === today);
  const activeToday = todayEntries.filter((e) => !sAll.reversedIds.has(e.id));
  const netToday = activeToday.reduce((sum, e) => (isWriteOffMode(e.payment_mode) ? sum : sum + Number(e.amount || 0)), 0);
  const cashToday = activeToday.filter((e) => isCashMode(e.payment_mode)).reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const upiToday = activeToday.filter((e) => !isCashMode(e.payment_mode) && !isNonMonetaryMode(e.payment_mode)).reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const vipToday = activeToday.filter((e) => Number(e.amount) >= 1000).length;
  return { today, sAll, todayEntries, activeToday, netToday, cashToday, upiToday, vipToday };
}

function renderChandaTab(root) {
  const fest = getActiveFestival();
  const ctx = getTodayChandaContext();
  const cashCount = ctx.todayEntries.filter((e) => isCashMode(e.payment_mode)).length;
  const upiCount = ctx.todayEntries.filter((e) => !isCashMode(e.payment_mode) && !isNonMonetaryMode(e.payment_mode)).length;
  if (state.chandaFilter === 'today') state.chandaFilter = 'all';

  const modeSum = Math.max(ctx.cashToday + ctx.upiToday, 1);
  const cashPct = ctx.netToday > 0 ? Math.round((ctx.cashToday / modeSum) * 100) : 50;
  const upiPct = ctx.netToday > 0 ? 100 - cashPct : 50;

  const todayByCollector = {};
  ctx.activeToday.forEach((e) => {
    const m = e.member_name || 'Collector';
    todayByCollector[m] = (todayByCollector[m] || 0) + Number(e.amount || 0);
  });
  const topTodayCollectors = Object.entries(todayByCollector).sort((a, b) => b[1] - a[1]).slice(0, 5);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">${escapeHTML(translateFestivalName(fest.name))} — ${escapeHTML(tr('todays_chanda_title', "Today's Collection"))}</h1>
        <p class="page-subtitle">${escapeHTML(formatEventDateParts(ctx.today).full)} • ${escapeHTML(tr('active_collector', 'Active collector'))}: <strong>${escapeHTML(state.memberName || 'Select Member')}</strong></p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm" id="chanda-yt-btn">${iconSpan('video')} ${escapeHTML(tr('youtube_video_btn', 'Video Links'))}</button>
        <button type="button" class="btn btn-secondary btn-sm" id="chanda-show-qr-btn">${escapeHTML(tr('show_upi_qr', 'Show UPI QR'))}</button>
        <button type="button" class="btn btn-secondary btn-sm" id="chanda-add-exp-btn">${iconSpan('expense')} ${escapeHTML(tr('add_expense_btn', 'Add Expense'))}</button>
        <button class="btn btn-primary btn-sm" id="chanda-new-btn">${iconSpan('plus')} ${escapeHTML(tr('new_chanda_btn', 'New Chanda'))}</button>
      </div>
    </div>

    <div class="treasury-hero">
      <div class="treasury-main">
        <div>
          <div class="treasury-eyebrow">${escapeHTML(tr('todays_net_collection', "Today's Net Collection"))} (${escapeHTML(formatShortDate(ctx.today))})</div>
          <div class="hero-balance">${formatINR(ctx.netToday)}</div>
        </div>
        <div>
          <div class="hero-flow-bar">
            <div class="flow-in" style="width:${cashPct}%"></div>
            <div class="flow-out" style="width:${upiPct}%;background:#991b1b;"></div>
          </div>
          <div class="hero-meta">
            <span><strong>${ctx.activeToday.length}</strong> ${escapeHTML(tr('donors_today', 'donors today'))}</span>
            <span>${escapeHTML(tr('cash', 'Cash'))}: <strong class="text-green">${formatINR(ctx.cashToday)}</strong></span>
            <span>${escapeHTML(tr('upi', 'UPI'))}: <strong class="text-brand">${formatINR(ctx.upiToday)}</strong></span>
          </div>
        </div>
      </div>
      <div class="treasury-art">
        <img src="${APP_ROOT}assets/ganesha-icon.png?v=22" alt="KUSH Official Logo" />
      </div>
    </div>

    <div class="grid-3">
      <div class="card">
        <div class="kpi-label">${escapeHTML(tr('donors_today', "Today's Donors"))}</div>
        <div class="kpi-value">${ctx.activeToday.length}</div>
        <div class="kpi-sub">${ctx.vipToday} ${escapeHTML(tr('vip', 'VIP'))} (₹1,000+)</div>
      </div>
      <div class="card">
        <div class="kpi-label">${escapeHTML(tr('cash_collected_today', 'Cash Collected Today'))}</div>
        <div class="kpi-value text-green">${formatINR(ctx.cashToday)}</div>
        <div class="kpi-sub">${cashCount} ${escapeHTML(tr('cash', 'cash'))}</div>
      </div>
      <div class="card">
        <div class="kpi-label">${escapeHTML(tr('upi_collected_today', 'UPI Collected Today'))}</div>
        <div class="kpi-value">${formatINR(ctx.upiToday)}</div>
        <div class="kpi-sub">${upiCount} ${escapeHTML(tr('upi', 'UPI'))}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="section-header">
          <h3 class="section-title">${escapeHTML(tr('today_by_collector', 'Today by Collector'))}</h3>
          <span class="badge badge-synced">${escapeHTML(formatShortDate(ctx.today))}</span>
        </div>
        ${topTodayCollectors.length === 0 ? `<p class="kpi-sub">${escapeHTML(tr('no_collections_today', 'No collections recorded today yet.'))}</p>` : topTodayCollectors.map(([m, amt], i) => `
          <div class="leaderboard-row">
            <div class="leaderboard-left">
              <span class="rank-badge ${i === 0 ? 'top1' : ''}">${i + 1}</span>
              <strong>${escapeHTML(m)}</strong>
            </div>
            <strong class="text-green">${formatINR(amt)}</strong>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div class="section-header">
          <h3 class="section-title">${escapeHTML(tr('quick_collect', 'Quick Collect'))}</h3>
          <span class="kpi-sub">${escapeHTML(tr('quick_collect_sub', "Tap an amount to log today's donor"))}</span>
        </div>
        <div class="chip-row" style="margin-bottom:10px;">
          ${QUICK_AMOUNTS.map((amt) => `<button type="button" class="amount-chip quick-open-chanda" data-amt="${amt}">+ ₹${amt.toLocaleString('en-IN')}</button>`).join('')}
        </div>
        <p class="kpi-sub">All entries save offline immediately and issue an official PNG Blessing Receipt.</p>
      </div>
    </div>

    <div class="card">
      <div class="section-header">
        <div class="segmented-bar" id="chanda-seg-filter">
          <button class="seg-btn ${state.chandaFilter === 'all' ? 'active' : ''}" data-cf="all">${escapeHTML(tr('all', 'All'))} (${ctx.todayEntries.length})</button>
          <button class="seg-btn ${state.chandaFilter === 'vip' ? 'active' : ''}" data-cf="vip">${escapeHTML(tr('vip', 'VIP'))} (${ctx.vipToday})</button>
          <button class="seg-btn ${state.chandaFilter === 'cash' ? 'active' : ''}" data-cf="cash">${escapeHTML(tr('cash', 'Cash'))} (${cashCount})</button>
          <button class="seg-btn ${state.chandaFilter === 'upi' ? 'active' : ''}" data-cf="upi">${escapeHTML(tr('upi', 'UPI'))} (${upiCount})</button>
        </div>
        <div class="filter-bar">
          <input type="search" id="chanda-search" class="form-control" placeholder="${escapeHTML(tr('search_today_placeholder', "Search today's donor, mobile, collector…"))}" value="${escapeHTML(state.chandaSearch)}" />
        </div>
      </div>
      <div id="chanda-register-body"></div>
    </div>
  `;

  document.getElementById('chanda-new-btn').addEventListener('click', () => openChandaDrawer());
  document.getElementById('chanda-yt-btn').addEventListener('click', () => switchTab('videos'));
  document.getElementById('chanda-add-exp-btn').addEventListener('click', openExpenseDrawer);
  document.getElementById('chanda-show-qr-btn').addEventListener('click', () => {
    openModal('KUSH Official UPI QR', `
      <div class="upi-qr-box" style="margin-top:0;">
        <img src="${APP_ROOT}assets/upi-qr.png" alt="KUSH UPI QR Code" class="upi-qr-img" style="width:240px;" />
        <div class="upi-qr-caption">Ask donor to scan &amp; pay via any UPI app</div>
      </div>
    `);
  });
  root.querySelectorAll('.quick-open-chanda').forEach((btn) => {
    btn.addEventListener('click', () => openChandaDrawer(btn.dataset.amt));
  });
  document.querySelectorAll('#chanda-seg-filter [data-cf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chandaFilter = btn.dataset.cf;
      document.querySelectorAll('#chanda-seg-filter [data-cf]').forEach((b) => b.classList.toggle('active', b.dataset.cf === state.chandaFilter));
      renderChandaList();
    });
  });
  document.getElementById('chanda-search').addEventListener('input', (e) => { state.chandaSearch = e.target.value; renderChandaList(); });
  renderChandaList();
}

/**
 * Render interactive Events Calendar & Event Manager (Add / Edit / Delete + Month Grid + YouTube).
 * Shared between /chanda (Events tab) and /admin (Events Calendar tab).
 */
function renderEventsManager(root, { includePageHeader = false, showPublicLink = false } = {}) {
  const fest = getActiveFestival();
  const allEvents = getEvents(state.year, fest.id);
  const filtered = allEvents.filter((e) => {
    if (state.chandaCalCategory !== 'all' && e.category !== state.chandaCalCategory) return false;
    if (state.chandaCalDate && e.date !== state.chandaCalDate) return false;
    return true;
  });

  const actionButtons = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      ${state.chandaCalDate ? `<button type="button" class="btn btn-secondary btn-sm" id="evt-clear-date">Showing ${escapeHTML(formatEventDateParts(state.chandaCalDate).full)} ✕</button>` : ''}
      ${showPublicLink ? `<a class="btn btn-ghost btn-sm" href="${APP_ROOT}home/" target="_blank" rel="noopener">${iconSpan('calendar')} View Public Page</a>` : ''}
      <button type="button" class="btn btn-secondary btn-sm" id="evt-yt-btn">${iconSpan('video')} ${escapeHTML(tr('youtube_video_btn', 'Video Links'))}</button>
      <button type="button" class="btn btn-secondary btn-sm" id="evt-seed-btn">${escapeHTML(tr('load_sample_events', 'Load Sample Events'))}</button>
      <button type="button" class="btn btn-primary btn-sm" id="evt-add-btn">${iconSpan('plus')} ${escapeHTML(tr('add_event', 'Add Event'))}</button>
    </div>
  `;

  root.innerHTML = `
    ${includePageHeader ? `
      <div class="page-head">
        <div>
          <h1 class="page-title">KUSH ${escapeHTML(translateFestivalName(fest.name))} ${state.year}</h1>
          <p class="page-subtitle">${escapeHTML(tr('manage_events_sub', 'Add, edit, or manage festival events & YouTube video shown on the public page (/).'))}</p>
        </div>
        ${actionButtons}
      </div>
    ` : `
      <div class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:0;">
          <div>
            <h3 class="section-title">${escapeHTML(tr('admin_nav_events_full', 'Events Calendar Manager'))} (${allEvents.length})</h3>
            <p class="kpi-sub">${escapeHTML(tr('manage_events_sub', 'Events published here appear immediately on the public home page (/) for everyone.'))}</p>
          </div>
          ${actionButtons}
        </div>
      </div>
    `}

    <div class="public-cal-layout">
      <div class="card">
        <h3 class="section-title" style="margin-bottom:10px;">${escapeHTML(tr('telugu_festival_cal', 'Telugu Calendar'))}</h3>
        ${buildMonthGridHTML(state.year, state.chandaCalMonth, allEvents, state.chandaCalDate)}
      </div>

      <div class="card">
        <div class="section-header" style="margin-bottom:14px;">
          <div>
            <h3 class="section-title">${escapeHTML(tr('festival_schedule', 'Festival Schedule'))} (${filtered.length})</h3>
            <p class="kpi-sub">${escapeHTML(tr('all_times_ist', 'All times in IST • Kummarathopu Pandal'))}</p>
          </div>
          <div class="segmented-bar" id="evt-cal-cats">
            <button type="button" class="seg-btn ${state.chandaCalCategory === 'all' ? 'active' : ''}" data-cat="all">${escapeHTML(tr('all', 'All'))}</button>
            ${EVENT_CATEGORIES.map((c) => `
              <button type="button" class="seg-btn ${state.chandaCalCategory === c ? 'active' : ''}" data-cat="${escapeHTML(c)}">${escapeHTML(translateCategory(c))}</button>
            `).join('')}
          </div>
        </div>

        <div class="event-list">
          ${filtered.length === 0 ? `
            <div style="text-align:center;padding:34px 16px;color:var(--ink-3);">
              <p>${escapeHTML(tr('no_events_selection', 'No events scheduled for this selection yet.'))}</p>
              ${(state.chandaCalDate || state.chandaCalCategory !== 'all') ? `<button type="button" class="btn btn-secondary btn-sm" id="evt-reset-cal" style="margin-top:10px;">${escapeHTML(tr('show_all_events', 'Show All Events'))}</button>` : ''}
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
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <h4 class="event-title">${escapeHTML(e.title)}</h4>
                      ${e.featured ? '<span class="badge badge-vip">Featured</span>' : ''}
                      <span class="badge ${categoryBadgeClass(e.category)}">${escapeHTML(translateCategory(e.category))}</span>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn btn-secondary btn-sm btn-edit-event" data-id="${escapeHTML(e.id)}">${iconSpan('edit')} ${escapeHTML(tr('edit_btn', 'Edit'))}</button>
                      <button type="button" class="btn btn-ghost btn-sm btn-del-event" data-id="${escapeHTML(e.id)}" title="${escapeHTML(tr('remove_btn', 'Delete Event'))}">${iconSpan('trash')}</button>
                    </div>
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

  const rerender = () => renderEventsManager(root, { includePageHeader, showPublicLink });

  document.getElementById('evt-yt-btn')?.addEventListener('click', () => {
    if (isAdminRoute) openPublicVideoModal();
    else switchTab('videos');
  });
  document.getElementById('evt-add-btn')?.addEventListener('click', () => {
    openAdminEventModal(null, rerender);
  });
  document.getElementById('evt-seed-btn')?.addEventListener('click', () => {
    const list = resetSampleEvents(state.year, state.festivalId);
    pushEventsToCloud(state.year, list, state.festivalId);
    showToast(`Loaded ${list.length} sample events for ${getActiveFestival().name} ${state.year}`);
    rerender();
  });

  root.querySelectorAll('.btn-edit-event').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = allEvents.find((x) => x.id === btn.dataset.id);
      if (target) openAdminEventModal(target, rerender);
    });
  });
  root.querySelectorAll('.btn-del-event').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = deleteEvent(state.year, btn.dataset.id, state.festivalId);
      pushEventsToCloud(state.year, next, state.festivalId);
      showToast('Event removed from calendar');
      rerender();
    });
  });

  document.getElementById('cal-prev-month')?.addEventListener('click', () => {
    state.chandaCalMonth = (state.chandaCalMonth + 11) % 12;
    rerender();
  });
  document.getElementById('cal-jump-today')?.addEventListener('click', () => {
    const now = new Date();
    state.year = now.getFullYear();
    state.chandaCalMonth = now.getMonth();
    state.chandaCalDate = '';
    populateYearSelector();
    rerender();
  });
  document.getElementById('cal-next-month')?.addEventListener('click', () => {
    state.chandaCalMonth = (state.chandaCalMonth + 1) % 12;
    rerender();
  });
  root.querySelectorAll('[data-cal-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = btn.dataset.calDate;
      state.chandaCalDate = state.chandaCalDate === d ? '' : d;
      rerender();
    });
  });
  document.getElementById('evt-clear-date')?.addEventListener('click', () => {
    state.chandaCalDate = '';
    rerender();
  });
  document.getElementById('evt-reset-cal')?.addEventListener('click', () => {
    state.chandaCalDate = '';
    state.chandaCalCategory = 'all';
    rerender();
  });
  root.querySelectorAll('#evt-cal-cats [data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chandaCalCategory = btn.dataset.cat;
      rerender();
    });
  });
}

function renderChandaCalendar(root) {
  renderEventsManager(root, { includePageHeader: true, showPublicLink: false });
}

function renderChandaVideos(root) {
  const fest = getActiveFestival();
  const festLabel = translateFestivalName(fest.name);
  const videos = getPublicVideos(state.year, fest.id);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">KUSH ${escapeHTML(festLabel)} ${state.year} — ${escapeHTML(tr('festival_videos', 'Videos'))}</h1>
        <p class="page-subtitle">Paste one or multiple YouTube or Instagram video links below. Published links appear immediately on the public page (<code>/</code>).</p>
      </div>
      ${videos.length > 1 ? `
        <button type="button" class="btn btn-ghost btn-sm" id="yt-clear-all-btn">${iconSpan('trash')} Remove All (${videos.length})</button>
      ` : ''}
    </div>

    <div class="card" style="margin-bottom:16px;">
      <div class="section-header" style="margin-bottom:12px;">
        <div>
          <h3 class="section-title">${escapeHTML(tr('paste_yt_links', 'Paste Video Links'))}</h3>
          <p class="kpi-sub">Supports YouTube (<code>watch</code>, <code>youtu.be/</code>, <code>/live/</code>, <code>/shorts/</code>) &amp; Instagram (<code>/reel/</code>, <code>/p/</code>, <code>/tv/</code>) — one per line, space, or comma separated.</p>
        </div>
      </div>

      <form id="chanda-multi-video-form" style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-group">
          <label for="yt-multi-urls">Video URLs (YouTube / Instagram) *</label>
          <textarea
            id="yt-multi-urls"
            name="urls"
            class="form-control"
            rows="4"
            placeholder="https://www.youtube.com/watch?v=...&#10;https://youtu.be/...&#10;https://www.instagram.com/reel/..."
            required
          ></textarea>
        </div>
        <div class="form-group">
          <label for="yt-multi-title">Title / Caption (Optional)</label>
          <input
            type="text"
            id="yt-multi-title"
            name="title"
            class="form-control"
            placeholder="e.g. Day 1 Evening Aarati Highlight (you can also edit each video's title below)"
          />
        </div>
        <div>
          <button type="submit" class="btn btn-primary" id="yt-publish-btn">${iconSpan('video')} ${escapeHTML(tr('publish_btn', 'Publish'))}</button>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="section-header" style="margin-bottom:14px;">
        <div>
          <h3 class="section-title">${escapeHTML(tr('published_videos', 'Published Videos'))} (${videos.length})</h3>
          <p class="kpi-sub">Visible on <code>/</code> for KUSH ${escapeHTML(festLabel)} ${state.year}</p>
        </div>
      </div>

      ${videos.length === 0 ? `
        <div style="text-align:center;padding:34px 16px;color:var(--ink-3);">
          <p>No videos published yet for ${escapeHTML(festLabel)} ${state.year}.</p>
        </div>
      ` : `
        <div class="yt-saved-grid">
          ${videos.map((v, idx) => {
            const watchUrl = v.url || (v.platform === 'instagram' ? `https://www.instagram.com/reel/${v.videoId}/` : `https://www.youtube.com/watch?v=${v.videoId}`);
            const platformName = v.platform === 'instagram' ? 'Instagram' : 'YouTube';
            return `
              <article class="yt-saved-card" data-vid-id="${escapeHTML(v.id)}">
                <a
                  href="${escapeHTML(watchUrl)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="video-embed-wrap"
                  style="display:block;text-decoration:none;"
                  aria-label="Open ${escapeHTML(v.title || `Video ${idx + 1}`)} on ${platformName}"
                >
                  ${renderVideoThumbHTML(v, idx)}
                </a>
                <div class="yt-saved-body">
                  <div style="display:flex;gap:6px;align-items:center;">
                    <input
                      type="text"
                      class="form-control yt-edit-title-input"
                      data-id="${escapeHTML(v.id)}"
                      value="${escapeHTML(v.title || '')}"
                      placeholder="Video ${idx + 1} caption (optional)"
                    />
                    <button type="button" class="btn btn-secondary btn-sm btn-save-vid-title" data-id="${escapeHTML(v.id)}">Save</button>
                  </div>
                  <div class="yt-saved-meta">
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px;" title="${escapeHTML(v.url)}">${escapeHTML(v.url)}</span>
                    <button type="button" class="btn btn-ghost btn-sm btn-del-vid" data-id="${escapeHTML(v.id)}">${iconSpan('trash')} Remove</button>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;

  document.getElementById('chanda-multi-video-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const urlsText = document.getElementById('yt-multi-urls').value;
    const caption = document.getElementById('yt-multi-title').value;
    try {
      const res = addPublicVideos(
        state.year,
        urlsText,
        caption,
        state.memberName || 'Collector',
        state.festivalId
      );
      pushPublicVideoToCloud(state.year, res.videos, state.festivalId);
      let msg = res.addedCount > 0
        ? `Published ${res.addedCount} ${res.addedCount === 1 ? 'video' : 'videos'} to main page (/)`
        : 'All pasted videos are already published';
      if (res.skippedCount > 0 && res.addedCount > 0) msg += ` (${res.skippedCount} duplicate skipped)`;
      if (res.invalidTokens.length > 0) msg += ` • ${res.invalidTokens.length} invalid URL ignored`;
      showToast(msg);
      renderChandaVideos(root);
    } catch (err) {
      showToast(err.message || 'Please paste valid YouTube or Instagram links');
    }
  });

  document.getElementById('yt-clear-all-btn')?.addEventListener('click', () => {
    clearPublicVideo(state.year, state.festivalId);
    pushPublicVideoToCloud(state.year, [], state.festivalId);
    showToast('Removed all videos from main page');
    renderChandaVideos(root);
  });

  root.querySelectorAll('.btn-save-vid-title').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const input = root.querySelector(`.yt-edit-title-input[data-id="${CSS.escape(id)}"]`);
      const updated = updatePublicVideo(state.year, id, { title: input?.value || '' }, state.festivalId);
      pushPublicVideoToCloud(state.year, updated, state.festivalId);
      showToast('Video caption updated');
    });
  });

  root.querySelectorAll('.btn-del-vid').forEach((btn) => {
    btn.addEventListener('click', () => {
      const remaining = deletePublicVideo(state.year, btn.dataset.id, state.festivalId);
      pushPublicVideoToCloud(state.year, remaining, state.festivalId);
      showToast('Video removed from main page');
      renderChandaVideos(root);
    });
  });
}

/**
 * Shared Home Page Slideshow Uploader & Manager for /chanda and /admin.
 */
function renderSlidesManager(root, { includePageHeader = false } = {}) {
  const fest = getActiveFestival();
  const slides = getHeroSlides(state.year, fest.id);

  root.innerHTML = `
    ${includePageHeader ? `
      <div class="page-head">
        <div>
          <h1 class="page-title">KUSH ${escapeHTML(translateFestivalName(fest.name))} ${state.year} — ${escapeHTML(tr('admin_nav_slides_full', 'Home Slideshow'))}</h1>
          <p class="page-subtitle">Upload festival photos for the main page slideshow (<code>/</code>). You can select multiple photos at once.</p>
        </div>
        ${slides.length > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="slides-clear-all-btn">${iconSpan('trash')} Clear All (${slides.length})</button>` : ''}
      </div>
    ` : `
      <div class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:0;">
          <div>
            <h3 class="section-title">Home Page Slideshow Manager (${slides.length})</h3>
            <p class="kpi-sub">Upload multiple photos shown in the top slideshow banner on <code>/</code>.</p>
          </div>
          ${slides.length > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="slides-clear-all-btn">${iconSpan('trash')} Clear All (${slides.length})</button>` : ''}
        </div>
      </div>
    `}

    <div class="card" style="margin-bottom:16px;">
      <div class="section-header" style="margin-bottom:12px;">
        <div>
          <h3 class="section-title">Upload Slideshow Photos</h3>
          <p class="kpi-sub">Supports JPG, PNG, and WebP • Photos are optimized automatically for fast mobile loading.</p>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-group">
          <label for="slide-batch-caption">Optional Caption for Uploaded Photos</label>
          <input type="text" id="slide-batch-caption" class="form-control" placeholder="e.g. KUSH ${escapeHTML(fest.name)} ${state.year} Pandal Darshan" />
        </div>
        <label class="slide-upload-box" for="slides-file-input">
          <input type="file" id="slides-file-input" accept="image/*" multiple style="display:none;" />
          <span class="btn btn-primary btn-sm" style="pointer-events:none;">${iconSpan('upload')} Choose Photo(s) from Device</span>
          <span class="kpi-sub" id="slides-upload-status">Select one or multiple photos to add to the slideshow</span>
        </label>
      </div>
    </div>

    <div class="card">
      <div class="section-header" style="margin-bottom:14px;">
        <div>
          <h3 class="section-title">Published Slideshow Photos (${slides.length})</h3>
          <p class="kpi-sub">${slides.length === 0 ? 'Default KUSH banner is shown on / until you upload photos.' : 'Auto-plays on the main page (/) with swipe & arrow controls.'}</p>
        </div>
      </div>

      ${slides.length === 0 ? `
        <div style="text-align:center;padding:32px 16px;color:var(--ink-3);">
          <p>No custom slideshow photos uploaded yet for ${escapeHTML(fest.name)} ${state.year}.</p>
        </div>
      ` : `
        <div class="yt-saved-grid">
          ${slides.map((s, idx) => `
            <article class="yt-saved-card" data-slide-id="${escapeHTML(s.id)}">
              <div class="slide-preview-wrap">
                <img src="${escapeHTML(s.dataUrl)}" alt="${escapeHTML(s.caption || `Slide ${idx + 1}`)}" loading="lazy" decoding="async" />
              </div>
              <div class="yt-saved-body">
                <div style="display:flex;gap:6px;align-items:center;">
                  <input
                    type="text"
                    class="form-control slide-caption-input"
                    data-id="${escapeHTML(s.id)}"
                    value="${escapeHTML(s.caption || '')}"
                    placeholder="Slide ${idx + 1} caption (optional)"
                  />
                  <button type="button" class="btn btn-secondary btn-sm btn-save-slide-cap" data-id="${escapeHTML(s.id)}">Save</button>
                </div>
                <div class="yt-saved-meta">
                  <div style="display:flex;gap:4px;align-items:center;">
                    <span class="badge badge-brand">#${idx + 1}</span>
                    ${idx > 0 ? `<button type="button" class="btn btn-ghost btn-sm btn-move-slide" data-id="${escapeHTML(s.id)}" data-dir="-1" title="Move Earlier">‹</button>` : ''}
                    ${idx < slides.length - 1 ? `<button type="button" class="btn btn-ghost btn-sm btn-move-slide" data-id="${escapeHTML(s.id)}" data-dir="1" title="Move Later">›</button>` : ''}
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm btn-del-slide" data-id="${escapeHTML(s.id)}">${iconSpan('trash')} Remove</button>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      `}
    </div>
  `;

  const rerender = () => renderSlidesManager(root, { includePageHeader });

  document.getElementById('slides-file-input')?.addEventListener('change', async (ev) => {
    const files = Array.from(ev.target.files || []);
    if (files.length === 0) return;
    const statusEl = document.getElementById('slides-upload-status');
    const batchCaption = document.getElementById('slide-batch-caption')?.value?.trim() || '';
    if (statusEl) statusEl.textContent = `Compressing ${files.length} photo(s)…`;
    const uploadedBy = state.memberName || (isAdminRoute ? 'Admin' : 'Collector');

    let totalRaw = 0;
    let totalComp = 0;
    const results = await Promise.allSettled(
      files.map(async (file) => {
        totalRaw += file.size || 0;
        const dataUrl = await compressImageFileToDataUrl(file);
        totalComp += Math.round(dataUrl.length * 0.75);
        return { dataUrl, caption: batchCaption, uploadedBy };
      })
    );
    const newItems = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const failedCount = results.length - newItems.length;
    if (failedCount > 0) showToast(`Skipped ${failedCount} unsupported file(s)`);
    if (newItems.length > 0) {
      const updated = addHeroSlides(state.year, newItems, state.festivalId);
      pushHeroSlidesToCloud(state.year, updated, state.festivalId);
      const rawMB = (totalRaw / (1024 * 1024)).toFixed(1);
      const compKB = Math.max(1, Math.round(totalComp / 1024));
      showToast(`Added ${newItems.length} photo${newItems.length === 1 ? '' : 's'} (${rawMB} MB → ${compKB} KB)`);
    }
    rerender();
  });

  document.getElementById('slides-clear-all-btn')?.addEventListener('click', () => {
    clearHeroSlides(state.year, state.festivalId);
    pushHeroSlidesToCloud(state.year, [], state.festivalId);
    showToast('Cleared custom slideshow photos');
    rerender();
  });

  root.querySelectorAll('.btn-save-slide-cap').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const input = root.querySelector(`.slide-caption-input[data-id="${CSS.escape(id)}"]`);
      const updated = updateHeroSlide(state.year, id, { caption: input?.value || '' }, state.festivalId);
      pushHeroSlidesToCloud(state.year, updated, state.festivalId);
      showToast('Slide caption updated');
    });
  });

  root.querySelectorAll('.btn-move-slide').forEach((btn) => {
    btn.addEventListener('click', () => {
      const updated = moveHeroSlide(state.year, btn.dataset.id, Number(btn.dataset.dir), state.festivalId);
      pushHeroSlidesToCloud(state.year, updated, state.festivalId);
      rerender();
    });
  });

  root.querySelectorAll('.btn-del-slide').forEach((btn) => {
    btn.addEventListener('click', () => {
      const remaining = deleteHeroSlide(state.year, btn.dataset.id, state.festivalId);
      pushHeroSlidesToCloud(state.year, remaining, state.festivalId);
      showToast('Slide removed from slideshow');
      rerender();
    });
  });
}

function renderChandaVipHub() {
  const container = document.getElementById('chanda-register-body');
  if (!container) return;
  const s = computeStats(state.entries);
  const vips = s.chanda
    .filter((e) => Number(e.amount) >= 1000 && !s.reversedIds.has(e.id))
    .sort((a, b) => Number(b.amount) - Number(a.amount));

  const missingMobile = vips.filter((e) => !formatWhatsAppPhone(e.mobile));
  const vipSum = vips.reduce((acc, e) => acc + Number(e.amount || 0), 0);

  container.innerHTML = `
    <div class="summary-strip">
      <span><strong>${vips.length} VIP Donors (₹1,000+)</strong> • Total: <strong class="text-green">${formatINR(vipSum)}</strong> • ${missingMobile.length} missing mobile numbers</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" id="copy-vip-phones-btn">${iconSpan('copy')} Copy All VIP Numbers</button>
        <button class="btn btn-secondary btn-sm" id="export-vip-xlsx-btn">${iconSpan('download')} Export VIP Sheet</button>
      </div>
    </div>

    <div class="table-wrap desktop-table">
      <table>
        <thead><tr><th>Tier</th><th>Donor Name</th><th>Mobile</th><th>Amount</th><th>Mode</th><th>Date</th><th>Actions</th></tr></thead>
        <tbody>
          ${vips.length === 0 ? '<tr><td colspan="7" style="text-align:center;color:var(--ink-3);padding:24px;">No ₹1,000+ donors yet.</td></tr>' : vips.map((e) => {
            const amt = Number(e.amount);
            const tier = amt >= 5000 ? '₹5,000+' : amt >= 2000 ? '₹2,000+' : '₹1,000+';
            const phone = formatWhatsAppPhone(e.mobile);
            return `
              <tr>
                <td><span class="badge badge-vip">${tier}</span></td>
                <td><strong>${escapeHTML(e.name_or_item)}</strong></td>
                <td>${e.mobile ? escapeHTML(e.mobile) : '<span class="badge badge-adj">Missing</span>'}</td>
                <td class="text-green"><strong>${formatINR(amt)}</strong></td>
                <td>${renderModeBadge(e.payment_mode)}</td>
                <td>${escapeHTML(e.date)}</td>
                <td style="display:flex;gap:6px;">
                  ${phone ? `<a class="btn btn-ghost btn-sm" href="tel:+${phone}">${iconSpan('phone')} Call</a>` : ''}
                  <button class="btn btn-secondary btn-sm btn-view-receipt" data-id="${escapeHTML(e.id)}">Receipt</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
    <div class="mobile-tx-list">
      ${vips.length === 0 ? '<p class="kpi-sub">No ₹1,000+ donors yet.</p>' : vips.map((e) => {
        const phone = formatWhatsAppPhone(e.mobile);
        return `
          <div class="tx-row">
            <div class="tx-row-top">
              <div><strong>${escapeHTML(e.name_or_item)}</strong> <span class="badge badge-vip">VIP</span><div class="kpi-sub">${e.mobile ? escapeHTML(e.mobile) : 'Missing mobile'} • ${escapeHTML(e.date)}</div></div>
              <strong class="text-green">${formatINR(e.amount)}</strong>
            </div>
            <div class="tx-row-actions">
              ${phone ? `<a class="btn btn-ghost btn-sm" href="tel:+${phone}">${iconSpan('phone')} Call</a>` : ''}
              <button class="btn btn-secondary btn-sm btn-view-receipt" data-id="${escapeHTML(e.id)}">${iconSpan('whatsapp')} Receipt</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  document.getElementById('copy-vip-phones-btn').addEventListener('click', async () => {
    const nums = Array.from(new Set(vips.map((e) => formatWhatsAppPhone(e.mobile)).filter(Boolean)));
    if (nums.length === 0) {
      showToast('No valid VIP phone numbers to copy');
      return;
    }
    try {
      await navigator.clipboard.writeText(nums.join(', '));
      showToast(`Copied ${nums.length} VIP mobile numbers`);
    } catch {
      showToast('Could not copy to clipboard');
    }
  });

  document.getElementById('export-vip-xlsx-btn').addEventListener('click', () => {
    const file = exportLedgerToExcel(vips, state.year, 'KUSH_1000_ABOVE_VIP');
    showToast(`Exported ${file}`);
  });

  container.querySelectorAll('.btn-view-receipt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = state.entries.find((e) => e.id === btn.dataset.id);
      if (entry) showReceiptModal(entry);
    });
  });
}

function renderChandaList() {
  const container = document.getElementById('chanda-register-body');
  if (!container) return;
  const ctx = getTodayChandaContext();
  const s = ctx.sAll;
  let list = ctx.todayEntries;
  if (state.chandaFilter === 'vip') list = list.filter((e) => Number(e.amount) >= 1000 && !s.reversedIds.has(e.id));
  else if (state.chandaFilter === 'cash') list = list.filter((e) => isCashMode(e.payment_mode));
  else if (state.chandaFilter === 'upi') list = list.filter((e) => !isCashMode(e.payment_mode) && !isNonMonetaryMode(e.payment_mode));

  if (state.chandaSearch.trim()) {
    const q = state.chandaSearch.toLowerCase();
    list = list.filter((e) =>
      e.name_or_item.toLowerCase().includes(q) ||
      (e.mobile || '').includes(q) ||
      (e.member_name || '').toLowerCase().includes(q)
    );
  }

  list = sortList(list, state.chandaSort);
  const filteredTotal = list.reduce((sum, e) => (s.reversedIds.has(e.id) ? sum : sum + Number(e.amount || 0)), 0);

  container.innerHTML = `
    <div class="summary-strip">
      <span>Showing <strong>${list.length}</strong> donors</span>
      <span>Filtered Subtotal (Net): <strong class="text-green">${formatINR(filteredTotal)}</strong></span>
    </div>

    <div class="table-wrap desktop-table">
      <table>
        <thead>
          <tr>
            <th class="sortable" data-csort="date">Date${sortIndicator(state.chandaSort, 'date')}</th>
            <th class="sortable" data-csort="name">Donor${sortIndicator(state.chandaSort, 'name')}</th>
            <th class="sortable" data-csort="amount">Amount${sortIndicator(state.chandaSort, 'amount')}</th>
            <th>Mode</th>
            <th class="sortable" data-csort="member">Collector${sortIndicator(state.chandaSort, 'member')}</th>
            <th>Sync</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${list.length === 0 ? '<tr><td colspan="7" style="text-align:center;color:var(--ink-3);padding:28px;">No matching Chanda entries.</td></tr>' : list.map((e) => {
            const isVip = Number(e.amount) >= 1000;
            const isRev = s.reversedIds.has(e.id);
            return `
              <tr>
                <td>${escapeHTML(formatDateTime(e.created_at, e.date))}</td>
                <td class="wrap-cell">
                  <strong>${escapeHTML(e.name_or_item)}</strong>
                  ${isVip ? '<span class="badge badge-vip">VIP</span>' : ''}
                  ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}
                  ${e.mobile ? `<div class="kpi-sub">${escapeHTML(e.mobile)}</div>` : ''}
                </td>
                <td class="text-green"><strong>${formatINR(e.amount)}</strong></td>
                <td>${renderModeBadge(e.payment_mode)}</td>
                <td>${escapeHTML(e.member_name)}</td>
                <td>${renderSyncBadge(e.sync_status)}</td>
                <td style="display:flex; gap:6px; align-items:center;">
                  <button class="btn btn-secondary btn-sm btn-view-receipt" data-id="${escapeHTML(e.id)}">Receipt</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>

    <div class="mobile-tx-list">
      ${list.length === 0 ? '<p class="kpi-sub" style="text-align:center;padding:24px;">No matching Chanda entries.</p>' : list.map((e) => {
        const isVip = Number(e.amount) >= 1000;
        const isRev = s.reversedIds.has(e.id);
        const phone = formatWhatsAppPhone(e.mobile);
        return `
          <div class="tx-row ${isRev ? 'tx-reversed' : ''}">
            <div class="tx-row-top">
              <div>
                <strong>${escapeHTML(e.name_or_item)}</strong>
                ${isVip ? '<span class="badge badge-vip">VIP</span>' : ''}
                ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}
                <div class="kpi-sub">${escapeHTML(formatDateTime(e.created_at, e.date))}</div>
              </div>
              <strong class="text-green" style="font-size:1.05rem;">${formatINR(e.amount)}</strong>
            </div>
            <div class="tx-row-meta">
              ${renderModeBadge(e.payment_mode)}
              ${renderSyncBadge(e.sync_status)}
              <span>By ${escapeHTML(e.member_name)}</span>
              ${e.mobile ? `<span>• ${escapeHTML(e.mobile)}</span>` : ''}
            </div>
            <div class="tx-row-actions">
              ${phone ? `<a class="btn btn-ghost btn-sm" href="tel:+${phone}">${iconSpan('phone')}</a>` : ''}
              <button class="btn btn-secondary btn-sm btn-view-receipt" data-id="${escapeHTML(e.id)}">${iconSpan('whatsapp')} Blessing Receipt</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('[data-csort]').forEach((th) => {
    th.addEventListener('click', () => {
      const k = th.dataset.csort;
      if (state.chandaSort.key === k) state.chandaSort.dir = state.chandaSort.dir === 'asc' ? 'desc' : 'asc';
      else state.chandaSort = { key: k, dir: k === 'amount' ? 'desc' : 'asc' };
      renderChandaList();
    });
  });

  container.querySelectorAll('.btn-view-receipt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = state.entries.find((e) => e.id === btn.dataset.id);
      if (entry) showReceiptModal(entry);
    });
  });
}

// ============================================================================
// EXPENSES TAB (All Items | By Member | By Category | Budget vs Actual)
// ============================================================================
function renderExpensesTab(root) {
  const s = computeStats(state.entries);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Expenses</h1>
        <p class="page-subtitle">Net spent: <strong class="text-red">${formatINR(s.totalExpenses)}</strong> across ${s.expenses.length} bills</p>
      </div>
      <button class="btn btn-primary" id="exp-new-btn">${iconSpan('plus')} Add Expense</button>
    </div>

    <div class="card">
      <div class="section-header">
        <div class="segmented-bar">
          <button class="seg-btn ${state.expenseView === 'list' ? 'active' : ''}" data-eview="list">All Items</button>
          <button class="seg-btn ${state.expenseView === 'by_member' ? 'active' : ''}" data-eview="by_member">By Member</button>
          <button class="seg-btn ${state.expenseView === 'by_category' ? 'active' : ''}" data-eview="by_category">By Category</button>
          <button class="seg-btn ${state.expenseView === 'budget' ? 'active' : ''}" data-eview="budget">Budget vs Actual</button>
        </div>
        <div class="filter-bar">
          <input type="search" id="exp-search" class="form-control" placeholder="Search item, member…" value="${escapeHTML(state.expenseSearch)}" />
          <select id="exp-cat-filter" class="form-control">
            <option value="all">All Categories</option>
            ${EXPENSE_CATEGORIES.map((c) => `<option value="${escapeHTML(c)}" ${state.expenseCatFilter === c ? 'selected' : ''}>${escapeHTML(c)}</option>`).join('')}
          </select>
          <input type="date" id="exp-from" class="form-control" style="max-width:150px;" value="${escapeHTML(state.expenseFrom)}" />
          <input type="date" id="exp-to" class="form-control" style="max-width:150px;" value="${escapeHTML(state.expenseTo)}" />
        </div>
      </div>
      <div id="expense-register-body"></div>
    </div>
  `;

  document.getElementById('exp-new-btn').addEventListener('click', openExpenseDrawer);
  root.querySelectorAll('[data-eview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.expenseView = btn.dataset.eview;
      root.querySelectorAll('[data-eview]').forEach((b) => b.classList.toggle('active', b.dataset.eview === state.expenseView));
      renderExpensesList();
    });
  });
  document.getElementById('exp-search').addEventListener('input', (e) => { state.expenseSearch = e.target.value; renderExpensesList(); });
  document.getElementById('exp-cat-filter').addEventListener('change', (e) => { state.expenseCatFilter = e.target.value; renderExpensesList(); });
  document.getElementById('exp-from').addEventListener('change', (e) => { state.expenseFrom = e.target.value; renderExpensesList(); });
  document.getElementById('exp-to').addEventListener('change', (e) => { state.expenseTo = e.target.value; renderExpensesList(); });

  renderExpensesList();
}

function renderExpensesList() {
  const container = document.getElementById('expense-register-body');
  if (!container) return;
  const s = computeStats(state.entries);
  let list = s.expenses;

  if (state.expenseCatFilter !== 'all') list = list.filter((e) => (e.category || 'Miscellaneous') === state.expenseCatFilter);
  if (state.expenseFrom) list = list.filter((e) => (e.date || '') >= state.expenseFrom);
  if (state.expenseTo) list = list.filter((e) => (e.date || '') <= state.expenseTo);
  if (state.expenseSearch.trim()) {
    const q = state.expenseSearch.toLowerCase();
    list = list.filter((e) =>
      e.name_or_item.toLowerCase().includes(q) ||
      (e.member_name || '').toLowerCase().includes(q) ||
      (e.notes || '').toLowerCase().includes(q)
    );
  }
  list = sortList(list, state.expenseSort);
  const filteredTotal = list.reduce((sum, e) => (s.reversedIds.has(e.id) ? sum : sum + Number(e.amount || 0)), 0);

  if (state.expenseView === 'list') {
    container.innerHTML = `
      <div class="summary-strip">
        <span>Showing <strong>${list.length}</strong> bills</span>
        <span>Filtered Subtotal (Net): <strong class="text-red">${formatINR(filteredTotal)}</strong></span>
      </div>
      <div class="table-wrap desktop-table">
        <table>
          <thead>
            <tr>
              <th class="sortable" data-esort="date">Date${sortIndicator(state.expenseSort, 'date')}</th>
              <th class="sortable" data-esort="name">Item${sortIndicator(state.expenseSort, 'name')}</th>
              <th>Category</th>
              <th class="sortable" data-esort="amount">Amount${sortIndicator(state.expenseSort, 'amount')}</th>
              <th>Mode</th>
              <th class="sortable" data-esort="member">Paid By${sortIndicator(state.expenseSort, 'member')}</th>
              <th>Sync</th>
            </tr>
          </thead>
          <tbody>
            ${list.length === 0 ? '<tr><td colspan="7" style="text-align:center;color:var(--ink-3);padding:28px;">No matching expenses.</td></tr>' : list.map((e) => {
              const isRev = s.reversedIds.has(e.id);
              return `
                <tr>
                  <td>${escapeHTML(formatDateTime(e.created_at, e.date))}</td>
                  <td class="wrap-cell">
                    <strong>${escapeHTML(e.name_or_item)}</strong>
                    ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}
                    ${e.notes ? `<div class="kpi-sub">${escapeHTML(e.notes)}</div>` : ''}
                  </td>
                  <td>${escapeHTML(e.category || 'Miscellaneous')}</td>
                  <td class="text-red"><strong>${formatINR(e.amount)}</strong></td>
                  <td>${renderModeBadge(e.payment_mode)}</td>
                  <td>${escapeHTML(e.member_name)}</td>
                  <td>${renderSyncBadge(e.sync_status)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="mobile-tx-list">
        ${list.length === 0 ? '<p class="kpi-sub" style="text-align:center;padding:24px;">No matching expenses.</p>' : list.map((e) => {
          const isRev = s.reversedIds.has(e.id);
          return `
            <div class="tx-row ${isRev ? 'tx-reversed' : ''}">
              <div class="tx-row-top">
                <div>
                  <strong>${escapeHTML(e.name_or_item)}</strong> ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}
                  <div class="kpi-sub">${escapeHTML(e.category || 'Miscellaneous')} • ${escapeHTML(formatDateTime(e.created_at, e.date))}</div>
                </div>
                <strong class="text-red" style="font-size:1.05rem;">${formatINR(e.amount)}</strong>
              </div>
              <div class="tx-row-meta">
                ${renderModeBadge(e.payment_mode)}
                ${renderSyncBadge(e.sync_status)}
                <span>Paid by ${escapeHTML(e.member_name)}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    container.querySelectorAll('[data-esort]').forEach((th) => {
      th.addEventListener('click', () => {
        const k = th.dataset.esort;
        if (state.expenseSort.key === k) state.expenseSort.dir = state.expenseSort.dir === 'asc' ? 'desc' : 'asc';
        else state.expenseSort = { key: k, dir: k === 'amount' ? 'desc' : 'asc' };
        renderExpensesList();
      });
    });
  } else if (state.expenseView === 'by_member') {
    const byMem = {};
    list.forEach((e) => {
      const m = e.member_name || 'Unknown';
      if (!byMem[m]) byMem[m] = { netTotal: 0, items: [] };
      if (!s.reversedIds.has(e.id)) byMem[m].netTotal += Number(e.amount || 0);
      byMem[m].items.push(e);
    });
    container.innerHTML = Object.entries(byMem).map(([m, g]) => `
      <div class="card card-subtle" style="margin-bottom:12px;">
        <div class="section-header">
          <strong>${escapeHTML(m)}</strong>
          <span class="text-red"><strong>${formatINR(g.netTotal)}</strong> (${g.items.length} items)</span>
        </div>
        <div class="table-wrap desktop-table">
          <table>
            <thead><tr><th>Date</th><th>Item</th><th>Category</th><th>Amount</th><th>Mode</th></tr></thead>
            <tbody>
              ${g.items.map((e) => `<tr><td>${escapeHTML(e.date)}</td><td class="wrap-cell">${escapeHTML(e.name_or_item)} ${s.reversedIds.has(e.id) ? '<span class="badge badge-adj">Reversed</span>' : ''}</td><td>${escapeHTML(e.category)}</td><td class="text-red">${formatINR(e.amount)}</td><td>${renderModeBadge(e.payment_mode)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div class="mobile-tx-list">
          ${g.items.map((e) => `
            <div class="tx-row">
              <div class="tx-row-top">
                <div><strong>${escapeHTML(e.name_or_item)}</strong><div class="kpi-sub">${escapeHTML(e.date)} • ${escapeHTML(e.category)}</div></div>
                <strong class="text-red">${formatINR(e.amount)}</strong>
              </div>
              <div class="tx-row-meta">${renderModeBadge(e.payment_mode)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('') || '<p class="kpi-sub">No matching expenses.</p>';
  } else if (state.expenseView === 'by_category') {
    const cats = Object.entries(s.catMap).filter(([, a]) => a !== 0).sort((a, b) => b[1] - a[1]);
    container.innerHTML = cats.length === 0 ? '<p class="kpi-sub">No category expenses yet.</p>' : `
      <div class="table-wrap desktop-table">
        <table>
          <thead><tr><th>SL.No</th><th>Category</th><th>Net Expenditure</th></tr></thead>
          <tbody>
            ${cats.map(([c, amt], i) => `<tr><td>${i + 1}</td><td><strong>${escapeHTML(c)}</strong></td><td class="text-red"><strong>${formatINR(amt)}</strong></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="mobile-tx-list">
        ${cats.map(([c, amt]) => `<div class="tx-row"><div class="tx-row-top"><strong>${escapeHTML(c)}</strong><strong class="text-red">${formatINR(amt)}</strong></div></div>`).join('')}
      </div>
    `;
  } else {
    const cfg = getYearConfig(state.year);
    const allCats = EXPENSE_CATEGORIES.filter((c) => (s.catMap[c] || 0) !== 0 || (cfg.categoryBudgets[c] || 0) > 0);
    container.innerHTML = `
      <div class="table-wrap desktop-table">
        <table>
          <thead><tr><th>Category</th><th>Budget Target</th><th>Actual Net Spend</th><th>Variance</th><th>Usage</th></tr></thead>
          <tbody>
            ${allCats.map((c) => {
              const budget = Number(cfg.categoryBudgets[c] || 0);
              const actual = Number(s.catMap[c] || 0);
              const variance = budget - actual;
              const pct = budget > 0 ? Math.round((actual / budget) * 100) : (actual > 0 ? 100 : 0);
              return `
                <tr>
                  <td><strong>${escapeHTML(c)}</strong></td>
                  <td>${formatINR(budget)}</td>
                  <td class="text-red"><strong>${formatINR(actual)}</strong></td>
                  <td class="${variance >= 0 ? 'text-green' : 'text-red'}"><strong>${variance >= 0 ? '+' : ''}${formatINR(variance)}</strong></td>
                  <td style="min-width:140px;">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <div class="bar-track" style="flex:1;"><div class="bar-fill ${pct > 100 ? 'over-budget' : ''}" style="width:${Math.min(100, pct)}%;"></div></div>
                      <span class="kpi-sub" style="margin:0;">${pct}%</span>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="mobile-tx-list">
        ${allCats.map((c) => {
          const budget = Number(cfg.categoryBudgets[c] || 0);
          const actual = Number(s.catMap[c] || 0);
          return `
            <div class="tx-row">
              <div class="tx-row-top"><strong>${escapeHTML(c)}</strong><strong class="text-red">${formatINR(actual)} / ${formatINR(budget)}</strong></div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }
}

// ============================================================================
// MEMBERS & SPONSORS TAB (Sub-tabs for Members, Laddu, Annadanam, Lucky Draw/Hundi)
// ============================================================================
function renderMembersTab(root) {
  const s = computeStats(state.entries);
  const laddu = s.sponsors.filter((e) => (e.category || '').toLowerCase().includes('laddu'));
  const annadanam = s.sponsors.filter((e) => (e.category || '').toLowerCase().includes('annadanam'));
  const others = s.sponsors.filter((e) => !laddu.includes(e) && !annadanam.includes(e));

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Members &amp; Sponsors</h1>
        <p class="page-subtitle">KUSH Members: <strong>${formatINR(s.totalMembers)}</strong> • Sponsors, Laddu, Lucky Draw &amp; Hundi: <strong>${formatINR(s.totalSponsors)}</strong></p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" id="btn-add-sponsor">${iconSpan('plus')} Sponsor / Laddu / Hundi</button>
        <button class="btn btn-primary btn-sm" id="btn-add-mem-don">${iconSpan('plus')} Member Contribution</button>
      </div>
    </div>

    <div class="card">
      <div class="section-header">
        <div class="segmented-bar">
          <button class="seg-btn ${state.memberSubTab === 'all' ? 'active' : ''}" data-msub="all">All</button>
          <button class="seg-btn ${state.memberSubTab === 'members' ? 'active' : ''}" data-msub="members">Members (${s.members.length})</button>
          <button class="seg-btn ${state.memberSubTab === 'laddu' ? 'active' : ''}" data-msub="laddu">Laddu Auction (${laddu.length})</button>
          <button class="seg-btn ${state.memberSubTab === 'annadanam' ? 'active' : ''}" data-msub="annadanam">Annadanam (${annadanam.length})</button>
          <button class="seg-btn ${state.memberSubTab === 'other' ? 'active' : ''}" data-msub="other">General / Lucky Draw / Hundi (${others.length})</button>
        </div>
        <input type="search" id="member-search" class="form-control" style="max-width:250px;" placeholder="Search member or sponsor…" value="${escapeHTML(state.memberSearch)}" />
      </div>
      <div id="members-lists-body"></div>
    </div>
  `;

  document.getElementById('btn-add-mem-don').addEventListener('click', openMemberContributionDrawer);
  document.getElementById('btn-add-sponsor').addEventListener('click', openSponsorDrawer);
  root.querySelectorAll('[data-msub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.memberSubTab = btn.dataset.msub;
      root.querySelectorAll('[data-msub]').forEach((b) => b.classList.toggle('active', b.dataset.msub === state.memberSubTab));
      renderMembersLists();
    });
  });
  document.getElementById('member-search').addEventListener('input', (e) => {
    state.memberSearch = e.target.value;
    renderMembersLists();
  });

  renderMembersLists();
}

function renderMembersLists() {
  const container = document.getElementById('members-lists-body');
  if (!container) return;
  const s = computeStats(state.entries);
  const q = state.memberSearch.trim().toLowerCase();
  const matchQ = (e) => !q || e.name_or_item.toLowerCase().includes(q) || (e.in_kind_item || '').toLowerCase().includes(q);

  const membersList = s.members.filter(matchQ);
  const sponsorsFiltered = s.sponsors.filter(matchQ);
  const laddu = sponsorsFiltered.filter((e) => (e.category || '').toLowerCase().includes('laddu'));
  const annadanam = sponsorsFiltered.filter((e) => (e.category || '').toLowerCase().includes('annadanam'));
  const others = sponsorsFiltered.filter((e) => !laddu.includes(e) && !annadanam.includes(e));

  const renderSponsorBlock = (title, items) => `
    <div style="margin-top:14px;">
      <h4 class="kpi-label" style="margin-bottom:8px;">${title} (${items.length})</h4>
      <div class="table-wrap desktop-table">
        <table>
          <thead><tr><th>Name</th><th>Type / Item</th><th>Amount</th><th>Mode</th><th>Date</th></tr></thead>
          <tbody>
            ${items.length === 0 ? '<tr><td colspan="5" style="color:var(--ink-3);text-align:center;">No entries.</td></tr>' : items.map((e) => {
              const isRev = s.reversedIds.has(e.id);
              return `
                <tr>
                  <td><strong>${escapeHTML(e.name_or_item)}</strong> ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}</td>
                  <td class="wrap-cell">${escapeHTML(e.category)}${e.in_kind_item ? `<div class="kpi-sub">Item: ${escapeHTML(e.in_kind_item)}</div>` : ''}</td>
                  <td class="text-amber"><strong>${formatINR(e.amount)}</strong></td>
                  <td>${renderModeBadge(e.payment_mode)}</td>
                  <td>${escapeHTML(e.date)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="mobile-tx-list">
        ${items.length === 0 ? '<p class="kpi-sub">No entries.</p>' : items.map((e) => {
          const isRev = s.reversedIds.has(e.id);
          return `
            <div class="tx-row ${isRev ? 'tx-reversed' : ''}">
              <div class="tx-row-top">
                <div><strong>${escapeHTML(e.name_or_item)}</strong> ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}<div class="kpi-sub">${escapeHTML(e.category)}${e.in_kind_item ? ` • ${escapeHTML(e.in_kind_item)}` : ''}</div></div>
                <strong class="text-amber">${formatINR(e.amount)}</strong>
              </div>
              <div class="tx-row-meta">${renderModeBadge(e.payment_mode)}<span>${escapeHTML(e.date)}</span></div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  const renderMemberBlock = () => `
    <div>
      <h4 class="kpi-label" style="margin-bottom:8px;">KUSH Member Contributions (${membersList.length})</h4>
      <div class="table-wrap desktop-table">
        <table>
          <thead><tr><th>Member</th><th>Amount</th><th>Mode</th><th>Date</th></tr></thead>
          <tbody>
            ${membersList.length === 0 ? '<tr><td colspan="4" style="color:var(--ink-3);text-align:center;">No member contributions.</td></tr>' : membersList.map((e) => {
              const isRev = s.reversedIds.has(e.id);
              return `
                <tr>
                  <td><strong>${escapeHTML(e.name_or_item)}</strong> ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}</td>
                  <td class="text-green"><strong>${formatINR(e.amount)}</strong></td>
                  <td>${renderModeBadge(e.payment_mode)}</td>
                  <td>${escapeHTML(e.date)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="mobile-tx-list">
        ${membersList.length === 0 ? '<p class="kpi-sub">No member contributions.</p>' : membersList.map((e) => {
          const isRev = s.reversedIds.has(e.id);
          return `
            <div class="tx-row ${isRev ? 'tx-reversed' : ''}">
              <div class="tx-row-top">
                <div><strong>${escapeHTML(e.name_or_item)}</strong> ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}<div class="kpi-sub">${escapeHTML(e.date)}</div></div>
                <strong class="text-green">${formatINR(e.amount)}</strong>
              </div>
              <div class="tx-row-meta">${renderModeBadge(e.payment_mode)}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  if (state.memberSubTab === 'members') container.innerHTML = renderMemberBlock();
  else if (state.memberSubTab === 'laddu') container.innerHTML = renderSponsorBlock('Laddu Auction / Amount', laddu);
  else if (state.memberSubTab === 'annadanam') container.innerHTML = renderSponsorBlock('Annadanam Sponsors & Items', annadanam);
  else if (state.memberSubTab === 'other') container.innerHTML = renderSponsorBlock('General Sponsors, Lucky Draw & Hundi', others);
  else {
    container.innerHTML = renderMemberBlock() + renderSponsorBlock('All Sponsors, Laddu, Lucky Draw & Hundi', sponsorsFiltered);
  }
}

// ============================================================================
// ADMIN COMMAND CENTER
// ============================================================================
function logoutAdmin() {
  state.adminUnlocked = false;
  state.adminSubTab = 'dashboard';
  sessionStorage.removeItem('kush_admin_unlocked');
  closeModal();
  buildNav();
  renderCurrentTab();
  showToast('Logged out of Admin');
}

function getAdminPassword() {
  return localStorage.getItem(ADMIN_PASSWORD_KEY) || DEFAULT_ADMIN_PASSWORD;
}

function openChangePasswordModal() {
  openModal('Change Admin Password', `
    <form id="change-password-form" style="display:flex;flex-direction:column;gap:12px;">
      <div class="form-group">
        <label>Current Password *</label>
        <input type="password" name="current_password" class="form-control" placeholder="Enter current password" required autofocus />
      </div>
      <div class="form-group">
        <label>New Password * (min 4 characters)</label>
        <input type="password" name="new_password" class="form-control" minlength="4" placeholder="Enter new password" required />
      </div>
      <div class="form-group">
        <label>Confirm New Password *</label>
        <input type="password" name="confirm_password" class="form-control" minlength="4" placeholder="Re-enter new password" required />
      </div>
      <button type="submit" class="btn btn-primary full-width">Update Password</button>
    </form>
  `);

  document.getElementById('change-password-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const cur = String(fd.get('current_password') || '');
    const next = String(fd.get('new_password') || '').trim();
    const confirm = String(fd.get('confirm_password') || '').trim();
    if (cur !== getAdminPassword()) {
      showToast('Current password is incorrect');
      return;
    }
    if (next.length < 4) {
      showToast('New password must be at least 4 characters');
      return;
    }
    if (next !== confirm) {
      showToast('New passwords do not match');
      return;
    }
    localStorage.setItem(ADMIN_PASSWORD_KEY, next);
    closeModal();
    showToast('Admin password updated');
  });
}

function renderAdminTab(root) {
  if (!state.adminUnlocked) {
    root.innerHTML = `
      <div class="card" style="max-width:400px;margin:48px auto;text-align:center;">
        <div style="display:inline-flex;padding:12px;border-radius:12px;background:var(--brand-soft);color:var(--brand);margin-bottom:12px;">
          ${iconSpan('lock')}
        </div>
        <h2 class="section-title" style="margin-bottom:6px;">${escapeHTML(tr('admin_login_title', 'Admin Access'))}</h2>
        <p class="page-subtitle" style="margin-bottom:18px;">${escapeHTML(tr('admin_login_sub', 'Enter the admin password to open the Command Center.'))}</p>
        <form id="admin-password-form" style="display:flex;flex-direction:column;gap:12px;">
          <input type="password" name="password" class="form-control" placeholder="${escapeHTML(tr('admin_password_label', 'Enter admin password'))}" autocomplete="current-password" required autofocus />
          <button type="submit" class="btn btn-primary full-width">${escapeHTML(tr('unlock_admin', 'Unlock Admin'))}</button>
        </form>
      </div>
    `;
    document.getElementById('admin-password-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const entered = String(new FormData(ev.target).get('password') || '');
      if (entered === getAdminPassword()) {
        state.adminUnlocked = true;
        sessionStorage.setItem('kush_admin_unlocked', '1');
        buildNav();
        renderAdminTab(root);
      } else {
        showToast('Incorrect admin password');
      }
    });
    return;
  }

  root.innerHTML = `
    <div class="print-only-head">
      <div>
        <strong style="font-size:1.15rem;color:var(--brand);">KUSH — ${escapeHTML(getActiveFestival().name)} ${state.year} Financial Statement</strong>
        <div style="font-size:0.78rem;color:#57524b;">Kummarathopu Usthava Samithi Hungama • Generated ${escapeHTML(formatDateTime(new Date().toISOString()))}</div>
      </div>
    </div>
    <div class="page-head no-print">
      <div>
        <h1 class="page-title">${escapeHTML(tr('admin_title', 'Admin Command Center'))}</h1>
        <p class="page-subtitle">${escapeHTML(tr('live_festival_label', 'Live Festival'))}: <strong>${escapeHTML(getActiveFestival().name)}</strong> • ${escapeHTML(tr('admin_sub', 'Treasury, collector settlements, Excel consolidation & audit'))}</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" id="admin-live-fest-btn">${iconSpan('star')} ${escapeHTML(tr('live_festival_label', 'Live'))}: ${escapeHTML(getActiveFestival().name)}</button>
        <button class="btn btn-primary btn-sm" id="admin-add-exp-btn">${iconSpan('expense')} + ${escapeHTML(tr('admin_nav_expenses', 'Expense'))}</button>
        <button class="btn btn-secondary btn-sm" id="admin-change-pwd-btn">${iconSpan('lock')} ${escapeHTML(tr('change_password', 'Change Password'))}</button>
        <button class="btn btn-secondary btn-sm" id="admin-print-btn">${iconSpan('print')} ${escapeHTML(tr('print_report', 'Print Report'))}</button>
        <button class="btn btn-secondary btn-sm" id="admin-master-export">${iconSpan('download')} ${escapeHTML(tr('master_excel', 'Master Excel'))}</button>
        <button class="btn btn-ghost btn-sm" id="admin-logout-btn">${iconSpan('lock')} ${escapeHTML(tr('logout', 'Logout'))}</button>
      </div>
    </div>

    <div class="admin-main" id="admin-sub-content"></div>
  `;

  document.getElementById('admin-live-fest-btn').addEventListener('click', () => {
    state.adminSubTab = 'festivals';
    buildNav();
    renderAdminTab(root);
  });
  document.getElementById('admin-add-exp-btn').addEventListener('click', openExpenseDrawer);
  document.getElementById('admin-change-pwd-btn').addEventListener('click', openChangePasswordModal);
  document.getElementById('admin-logout-btn').addEventListener('click', logoutAdmin);
  document.getElementById('admin-print-btn').addEventListener('click', () => window.print());
  document.getElementById('admin-master-export').addEventListener('click', () => {
    const file = exportLedgerToExcel(state.entries, state.year, 'KUSH_ADMIN_MASTER', getActiveFestival().name);
    showToast(`Exported ${file}`);
  });

  const subRoot = document.getElementById('admin-sub-content');
  if (state.adminSubTab === 'dashboard') renderDashboard(subRoot, true);
  else if (state.adminSubTab === 'festivals') renderAdminFestivals(subRoot);
  else if (state.adminSubTab === 'blueprint') renderAdminBlueprint(subRoot);
  else if (state.adminSubTab === 'expenses') renderExpensesTab(subRoot);
  else if (state.adminSubTab === 'settlements') renderAdminSettlements(subRoot);
  else if (state.adminSubTab === 'consolidate') renderAdminConsolidator(subRoot);
  else if (state.adminSubTab === 'calendar') renderAdminCalendar(subRoot);
  else if (state.adminSubTab === 'slides') renderSlidesManager(subRoot, { includePageHeader: false });
  else if (state.adminSubTab === 'audit') renderAdminAudit(subRoot);
  else renderDashboard(subRoot, true);
}

function openAdminEventModal(existing = null, onSaved = null) {
  const isEdit = Boolean(existing);
  const defDate = existing?.date || `${state.year}-09-14`;
  openModal(isEdit ? 'Edit Event' : `Add KUSH ${state.year} Event`, `
    <form id="admin-event-form" class="form-grid">
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Event Title *</label>
        <input type="text" name="title" class="form-control" value="${escapeHTML(existing?.title || '')}" placeholder="e.g. Prana Pratishtha &amp; Maha Pooja" required autofocus />
      </div>
      <div class="form-group">
        <label>Date *</label>
        <input type="date" name="date" class="form-control" value="${escapeHTML(defDate)}" required />
      </div>
      <div class="form-group">
        <label>Time</label>
        <input type="text" name="time" class="form-control" value="${escapeHTML(existing?.time || '')}" placeholder="e.g. 07:30 AM or 6:30 PM – 9:00 PM" />
      </div>
      <div class="form-group">
        <label>Category *</label>
        <select name="category" class="form-control">
          ${EVENT_CATEGORIES.map((c) => `<option value="${escapeHTML(c)}" ${existing?.category === c ? 'selected' : ''}>${escapeHTML(c)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Venue / Location</label>
        <input type="text" name="venue" class="form-control" value="${escapeHTML(existing?.venue || 'KUSH Pandal, Kummarathopu')}" placeholder="KUSH Pandal" />
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Description / Notes</label>
        <textarea name="description" class="form-control" rows="3" placeholder="Details visible on the public events page">${escapeHTML(existing?.description || '')}</textarea>
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.84rem;color:var(--ink);">
          <input type="checkbox" name="featured" ${existing?.featured ? 'checked' : ''} />
          Highlight as Featured Event on Public Calendar
        </label>
      </div>
      <div style="grid-column: 1 / -1; margin-top:4px;">
        <button type="submit" class="btn btn-primary full-width">${iconSpan('calendar')} ${isEdit ? 'Save Changes' : 'Add Event to Calendar'}</button>
      </div>
    </form>
  `);

  withSubmitLock(document.getElementById('admin-event-form'), async (ev) => {
    const fd = new FormData(ev.target);
    upsertEvent(state.year, {
      id: existing?.id,
      title: fd.get('title'),
      date: fd.get('date'),
      time: fd.get('time'),
      category: fd.get('category'),
      venue: fd.get('venue'),
      description: fd.get('description'),
      featured: fd.get('featured') === 'on'
    }, state.festivalId);
    closeModal();
    showToast(isEdit ? 'Event updated on public calendar' : 'Event added to public calendar');
    pushEventsToCloud(state.year, getEvents(state.year, state.festivalId), state.festivalId);
    if (typeof onSaved === 'function') onSaved();
  });
}

function openFestivalModal(existing = null, onSaved = null) {
  const isEdit = Boolean(existing);
  const initTheme = existing?.themeId || 'gangamma';
  openModal(isEdit ? `Edit ${existing.name}` : 'Add New Festival', `
    ${isEdit ? '' : `
      <div class="kpi-label" style="margin-bottom:6px;">Quick Presets</div>
      <div class="chip-row" style="margin-bottom:12px;">
        ${FESTIVAL_PRESETS.map((p) => `<button type="button" class="amount-chip fest-preset-chip" data-preset="${escapeHTML(p.id)}">${escapeHTML(p.name)}</button>`).join('')}
      </div>
    `}
    <form id="festival-form" class="form-grid">
      <div class="form-group">
        <label>Festival Name *</label>
        <input type="text" name="name" id="fest-name-input" class="form-control" value="${escapeHTML(existing?.name || '')}" placeholder="e.g. Gangamma Jathara" required autofocus />
      </div>
      <div class="form-group">
        <label>Festival Year *</label>
        <input type="number" name="year" id="fest-year-input" class="form-control" min="2020" max="2100" value="${existing?.year || state.year}" required />
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Theme Palette *</label>
        <input type="hidden" name="themeId" id="fest-theme-input" value="${escapeHTML(initTheme)}" />
        <div class="swatch-picker">
          ${Object.values(FESTIVAL_THEMES).map((t) => `
            <button type="button" class="swatch-option ${initTheme === t.id ? 'active' : ''}" data-theme="${escapeHTML(t.id)}">
              <span class="swatch-dot" style="background:linear-gradient(135deg, ${t.brand}, ${t.tickerText});"></span>
              <span>${escapeHTML(t.label)}</span>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="form-group">
        <label>Blessing / Top Mantra *</label>
        <input type="text" name="mantra" id="fest-mantra-input" class="form-control" value="${escapeHTML(existing?.mantra || FESTIVAL_PRESETS[1].mantra)}" placeholder="e.g. Om Sri Gangamma Thalli Namaha" required />
      </div>
      <div class="form-group">
        <label>Default Venue</label>
        <input type="text" name="venue" id="fest-venue-input" class="form-control" value="${escapeHTML(existing?.venue || 'KUSH Pandal, Kummarathopu')}" />
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Receipt Closing Blessing</label>
        <input type="text" name="blessing" id="fest-blessing-input" class="form-control" value="${escapeHTML(existing?.blessing || FESTIVAL_PRESETS[1].blessing)}" />
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Public Page Tagline</label>
        <input type="text" name="tagline" id="fest-tagline-input" class="form-control" value="${escapeHTML(existing?.tagline || '')}" placeholder="Shown under title on public page (/)" />
      </div>
      <div style="grid-column: 1 / -1; margin-top:4px;">
        <button type="submit" class="btn btn-primary full-width">${iconSpan('star')} ${isEdit ? 'Save Festival & Theme' : 'Create Festival'}</button>
      </div>
    </form>
  `);

  const form = document.getElementById('festival-form');
  const setThemeSelection = (tId) => {
    document.getElementById('fest-theme-input').value = tId;
    form.querySelectorAll('.swatch-option').forEach((b) => b.classList.toggle('active', b.dataset.theme === tId));
  };
  form.querySelectorAll('.swatch-option').forEach((btn) => {
    btn.addEventListener('click', () => setThemeSelection(btn.dataset.theme));
  });
  document.querySelectorAll('.fest-preset-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const p = FESTIVAL_PRESETS.find((x) => x.id === chip.dataset.preset);
      if (!p) return;
      document.getElementById('fest-name-input').value = p.name;
      document.getElementById('fest-mantra-input').value = p.mantra;
      document.getElementById('fest-venue-input').value = p.venue;
      document.getElementById('fest-blessing-input').value = p.blessing;
      document.getElementById('fest-tagline-input').value = p.tagline;
      setThemeSelection(p.themeId);
    });
  });

  withSubmitLock(form, async (ev) => {
    const fd = new FormData(ev.target);
    const saved = upsertFestival({
      id: existing?.id,
      name: fd.get('name'),
      year: Number(fd.get('year')),
      themeId: fd.get('themeId'),
      mantra: fd.get('mantra'),
      venue: fd.get('venue'),
      blessing: fd.get('blessing'),
      tagline: fd.get('tagline')
    });
    if (saved.id === state.festivalId) {
      applyFestivalTheme(saved);
    }
    pushFestivalConfigToCloud(getActiveFestival().id, getFestivals());
    closeModal();
    showToast(isEdit ? `Updated ${saved.name}` : `Added festival: ${saved.name}`);
    if (typeof onSaved === 'function') onSaved(saved);
  });
}

function renderAdminFestivals(subRoot) {
  const active = getActiveFestival();
  const festivals = getFestivals();

  subRoot.innerHTML = `
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Festivals &amp; Live Theme Control (${festivals.length})</h3>
          <p class="kpi-sub">Making a festival <strong>Live</strong> updates the theme colors, events calendar, receipts &amp; active ledger across <code>/</code>, <code>/chanda</code>, and <code>/admin</code>.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="admin-add-fest-btn">${iconSpan('plus')} Add Festival</button>
      </div>

      <div class="festival-grid">
        ${festivals.map((f) => {
          const isLive = f.id === active.id;
          const theme = resolveFestivalTheme(f);
          const evCount = getEvents(f.year || state.year, f.id).length;
          return `
            <div class="festival-card ${isLive ? 'is-live' : ''}">
              <div class="festival-swatch-bar" style="background:linear-gradient(90deg, ${theme.heroStart}, ${theme.brand}, ${theme.tickerText});"></div>
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div>
                  <h4 style="font-size:1.02rem;font-weight:700;color:var(--ink);">${escapeHTML(f.name)} (${escapeHTML(String(f.year || state.year))})</h4>
                  <div class="kpi-sub">${escapeHTML(f.mantra)}</div>
                </div>
                ${isLive ? '<span class="badge badge-synced">LIVE NOW</span>' : '<span class="badge badge-upi">Standby</span>'}
              </div>
              <div class="kpi-sub">${escapeHTML(theme.label)} • ${evCount} calendar ${evCount === 1 ? 'event' : 'events'}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:4px;">
                ${isLive ? '' : `<button type="button" class="btn btn-primary btn-sm btn-make-live-fest" data-id="${escapeHTML(f.id)}">Make Live</button>`}
                <button type="button" class="btn btn-secondary btn-sm btn-edit-fest" data-id="${escapeHTML(f.id)}">${iconSpan('edit')} Edit</button>
                ${isLive ? '' : `<button type="button" class="btn btn-ghost btn-sm btn-del-fest" data-id="${escapeHTML(f.id)}" title="Delete Festival">${iconSpan('trash')}</button>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  document.getElementById('admin-add-fest-btn').addEventListener('click', () => {
    openFestivalModal(null, () => renderAdminFestivals(subRoot));
  });

  subRoot.querySelectorAll('.btn-make-live-fest').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const next = setActiveFestival(btn.dataset.id);
      state.festivalId = next.id;
      if (next.year) state.year = Number(next.year);
      addFestivalYear(state.year);
      populateYearSelector();
      state.chandaCalMonthSet = false;
      applyFestivalTheme(next);
      pushFestivalConfigToCloud(next.id, getFestivals());
      showToast(`${next.name} is now LIVE across the site!`);
      await loadData();
      buildNav();
    });
  });

  subRoot.querySelectorAll('.btn-edit-fest').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = festivals.find((x) => x.id === btn.dataset.id);
      if (target) openFestivalModal(target, async () => {
        await loadData();
        buildNav();
      });
    });
  });

  subRoot.querySelectorAll('.btn-del-fest').forEach((btn) => {
    btn.addEventListener('click', () => {
      try {
        deleteFestival(btn.dataset.id);
        pushFestivalConfigToCloud(getActiveFestival().id, getFestivals());
        showToast('Festival removed');
        renderAdminFestivals(subRoot);
      } catch (err) {
        showToast(err.message);
      }
    });
  });
}

function renderAdminCalendar(subRoot) {
  renderEventsManager(subRoot, { includePageHeader: false, showPublicLink: true });
}

function renderAdminBlueprint(subRoot) {
  const s = computeStats(state.entries);
  const cfg = getYearConfig(state.year);

  let cashIn = 0, cashOut = 0, upiIn = 0, upiOut = 0;
  Object.entries(s.modeMap).forEach(([mode, v]) => {
    if (isNonMonetaryMode(mode)) return;
    if (isCashMode(mode)) { cashIn += v.in; cashOut += v.out; }
    else { upiIn += v.in; upiOut += v.out; }
  });
  const inKindCount = s.sponsors.filter((e) => isNonMonetaryMode(e.payment_mode) || Boolean(e.in_kind_item)).length;
  const activeCats = Object.entries(s.catMap).filter(([, amt]) => amt !== 0).sort((a, b) => b[1] - a[1]);

  // Data Health Checks
  const vipsNoPhone = s.chanda.filter((e) => Number(e.amount) >= 1000 && !s.reversedIds.has(e.id) && !formatWhatsAppPhone(e.mobile)).length;
  const miscExpenses = s.expenses.filter((e) => (e.category || 'Miscellaneous') === 'Miscellaneous' && !s.reversedIds.has(e.id)).length;
  const unattributed = state.entries.filter((e) => !e.member_name || e.member_name === 'KUSH Collector' || e.member_name === 'Unknown').length;

  subRoot.innerHTML = `
    <div class="reconcile-banner">
      <div class="reconcile-col">
        <div class="kpi-label">Physical Cash Net</div>
        <div class="kpi-value ${cashIn - cashOut >= 0 ? 'text-green' : 'text-red'}">${formatINR(cashIn - cashOut)}</div>
        <div class="kpi-sub">In ${formatINR(cashIn)} − Out ${formatINR(cashOut)}</div>
      </div>
      <div class="reconcile-col">
        <div class="kpi-label">UPI / Bank Net</div>
        <div class="kpi-value">${formatINR(upiIn - upiOut)}</div>
        <div class="kpi-sub">In ${formatINR(upiIn)} − Out ${formatINR(upiOut)}</div>
      </div>
      <div class="reconcile-col">
        <div class="kpi-label">Reconciled Treasury</div>
        <div class="kpi-value text-brand">${formatINR(s.netBalance)}</div>
        <div class="kpi-sub">${state.pendingCount} pending cloud sync</div>
      </div>
      <div class="reconcile-col">
        <div class="kpi-label">In-Kind / Reversals</div>
        <div class="kpi-value">${inKindCount} / ${s.adjustments.filter((a) => !isTransferCategory(a.category)).length}</div>
        <div class="kpi-sub">Written-off: ${formatINR(s.writeOffTotal)}</div>
      </div>
    </div>

    <div class="grid-2 no-print">
      <div class="card">
        <div class="section-header">
          <h3 class="section-title">Festival Targets &amp; Budgets (${state.year})</h3>
        </div>
        <form id="budget-cfg-form" class="form-grid" style="margin-bottom:10px;">
          <div class="form-group">
            <label>Collection Goal (₹)</label>
            <input type="number" name="goal" class="form-control" value="${cfg.collectionGoal}" min="1000" required />
          </div>
          <div class="form-group">
            <label>Expense Budget (₹)</label>
            <input type="number" name="budget" class="form-control" value="${cfg.expenseBudget}" min="1000" required />
          </div>
          <div style="grid-column: 1 / -1; display:flex; gap:8px; flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary btn-sm">Save Targets</button>
            <button type="button" class="btn btn-secondary btn-sm" id="load-sample-btn">Load Sample 2026 Ledger</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="section-header">
          <h3 class="section-title">Data Health &amp; Follow-Up</h3>
          ${iconSpan('alert')}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="health-item">
            <span>VIP Donors (₹1,000+) missing mobile number</span>
            <strong class="${vipsNoPhone > 0 ? 'text-amber' : 'text-green'}">${vipsNoPhone}</strong>
          </div>
          <div class="health-item">
            <span>Expenses still tagged "Miscellaneous"</span>
            <strong class="${miscExpenses > 0 ? 'text-amber' : 'text-green'}">${miscExpenses}</strong>
          </div>
          <div class="health-item">
            <span>Entries with generic/missing collector</span>
            <strong class="${unattributed > 0 ? 'text-amber' : 'text-green'}">${unattributed}</strong>
          </div>
        </div>
      </div>
    </div>

    <div class="card no-print">
      <div class="section-header">
        <div>
          <h3 class="section-title">Festival Year Manager</h3>
          <p class="kpi-sub">Active: <strong>KUSH ${state.year}</strong> • Device <code>${escapeHTML(getDeviceId())}</code></p>
        </div>
      </div>
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
        <div class="chip-row" style="margin-bottom:0;">
          ${getFestivalYears().map((y) => `<button type="button" class="amount-chip ${y === state.year ? 'active' : ''}" data-switch-year="${y}">${y}</button>`).join('')}
        </div>
        <form id="add-year-form" style="display:flex;gap:8px;">
          <input type="number" name="new_year" min="2020" max="2100" class="form-control" placeholder="Add year (e.g. 2029)" style="width:165px;" required />
          <button type="submit" class="btn btn-secondary btn-sm">Add &amp; Switch</button>
        </form>
      </div>
    </div>

    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Category Expenditure Matrix (${activeCats.length} Active)</h3>
          <p class="kpi-sub">Net actual spend vs. 2026 category benchmarks</p>
        </div>
      </div>
      ${activeCats.length === 0 ? '<p class="kpi-sub">No expenses recorded for KUSH ' + state.year + ' yet.</p>' : `
        <div class="table-wrap desktop-table">
          <table>
            <thead><tr><th>#</th><th>Category</th><th>Net Spent</th><th>Benchmark</th><th>Share</th></tr></thead>
            <tbody>
              ${activeCats.map(([cat, amt], idx) => {
                const pct = s.totalExpenses > 0 ? Math.round((amt / s.totalExpenses) * 100) : 0;
                const bench = cfg.categoryBudgets[cat] || DEFAULT_2026_BUDGETS[cat] || 0;
                return `
                  <tr>
                    <td>${idx + 1}</td>
                    <td><strong>${escapeHTML(cat)}</strong></td>
                    <td class="text-red"><strong>${formatINR(amt)}</strong></td>
                    <td>${bench ? formatINR(bench) : '-'}</td>
                    <td style="min-width:140px;">
                      <div style="display:flex;align-items:center;gap:8px;">
                        <div class="bar-track" style="flex:1;"><div class="bar-fill" style="width:${Math.max(3, pct)}%"></div></div>
                        <span class="kpi-sub" style="margin:0;">${pct}%</span>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="mobile-tx-list">
          ${activeCats.map(([cat, amt]) => `<div class="tx-row"><div class="tx-row-top"><strong>${escapeHTML(cat)}</strong><strong class="text-red">${formatINR(amt)}</strong></div></div>`).join('')}
        </div>
      `}
    </div>
  `;

  document.getElementById('budget-cfg-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    saveYearConfig(state.year, {
      ...cfg,
      collectionGoal: Number(fd.get('goal')),
      expenseBudget: Number(fd.get('budget'))
    });
    showToast(`Saved KUSH ${state.year} targets`);
    renderAdminBlueprint(subRoot);
  });

  document.getElementById('load-sample-btn').addEventListener('click', loadBuiltInSampleData);

  document.getElementById('add-year-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const y = Number(new FormData(ev.target).get('new_year'));
    addFestivalYear(y);
    state.year = y;
    localStorage.setItem('kush_active_year', String(y));
    populateYearSelector();
    showToast(`Switched to KUSH ${y}`);
    loadData();
    runSync(true);
  });

  subRoot.querySelectorAll('[data-switch-year]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const y = Number(btn.dataset.switchYear);
      state.year = y;
      localStorage.setItem('kush_active_year', String(y));
      populateYearSelector();
      loadData();
      runSync(true);
    });
  });
}

function openMemberDrilldown(memberName) {
  const related = state.entries.filter(
    (e) => normalizeMemberName(e.member_name) === memberName || normalizeMemberName(e.in_kind_item) === memberName
  );
  openModal(`${memberName} — Ledger (${related.length})`, `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Amount</th><th>Mode</th></tr></thead>
        <tbody>
          ${related.map((e) => `
            <tr>
              <td>${escapeHTML(e.date)}</td>
              <td><span class="badge ${isTransferCategory(e.category) ? 'badge-transfer' : 'badge-upi'}">${escapeHTML(isTransferCategory(e.category) ? e.category : ENTRY_TYPE_LABELS[e.entry_type])}</span></td>
              <td class="wrap-cell">${escapeHTML(e.name_or_item)}</td>
              <td class="${e.entry_type === ENTRY_TYPES.EXPENSE ? 'text-red' : 'text-green'}"><strong>${formatINR(e.amount)}</strong></td>
              <td>${renderModeBadge(e.payment_mode)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `);
}

function renderAdminSettlements(subRoot) {
  const s = computeStats(state.entries);
  const roster = getMemberRoster();
  const rows = Object.entries(s.memberMap);

  subRoot.innerHTML = `
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Collector Settlements &amp; Cash-in-Hand</h3>
          <p class="kpi-sub">Click any member to inspect entries, or click <strong>Handover</strong> to record cash given to KUSH Bank</p>
        </div>
        <button class="btn btn-secondary btn-sm no-print" id="settle-new-xfer">${iconSpan('transfer')} New Handover</button>
      </div>
      ${rows.length === 0 ? '<p class="kpi-sub">No member activity recorded for this year yet.</p>' : `
      <div class="table-wrap desktop-table">
        <table>
          <thead><tr><th>Member</th><th>Cash In</th><th>UPI In</th><th>Transfers (+/-)</th><th>Spent</th><th>Net Held</th><th class="no-print">Actions</th></tr></thead>
          <tbody>
            ${rows.map(([m, v]) => {
              const net = v.cashIn + v.upiIn + v.transferNet - v.spent;
              return `
                <tr>
                  <td><button type="button" class="btn btn-ghost btn-sm btn-drill-member" data-member="${escapeHTML(m)}" style="border:none;padding:2px 6px;font-weight:700;color:var(--ink);">${escapeHTML(m)} (${v.count})</button></td>
                  <td class="text-green">${formatINR(v.cashIn)}</td>
                  <td>${formatINR(v.upiIn)}</td>
                  <td class="text-blue">${v.transferNet >= 0 ? '+' : ''}${formatINR(v.transferNet)}</td>
                  <td class="text-red">${formatINR(v.spent)}</td>
                  <td><strong class="${net >= 0 ? 'text-green' : 'text-red'}">${formatINR(net)}</strong></td>
                  <td class="no-print" style="display:flex;gap:6px;">
                    ${net > 0 && m !== 'KUSH Bank' ? `<button class="btn btn-secondary btn-sm btn-handover" data-member="${escapeHTML(m)}" data-amt="${net}">Handover</button>` : ''}
                    <button class="btn btn-ghost btn-sm btn-export-member" data-member="${escapeHTML(m)}">${iconSpan('download')}</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="mobile-tx-list">
        ${rows.map(([m, v]) => {
          const net = v.cashIn + v.upiIn + v.transferNet - v.spent;
          return `
            <div class="tx-row">
              <div class="tx-row-top">
                <strong>${escapeHTML(m)} (${v.count})</strong>
                <strong class="${net >= 0 ? 'text-green' : 'text-red'}">${formatINR(net)}</strong>
              </div>
              <div class="tx-row-meta">
                <span class="text-green">Cash: ${formatINR(v.cashIn)}</span>
                <span>•</span>
                <span>UPI: ${formatINR(v.upiIn)}</span>
                <span>•</span>
                <span class="text-blue">Xfer: ${v.transferNet >= 0 ? '+' : ''}${formatINR(v.transferNet)}</span>
                <span>•</span>
                <span class="text-red">Spent: ${formatINR(v.spent)}</span>
              </div>
              <div class="tx-row-actions">
                <button class="btn btn-ghost btn-sm btn-drill-member" data-member="${escapeHTML(m)}">View Entries</button>
                ${net > 0 && m !== 'KUSH Bank' ? `<button class="btn btn-secondary btn-sm btn-handover" data-member="${escapeHTML(m)}" data-amt="${net}">Handover</button>` : ''}
                <button class="btn btn-ghost btn-sm btn-export-member" data-member="${escapeHTML(m)}">${iconSpan('download')}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>`}
    </div>

    <div class="card no-print">
      <div class="section-header">
        <div>
          <h3 class="section-title">KUSH Collector Roster (${roster.length})</h3>
          <p class="kpi-sub">Quick-select names available in Chanda, Expense &amp; Profile dropdowns</p>
        </div>
        <button class="btn btn-ghost btn-sm" id="reset-roster-btn">Reset Defaults</button>
      </div>
      <form id="add-roster-form" style="display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
        <input type="text" name="new_member" class="form-control" style="max-width:280px;" placeholder="Add new KUSH member name…" required />
        <button type="submit" class="btn btn-primary btn-sm">${iconSpan('plus')} Add Member</button>
      </form>
      <div class="chip-row" style="margin-bottom:0;">
        ${roster.map((m) => `
          <span class="badge badge-upi" style="padding:5px 10px;font-size:0.78rem;gap:6px;">
            ${escapeHTML(m)}
            <button type="button" class="roster-remove-btn" data-name="${escapeHTML(m)}" style="border:none;background:none;color:inherit;cursor:pointer;font-weight:700;" title="Remove">×</button>
          </span>
        `).join('')}
      </div>
    </div>
  `;

  document.getElementById('settle-new-xfer').addEventListener('click', () => openTransferDrawer());
  subRoot.querySelectorAll('.btn-drill-member').forEach((btn) => {
    btn.addEventListener('click', () => openMemberDrilldown(btn.dataset.member));
  });
  subRoot.querySelectorAll('.btn-handover').forEach((btn) => {
    btn.addEventListener('click', () => openTransferDrawer(btn.dataset.member, Number(btn.dataset.amt)));
  });
  subRoot.querySelectorAll('.btn-export-member').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.member;
      const subset = state.entries.filter((e) => normalizeMemberName(e.member_name) === m || normalizeMemberName(e.in_kind_item) === m);
      const file = exportLedgerToExcel(subset, state.year, `KUSH_${m}`);
      showToast(`Exported ${subset.length} entries for ${m} (${file})`);
    });
  });

  withSubmitLock(document.getElementById('add-roster-form'), async (ev) => {
    const nm = String(new FormData(ev.target).get('new_member') || '').trim();
    if (!nm) throw new Error('Enter a valid name');
    saveMemberRoster([...roster, nm]);
    showToast(`Added ${nm} to roster`);
    renderAdminSettlements(subRoot);
  });

  subRoot.querySelectorAll('.roster-remove-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.name;
      saveMemberRoster(roster.filter((m) => m !== target));
      showToast(`Removed ${target}`);
      renderAdminSettlements(subRoot);
    });
  });

  document.getElementById('reset-roster-btn').addEventListener('click', () => {
    saveMemberRoster(DEFAULT_MEMBERS);
    showToast('Roster reset to default KUSH members');
    renderAdminSettlements(subRoot);
  });
}

function renderAdminConsolidator(subRoot) {
  const prev = state.consolidatedPreview;
  let prevStats = null;
  if (prev) prevStats = computeStats(prev.entries);

  subRoot.innerHTML = `
    <div class="grid-2" style="margin-bottom:0;">
      <div class="card">
        <h3 class="section-title" style="margin-bottom:6px;">Export Current Device Excel</h3>
        <p class="kpi-sub" style="margin-bottom:14px;">Download a formatted 9-sheet <code>.xlsx</code> workbook for ${state.year}</p>
        <button class="btn btn-primary btn-sm" id="admin-export-btn">${iconSpan('download')} Download ${escapeHTML(state.memberName || 'KUSH')}_${state.year}_Ledger.xlsx</button>
      </div>

      <div class="card">
        <h3 class="section-title" style="margin-bottom:6px;">Full JSON Disaster Backup</h3>
        <p class="kpi-sub" style="margin-bottom:14px;">Lossless multi-year backup of all IndexedDB entries &amp; roster</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm" id="btn-export-json">${iconSpan('download')} Export JSON</button>
          <button class="btn btn-ghost btn-sm" id="btn-import-json">${iconSpan('upload')} Restore JSON</button>
          <input type="file" id="json-restore-input" accept=".json" style="display:none;" />
        </div>
      </div>
    </div>

    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Consolidate Member Excel Files &amp; Legacy KUSH 2026.xlsx</h3>
          <p class="kpi-sub">Select or drop multiple member <code>.xlsx</code> files (or <code>KUSH 2026.xlsx</code>). Deduplication is automatic.</p>
        </div>
      </div>

      <div class="dropzone" id="consolidate-dropzone">
        <div style="display:inline-flex;padding:11px;border-radius:12px;background:var(--brand-soft);color:var(--brand);margin-bottom:10px;">${iconSpan('upload')}</div>
        <div><strong>Click or Drag &amp; Drop Member Excel (.xlsx) Files Here</strong></div>
        <div class="kpi-sub">Select all 10 member files or legacy KUSH 2026.xlsx</div>
        <input type="file" id="consolidate-file-input" accept=".xlsx,.xls" multiple style="display:none;" />
      </div>

      ${prev && prevStats ? `
        <div style="margin-top:18px;">
          <div class="grid-kpi">
            <div class="card card-subtle"><div class="kpi-label">Unique Entries</div><div class="kpi-value">${prev.entries.length}</div><div class="kpi-sub">${prev.duplicatesSkipped} duplicates skipped</div></div>
            <div class="card card-subtle"><div class="kpi-label">Total Income (Realized)</div><div class="kpi-value text-green">${formatINR(prevStats.totalIncome)}</div></div>
            <div class="card card-subtle"><div class="kpi-label">Total Expenses</div><div class="kpi-value text-red">${formatINR(prevStats.totalExpenses)}</div></div>
            <div class="card card-subtle"><div class="kpi-label">Net Balance</div><div class="kpi-value">${formatINR(prevStats.netBalance)}</div></div>
          </div>

          <div class="section-header">
            <strong>Files Read (${prev.fileStats.length}) — Sample Rows Preview</strong>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-secondary btn-sm" id="btn-merge-local">Merge into My App</button>
              <button class="btn btn-primary btn-sm" id="btn-download-master">${iconSpan('download')} Download Master Consolidated .xlsx</button>
            </div>
          </div>
          <div class="table-wrap" style="margin-bottom:14px;">
            <table>
              <thead><tr><th>File Name</th><th>Rows Parsed</th></tr></thead>
              <tbody>
                ${prev.fileStats.map((f) => `<tr><td class="wrap-cell">${escapeHTML(f.fileName)}</td><td>${f.rowsRead}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Type</th><th>Name / Item</th><th>Amount</th><th>Mode</th><th>Member</th></tr></thead>
              <tbody>
                ${prev.entries.slice(0, 12).map((e) => `
                  <tr>
                    <td>${escapeHTML(e.date)}</td>
                    <td><span class="badge badge-upi">${escapeHTML(ENTRY_TYPE_LABELS[e.entry_type] || e.entry_type)}</span></td>
                    <td class="wrap-cell">${escapeHTML(e.name_or_item)}</td>
                    <td><strong>${formatINR(e.amount)}</strong></td>
                    <td>${renderModeBadge(e.payment_mode)}</td>
                    <td>${escapeHTML(e.member_name)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('admin-export-btn').addEventListener('click', () => {
    const file = exportLedgerToExcel(state.entries, state.year, state.memberName || 'KUSH');
    showToast(`Exported ${file}`);
  });

  document.getElementById('btn-export-json').addEventListener('click', async () => {
    const all = await getAllEntries();
    const payload = {
      exportedAt: new Date().toISOString(),
      roster: getMemberRoster(),
      years: getFestivalYears(),
      entries: all
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KUSH_Backup_${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${all.length} records to JSON backup`);
  });

  const jsonInput = document.getElementById('json-restore-input');
  document.getElementById('btn-import-json').addEventListener('click', () => jsonInput.click());
  jsonInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed.roster)) saveMemberRoster(parsed.roster);
      if (Array.isArray(parsed.years)) parsed.years.forEach((y) => addFestivalYear(y));
      populateYearSelector();
      const added = await mergeExternalEntries(parsed.entries || [], false);
      showToast(`Restored ${added} new entries from JSON backup`);
      await loadData();
    } catch (err) {
      showToast(`Invalid JSON backup: ${err.message}`);
    }
  });

  const dz = document.getElementById('consolidate-dropzone');
  const fileInput = document.getElementById('consolidate-file-input');
  dz.addEventListener('click', () => fileInput.click());
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', async (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    if (e.dataTransfer.files.length) await handleConsolidateFiles(e.dataTransfer.files, subRoot);
  });
  fileInput.addEventListener('change', async (e) => {
    if (e.target.files.length) await handleConsolidateFiles(e.target.files, subRoot);
  });

  if (prev) {
    document.getElementById('btn-merge-local').addEventListener('click', async () => {
      const added = await mergeExternalEntries(prev.entries, false);
      showToast(`Merged ${added} new entries into local ledger`);
      await loadData();
    });
    document.getElementById('btn-download-master').addEventListener('click', () => {
      const years = Array.from(new Set(prev.entries.map((e) => e.year)));
      const masterYear = years.length === 1 ? years[0] : state.year;
      const file = exportLedgerToExcel(prev.entries, masterYear, 'KUSH_MASTER_CONSOLIDATED');
      showToast(`Downloaded ${file}`);
    });
  }
}

async function handleConsolidateFiles(files, subRoot) {
  try {
    state.consolidatedPreview = await parseMemberExcelFiles(files);
    showToast(`Parsed ${state.consolidatedPreview.entries.length} unique entries`);
    renderAdminConsolidator(subRoot);
  } catch (err) {
    showToast(`Error reading Excel: ${err.message}`);
  }
}

function renderAdminAudit(subRoot) {
  const roster = Array.from(new Set(state.entries.map((e) => e.member_name).filter(Boolean))).sort();
  subRoot.innerHTML = `
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title" id="audit-title">Immutable Audit Log</h3>
          <p class="kpi-sub">Every entry with exact timestamp, creator, device ID, sync status, and linked reversals.</p>
        </div>
        <button class="btn btn-secondary btn-sm no-print" id="audit-csv-btn">${iconSpan('download')} Export CSV</button>
      </div>
      <div class="filter-bar no-print" style="margin-bottom:14px;">
        <input type="search" id="audit-search" class="form-control" placeholder="Search ID, name, member, notes…" value="${escapeHTML(state.auditSearch)}" />
        <select id="audit-type-filter" class="form-control">
          <option value="all" ${state.auditTypeFilter === 'all' ? 'selected' : ''}>All Types</option>
          ${Object.entries(ENTRY_TYPE_LABELS).map(([k, lbl]) => `<option value="${k}" ${state.auditTypeFilter === k ? 'selected' : ''}>${escapeHTML(lbl)}</option>`).join('')}
        </select>
        <select id="audit-member-filter" class="form-control">
          <option value="all">All Members</option>
          ${roster.map((m) => `<option value="${escapeHTML(m)}" ${state.auditMemberFilter === m ? 'selected' : ''}>${escapeHTML(m)}</option>`).join('')}
        </select>
        <input type="date" id="audit-from" class="form-control" style="max-width:145px;" value="${escapeHTML(state.auditFrom)}" />
        <input type="date" id="audit-to" class="form-control" style="max-width:145px;" value="${escapeHTML(state.auditTo)}" />
      </div>
      <div id="audit-list-body"></div>
    </div>
  `;

  document.getElementById('audit-search').addEventListener('input', (e) => { state.auditSearch = e.target.value; renderAuditList(); });
  document.getElementById('audit-type-filter').addEventListener('change', (e) => { state.auditTypeFilter = e.target.value; renderAuditList(); });
  document.getElementById('audit-member-filter').addEventListener('change', (e) => { state.auditMemberFilter = e.target.value; renderAuditList(); });
  document.getElementById('audit-from').addEventListener('change', (e) => { state.auditFrom = e.target.value; renderAuditList(); });
  document.getElementById('audit-to').addEventListener('change', (e) => { state.auditTo = e.target.value; renderAuditList(); });

  document.getElementById('audit-csv-btn').addEventListener('click', () => {
    const headers = ['ID', 'Year', 'Type', 'Date', 'Name', 'Category', 'Amount', 'Mode', 'Member', 'RefID', 'Notes', 'CreatedAt'];
    const csvRows = [
      headers.join(','),
      ...state.entries.map((e) =>
        [e.id, e.year, e.entry_type, e.date, e.name_or_item, e.category, e.amount, e.payment_mode, e.member_name, e.ref_entry_id, e.notes, e.created_at]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KUSH_${state.year}_Audit.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Audit CSV exported');
  });

  renderAuditList();
}

function renderAuditList() {
  const container = document.getElementById('audit-list-body');
  if (!container) return;
  const s = computeStats(state.entries);
  let list = state.entries;

  if (state.auditTypeFilter !== 'all') list = list.filter((e) => e.entry_type === state.auditTypeFilter);
  if (state.auditMemberFilter !== 'all') list = list.filter((e) => e.member_name === state.auditMemberFilter);
  if (state.auditFrom) list = list.filter((e) => (e.date || '') >= state.auditFrom);
  if (state.auditTo) list = list.filter((e) => (e.date || '') <= state.auditTo);

  if (state.auditSearch.trim()) {
    const q = state.auditSearch.toLowerCase();
    list = list.filter((e) =>
      e.id.toLowerCase().includes(q) ||
      e.name_or_item.toLowerCase().includes(q) ||
      (e.member_name || '').toLowerCase().includes(q) ||
      (e.notes || '').toLowerCase().includes(q)
    );
  }

  const titleEl = document.getElementById('audit-title');
  if (titleEl) titleEl.textContent = `Immutable Audit Log (${list.length})`;

  container.innerHTML = `
    <div class="table-wrap desktop-table">
      <table class="audit-table">
        <thead><tr><th>ID</th><th>Type</th><th>Timestamp</th><th>Name / Item</th><th>Amount</th><th>Mode</th><th>Member</th><th>Sync</th><th class="no-print"></th></tr></thead>
        <tbody>
          ${list.length === 0 ? '<tr><td colspan="9" style="text-align:center;color:var(--ink-3);padding:24px;">No matching records.</td></tr>' : list.map((e) => {
            const isRev = s.reversedIds.has(e.id);
            const isXfer = isTransferCategory(e.category);
            const canRev = e.entry_type !== ENTRY_TYPES.ADJUSTMENT && !isRev;
            const hl = state.highlightEntryId === e.id ? 'highlight-row' : '';
            return `
              <tr class="${hl}">
                <td><code>${escapeHTML(e.id.slice(0, 8))}</code></td>
                <td><span class="badge ${isXfer ? 'badge-transfer' : (e.entry_type === 'adjustment' ? 'badge-adj' : 'badge-upi')}">${escapeHTML(isXfer ? e.category : (ENTRY_TYPE_LABELS[e.entry_type] || e.entry_type))}</span></td>
                <td>${escapeHTML(formatDateTime(e.created_at, e.date))}</td>
                <td class="wrap-cell">
                  <strong>${escapeHTML(e.name_or_item)}</strong>
                  ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}
                  ${e.ref_entry_id ? `<button type="button" class="badge badge-upi jump-ref-btn" data-ref="${escapeHTML(e.ref_entry_id)}" style="border:none;cursor:pointer;">Ref #${escapeHTML(e.ref_entry_id.slice(0, 8))}</button>` : ''}
                  ${e.notes ? `<div class="kpi-sub">${escapeHTML(e.notes)}</div>` : ''}
                </td>
                <td><strong>${formatINR(e.amount)}</strong></td>
                <td>${renderModeBadge(e.payment_mode)}</td>
                <td>${escapeHTML(e.member_name)}</td>
                <td>${renderSyncBadge(e.sync_status)}</td>
                <td class="no-print">${canRev ? `<button class="btn btn-ghost btn-sm btn-reverse" data-id="${escapeHTML(e.id)}">${iconSpan('reverse')}</button>` : ''}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
    <div class="mobile-tx-list">
      ${list.length === 0 ? '<p class="kpi-sub" style="text-align:center;padding:24px;">No matching records.</p>' : list.map((e) => {
        const isRev = s.reversedIds.has(e.id);
        const canRev = e.entry_type !== ENTRY_TYPES.ADJUSTMENT && !isRev;
        return `
          <div class="tx-row ${isRev ? 'tx-reversed' : ''}">
            <div class="tx-row-top">
              <div>
                <span class="badge ${e.entry_type === 'adjustment' ? 'badge-adj' : 'badge-upi'}">${escapeHTML(ENTRY_TYPE_LABELS[e.entry_type] || e.entry_type)}</span>
                ${isRev ? '<span class="badge badge-adj">Reversed</span>' : ''}
                <div style="margin-top:4px;"><strong>${escapeHTML(e.name_or_item)}</strong></div>
                <div class="kpi-sub">#${escapeHTML(e.id.slice(0, 8))} • ${escapeHTML(formatDateTime(e.created_at, e.date))}</div>
              </div>
              <strong>${formatINR(e.amount)}</strong>
            </div>
            <div class="tx-row-meta">
              ${renderModeBadge(e.payment_mode)}
              ${renderSyncBadge(e.sync_status)}
              <span>By ${escapeHTML(e.member_name)}</span>
            </div>
            ${canRev ? `<div class="tx-row-actions"><button class="btn btn-ghost btn-sm btn-reverse" data-id="${escapeHTML(e.id)}">${iconSpan('reverse')} Reverse</button></div>` : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('.jump-ref-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.highlightEntryId = btn.dataset.ref;
      renderAuditList();
      setTimeout(() => { state.highlightEntryId = ''; }, 2500);
    });
  });
  bindReverseButtons(container);
}

// Reversal Modal (Replaces Delete)
function bindReverseButtons(root) {
  root.querySelectorAll('.btn-reverse').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.entries.find((e) => e.id === btn.dataset.id);
      if (!target) return;
      const s = computeStats(state.entries);
      if (s.reversedIds.has(target.id)) {
        showToast('This entry has already been reversed.');
        return;
      }

      const suggestedAmt = target.entry_type === ENTRY_TYPES.EXPENSE ? target.amount : -target.amount;
      openModal('Add Reversal / Correction Entry', `
        <p class="kpi-sub" style="margin-bottom:12px;">
          Original entry <code>${escapeHTML(target.id.slice(0, 8))}</code>: <strong>${escapeHTML(target.name_or_item)}</strong> (${formatINR(target.amount)}).
          Deletions are disabled; this creates an offsetting adjustment entry.
        </p>
        <form id="reverse-form" style="display:flex;flex-direction:column;gap:12px;">
          <div class="form-group">
            <label>Adjustment Amount (non-zero; negative subtracts income / positive reverses expense)</label>
            <input type="number" name="amount" class="form-control" value="${suggestedAmt}" required />
          </div>
          <div class="form-group">
            <label>Reason for Correction *</label>
            <input type="text" name="reason" class="form-control" placeholder="e.g. Typo in amount, duplicate entry" required />
          </div>
          <button type="submit" class="btn btn-primary">Commit Adjustment</button>
        </form>
      `);

      withSubmitLock(document.getElementById('reverse-form'), async (ev) => {
        const fd = new FormData(ev.target);
        const amt = Number(fd.get('amount'));
        const reason = String(fd.get('reason') || '').trim();
        if (!Number.isFinite(amt) || amt === 0) throw new Error('Adjustment amount cannot be 0.');
        if (!reason) throw new Error('Reason is required.');

        await appendEntry({
          year: state.year,
          entry_type: ENTRY_TYPES.ADJUSTMENT,
          date: todayISO(),
          name_or_item: `Reversal: ${target.name_or_item}`,
          amount: amt,
          payment_mode: target.payment_mode,
          category: target.category,
          member_name: target.member_name,
          ref_entry_id: target.id,
          notes: reason,
          created_by: state.memberName || 'Member'
        });
        closeModal();
        showToast('Adjustment committed to immutable ledger');
        await loadData();
        runSync(true);
      });
    });
  });
}

function openProfileModal() {
  if (!isAdminRoute && state.memberName) return;
  const roster = getMemberRoster();
  const isFirstLock = !isAdminRoute && !state.memberName;
  openModal(
    isFirstLock ? 'Welcome — Enter Your Collector Name' : 'Select Your Collector Profile',
    `
      <p class="kpi-sub" style="margin-bottom:12px;">
        ${isFirstLock
          ? 'Enter your name once to set up this phone. It stays fixed for all collections and receipts.'
          : 'Entries you record offline are tagged with your name so the Admin knows who collected or spent each amount.'}
      </p>
      <div class="chip-row">
        ${roster.slice(0, 8).map((m) => `<button type="button" class="amount-chip prof-pick ${state.memberName === m ? 'active' : ''}" data-val="${escapeHTML(m)}">${escapeHTML(m)}</button>`).join('')}
      </div>
      <form id="profile-form" style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-group">
          <label>Your Name *</label>
          <input type="text" name="member" id="profile-name-input" list="profile-members-list" class="form-control" value="${escapeHTML(state.memberName)}" placeholder="e.g. Nani Anna" required autofocus />
          <datalist id="profile-members-list">
            ${roster.map((m) => `<option value="${escapeHTML(m)}"></option>`).join('')}
          </datalist>
        </div>
        <button type="submit" class="btn btn-primary">${isFirstLock ? 'Save &amp; Lock My Name' : 'Save Profile'}</button>
      </form>
    `,
    { locked: isFirstLock }
  );
  bindPickerPills(document.getElementById('modal-body'), '.prof-pick', '#profile-name-input');
  document.getElementById('profile-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const name = normalizeMemberName(new FormData(ev.target).get('member'));
    if (!name) return;
    state.memberName = name;
    localStorage.setItem('kush_member_name', name);
    updateUserLabels();
    closeModal(true);
    showToast(`Collector set to ${name}`);
    renderCurrentTab();
  });
}

function openPublicVideoModal() {
  const existing = getPublicVideos(state.year, state.festivalId);
  openModal('Main Page Videos', `
    <p class="kpi-sub" style="margin-bottom:12px;">
      Paste one or multiple YouTube or Instagram video links below (one per line, space, or comma separated) to publish them on <code>/</code> for <strong>${escapeHTML(getActiveFestival().name)}</strong>.
    </p>
    <form id="public-video-form" style="display:flex;flex-direction:column;gap:12px;">
      <div class="form-group">
        <label>Video Link(s) (YouTube / Instagram) *</label>
        <textarea name="url" id="yt-url-input" class="form-control" rows="3" placeholder="https://www.youtube.com/watch?v=...&#10;https://youtu.be/...&#10;https://www.instagram.com/reel/..." required autofocus></textarea>
      </div>
      <div class="form-group">
        <label>Video Title / Caption (Optional)</label>
        <input type="text" name="title" class="form-control" placeholder="e.g. KUSH ${escapeHTML(getActiveFestival().name)} Live" />
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="submit" class="btn btn-primary" style="flex:1;">${iconSpan('video')} ${escapeHTML(tr('publish_btn', 'Publish'))}</button>
        ${existing.length > 0 ? `<button type="button" class="btn btn-ghost" id="btn-remove-yt">Clear All (${existing.length})</button>` : ''}
      </div>
    </form>
  `);

  document.getElementById('public-video-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const urlsText = String(fd.get('url') || '').trim();
    const title = String(fd.get('title') || '').trim();
    try {
      const res = addPublicVideos(
        state.year,
        urlsText,
        title,
        state.memberName || (isAdminRoute ? 'Admin' : 'Collector'),
        state.festivalId
      );
      pushPublicVideoToCloud(state.year, res.videos, state.festivalId);
      closeModal();
      showToast(`Published ${res.addedCount || res.videos.length} video(s) on main page (/)`);
    } catch (err) {
      showToast(err.message || 'Please paste valid YouTube or Instagram links');
    }
  });

  document.getElementById('btn-remove-yt')?.addEventListener('click', () => {
    clearPublicVideo(state.year, state.festivalId);
    pushPublicVideoToCloud(state.year, [], state.festivalId);
    closeModal();
    showToast('All videos removed from main page');
  });
}

function openCollectorQuickMenu() {
  openModal(tr('quick_entry', 'Quick Entry'), `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <button class="btn btn-primary full-width" id="cq-chanda">${iconSpan('chanda')} ${escapeHTML(tr('new_chanda_collection', 'New Chanda Collection'))}</button>
      <button class="btn btn-secondary full-width" id="cq-expense">${iconSpan('expense')} ${escapeHTML(tr('add_expense_btn', 'Add Expense'))}</button>
    </div>
  `);
  document.getElementById('cq-chanda').onclick = () => { closeModal(); openChandaDrawer(); };
  document.getElementById('cq-expense').onclick = () => { closeModal(); openExpenseDrawer(); };
}

function openMobileQuickMenu() {
  openModal('Quick Action', `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <button class="btn btn-primary full-width" id="mq-chanda">${iconSpan('chanda')} New Chanda Collection</button>
      <button class="btn btn-secondary full-width" id="mq-expense">${iconSpan('expense')} Add Expense</button>
      <button class="btn btn-secondary full-width" id="mq-transfer">${iconSpan('transfer')} Cash Handover / Transfer</button>
      <button class="btn btn-ghost full-width" id="mq-member">${iconSpan('members')} Member / Sponsor Entry</button>
    </div>
  `);
  document.getElementById('mq-chanda').onclick = () => { closeModal(); openChandaDrawer(); };
  document.getElementById('mq-expense').onclick = () => { closeModal(); openExpenseDrawer(); };
  document.getElementById('mq-transfer').onclick = () => { closeModal(); openTransferDrawer(); };
  document.getElementById('mq-member').onclick = () => { closeModal(); openMemberContributionDrawer(); };
}

function openAdminMoreModal(moreItems) {
  openModal(tr('admin_nav_more_title', 'More Admin Options'), `
    <div class="admin-more-grid">
      ${moreItems.map((it) => `
        <button type="button" class="admin-more-card ${state.adminSubTab === it.id ? 'active' : ''}" data-more-sub="${it.id}">
          ${iconSpan(it.icon)}
          <span>${escapeHTML(it.full)}</span>
        </button>
      `).join('')}
    </div>
    <div class="admin-more-footer">
      <a class="btn btn-secondary btn-sm" href="${APP_ROOT}chanda/" style="flex:1;justify-content:center;text-decoration:none;">
        ${iconSpan('chanda')} Collector
      </a>
      <a class="btn btn-secondary btn-sm" href="${APP_ROOT}home/" style="flex:1;justify-content:center;text-decoration:none;">
        ${iconSpan('calendar')} Public Page
      </a>
      <button type="button" class="btn btn-ghost btn-sm" id="more-admin-logout" style="width:100%;justify-content:center;">
        ${iconSpan('lock')} ${escapeHTML(tr('logout', 'Logout'))}
      </button>
    </div>
  `);

  document.querySelectorAll('#modal-body [data-more-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.adminSubTab = btn.dataset.moreSub;
      closeModal();
      buildNav();
      renderCurrentTab();
    });
  });
  document.getElementById('more-admin-logout')?.addEventListener('click', () => {
    closeModal();
    logoutAdmin();
  });
}

function switchTab(tab) {
  state.tab = tab;
  buildNav();
  renderCurrentTab();
}

populateYearSelector();
  document.getElementById('year-select').addEventListener('change', async (e) => {
  state.year = Number(e.target.value);
  state.chandaCalMonthSet = false;
  state.chandaCalDate = '';
  localStorage.setItem('kush_active_year', String(state.year));
  await loadData();
  runSync(true);
});

document.getElementById('btn-open-profile')?.addEventListener('click', () => {
  if (!state.memberName) openProfileModal();
});
if (!isAdminRoute) {
  document.querySelector('.mobile-brand')?.addEventListener('click', () => {
    if (!state.memberName) openProfileModal();
  });
}
document.getElementById('btn-quick-chanda')?.addEventListener('click', () => openChandaDrawer());
document.getElementById('btn-quick-expense')?.addEventListener('click', openExpenseDrawer);
document.getElementById('btn-quick-transfer')?.addEventListener('click', () => openTransferDrawer());
if (isAdminRoute) {
  document.getElementById('mobile-quick-pill')?.addEventListener('click', openMobileQuickMenu);
}

function renderAppLangSlot(installCtl) {
  const slot = document.getElementById('app-lang-slot');
  if (!slot) return;
  slot.innerHTML = renderLangToggleHTML('app');
  bindLangToggle(slot, () => {
    installCtl?.refresh();
    buildNav();
    updateUserLabels();
    renderCurrentTab();
  });
}

(async function init() {
  const installCtl = createInstallController({
    storageKey: isAdminRoute ? 'kush_install_dismissed_admin' : 'kush_install_dismissed_chanda',
    appRoot: APP_ROOT,
    headerBtnId: 'app-install-header-btn',
    slotEl: document.getElementById('app-install-slot'),
    titleKey: isAdminRoute ? 'install_title_admin' : 'install_title_chanda',
    subtitleKey: isAdminRoute ? 'install_sub_admin' : 'install_sub_chanda',
    title: isAdminRoute ? 'Install KUSH Admin App' : 'Install KUSH Chanda App',
    subtitle: isAdminRoute
      ? 'Add Admin Command Center shortcut to your home screen'
      : 'Add Chanda Collector shortcut for fast offline receipts & uploads'
  });
  renderAppLangSlot(installCtl);
  const gotSyncLink = consumeSyncLinkParam();
  applyFestivalTheme(getActiveFestival());
  buildNav();
  updateUserLabels();
  await loadData();
  if (gotSyncLink) {
    showToast('Cloud sync linked automatically!');
  }
  if (!isAdminRoute && !state.memberName) {
    openProfileModal();
  }
  runSync(true);
  if (isSupabaseConfigured()) {
    pullFestivalConfigFromCloud().then(async (cloudFest) => {
      if (cloudFest) {
        saveFestivals(cloudFest.festivals);
        if (cloudFest.activeFestivalId) {
          const active = setActiveFestival(cloudFest.activeFestivalId);
          state.festivalId = active.id;
          if (active.year) state.year = Number(active.year);
          populateYearSelector();
          await loadData();
          buildNav();
        }
      }
    });
    pullEventsFromCloud(state.year, state.festivalId).then((remote) => {
      if (remote) {
        saveEvents(state.year, remote, state.festivalId);
        if ((isAdminRoute && state.adminSubTab === 'calendar') || (!isAdminRoute && state.tab === 'calendar')) {
          renderCurrentTab();
        }
      }
    });
    pullPublicVideosFromCloud(state.year, state.festivalId).then((remoteVideos) => {
      if (remoteVideos !== undefined) {
        savePublicVideos(state.year, remoteVideos, state.festivalId);
        if (!isAdminRoute && state.tab === 'videos') {
          renderCurrentTab();
        }
      }
    });
    pullHeroSlidesFromCloud(state.year, state.festivalId).then((remoteSlides) => {
      if (remoteSlides !== undefined) {
        saveHeroSlides(state.year, remoteSlides, state.festivalId);
        if ((isAdminRoute && state.adminSubTab === 'slides') || (!isAdminRoute && state.tab === 'slides')) {
          renderCurrentTab();
        }
      }
    });
  }
})();

window.addEventListener('storage', (e) => {
  if (e.key === 'kush_festivals_v1' || e.key === 'kush_active_festival_v1') {
    state.chandaCalMonthSet = false;
    loadData();
    buildNav();
  }
});
