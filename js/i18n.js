// KUSH — Bilingual Dictionary (English default + Telugu) across /, /chanda, and /admin
const LANG_STORAGE_KEY = 'kush_lang';

export function getLang() {
  const saved = localStorage.getItem(LANG_STORAGE_KEY);
  return saved === 'te' ? 'te' : 'en';
}

export function setLang(lang) {
  const next = lang === 'te' ? 'te' : 'en';
  localStorage.setItem(LANG_STORAGE_KEY, next);
  document.documentElement.lang = next;
  return next;
}

const TE_DICT = {
  // Common & Header
  install: 'ఇన్‌స్టాల్',
  install_app: 'యాప్ ఇన్‌స్టాల్ చేయండి',
  install_title_public: 'హోమ్ స్క్రీన్‌లో KUSH యాడ్ చేయండి',
  install_sub_public: 'పండుగ ఫోటోలు, వీడియోలు & కార్యక్రమాల కోసం 1-ట్యాప్ షార్ట్‌కట్ పొందండి',
  install_title_chanda: 'KUSH చందా యాప్ ఇన్‌స్టాల్ చేయండి',
  install_sub_chanda: 'చందా రశీదులు & అప్‌లోడ్‌ల కోసం హోమ్ స్క్రీన్ షార్ట్‌కట్ పొందండి',
  install_title_admin: 'KUSH అడ్మిన్ యాప్ ఇన్‌స్టాల్ చేయండి',
  install_sub_admin: 'అడ్మిన్ కమాండ్ సెంటర్ షార్ట్‌కట్‌ను హోమ్ స్క్రీన్‌లో యాడ్ చేయండి',
  install_hint_ios: 'Safari లో: క్రింద ఉన్న Share బటన్ నొక్కి "Add to Home Screen" ఎంచుకోండి.',
  install_hint_browser: 'బ్రౌజర్ మెనూ (⋮) లో "Add to Home screen" → "Create shortcut" ఎంచుకోండి. "App already exists" అని వస్తే ఫోన్ Settings → Apps లో పాత KUSH యాప్‌ను ఒకసారి అన్‌ఇన్‌స్టాల్ చేయండి.',

  // Public Main Page
  events_calendar: 'కార్యక్రమాల క్యాలెండర్',
  top_10_contributors: 'టాప్ 10 దాతలు',
  live_badge: 'లైవ్',
  no_contributors_yet: 'చందా నమోదైన వెంటనే టాప్ దాతలు ఇక్కడ లైవ్‌లో కనిపిస్తారు',
  festival_photos: 'పండుగ ఫోటో స్లైడ్‌షో',
  festival_videos: 'వీడియోలు',
  tap_watch_yt: 'యూట్యూబ్ / ఇన్‌స్టాగ్రామ్‌లో చూడటానికి నొక్కండి',
  watch_yt_chip: 'చూడండి ↗',
  swipe_more_videos: 'మరిన్ని వీడియోల కోసం పక్కకు స్వైప్ చేయండి →',
  video_word: 'వీడియో',
  videos_word: 'వీడియోలు',
  telugu_festival_cal: 'తెలుగు క్యాలెండర్',
  festival_schedule: 'పండుగ కార్యక్రమాలు',
  all_times_ist: 'అన్ని సమయాలు IST • కుమ్మరతోపు పండల్',
  all: 'అన్నీ',
  no_events_selection: 'ఈ తేదీకి కార్యక్రమాలు ఇంకా జతచేయబడలేదు.',
  no_pandal_event_day: 'ఈ రోజుకు KUSH పండల్ కార్యక్రమం ఇంకా జతచేయలేదు.',
  show_all_events: 'అన్ని కార్యక్రమాలు చూపు',
  today: 'నేడు',

  // Telugu Calendar & Panchangam
  todays_panchangam: 'నేటి పంచాంగం',
  selected_day_panchangam: 'ఎంచుకున్న రోజు పంచాంగం',
  rahukalam: 'రాహుకాలం',
  yamagandam: 'యమగండం',
  gulika_kalam: 'గుళిక కాలం',
  durmuhurtam: 'దుర్ముహూర్తం',
  abhijit_muhurtam: 'అభిజిత్ ముహూర్తం',
  brahma_muhurtam: 'బ్రహ్మ ముహూర్తం',
  not_observed: 'పాటించబడదు',
  standard_sunrise_note: 'సాధారణ ఉదయం 6:00 AM సూర్యోదయ సమయం (IST)',
  legend_festival: 'పండుగ',
  legend_kush_event: 'KUSH కార్యక్రమం',
  legend_pournami: 'పౌర్ణమి',
  legend_amavasya: 'అమావాస్య',
  legend_ekadashi: 'ఏకాదశి',
  telugu_panchangam: 'తెలుగు పంచాంగం',

  // /chanda Nav & Page
  chanda_today_nav: 'నేడు',
  chanda_today_full: 'నేటి వసూలు',
  chanda_events_nav: 'కార్యక్రమాలు',
  chanda_events_full: 'కార్యక్రమాల నిర్వహణ',
  chanda_videos_nav: 'వీడియోలు',
  chanda_videos_full: 'వీడియో లింకులు',
  chanda_slides_nav: 'స్లైడ్‌లు',
  chanda_slides_full: 'హోమ్ స్లైడ్‌షో',
  quick_btn: 'క్విక్',
  todays_chanda_title: 'నేటి వసూళ్లు',
  active_collector: 'వసూలుదారు',
  collector_role: 'వసూలుదారు',
  youtube_video_btn: 'వీడియో లింకులు',
  show_upi_qr: 'యూపీఐ QR చూపు',
  add_expense_btn: 'ఖర్చు జతచేయి',
  new_chanda_btn: 'కొత్త చందా',
  todays_net_collection: 'నేటి నికర వసూలు',
  donors_today: 'నేటి దాతలు',
  cash_collected_today: 'నేటి నగదు వసూలు',
  upi_collected_today: 'నేటి యూపీఐ వసూలు',
  today_by_collector: 'నేడు వసూలుదారుల వారీగా',
  quick_collect: 'త్వరిత వసూలు',
  quick_collect_sub: 'నేటి దాతను నమోదు చేయడానికి మొత్తాన్ని నొక్కండి',
  no_collections_today: 'ఈ రోజు ఇంకా వసూళ్లు నమోదు కాలేదు.',
  search_today_placeholder: 'నేటి దాత పేరు, మొబైల్, వసూలుదారు వెతకండి…',
  vip: 'వీఐపీ',
  cash: 'నగదు',
  upi: 'యూపీఐ',
  quick_entry: 'త్వరిత నమోదు',
  quick_entry_pill: '+ త్వరిత నమోదు',
  new_chanda_collection: 'కొత్త చందా వసూలు',

  // /chanda & /admin Forms / Modals
  donor_name_req: 'దాత పేరు *',
  amount_req: 'మొత్తం (₹) *',
  payment_mode_req: 'చెల్లింపు విధానం *',
  mobile_opt: 'మొబైల్ నంబర్ (ఐచ్ఛికం)',
  date_label: 'తేదీ',
  collected_by: 'వసూలు చేసినవారు',
  paid_by: 'చెల్లించినవారు',
  notes_opt: 'గమనికలు (ఐచ్ఛికం)',
  save_generate_receipt: 'సేవ్ & ఆశీర్వాద రశీదు పొందండి',
  new_expense: 'కొత్త ఖర్చు',
  item_desc_req: 'వస్తువు / వివరాలు *',
  category_req: 'విభాగం *',
  save_expense: 'ఖర్చు సేవ్ చేయండి',
  welcome_collector_title: 'స్వాగతం — మీ పేరు నమోదు చేయండి',
  welcome_collector_sub: 'ఈ ఫోన్ సెట్ చేయడానికి మీ పేరును ఒకసారి నమోదు చేయండి. అన్ని రశీదులకు ఇదే పేరు స్థిరంగా ఉంటుంది.',
  your_name_req: 'మీ పేరు *',
  save_lock_name: 'పేరు సేవ్ & లాక్ చేయండి',

  // /admin Nav & Header
  admin_nav_home: 'హోమ్',
  admin_nav_home_full: 'డ్యాష్‌బోర్డ్',
  admin_nav_festivals: 'పండుగలు',
  admin_nav_festivals_full: 'పండుగలు & థీమ్',
  admin_nav_treasury: 'నిధి',
  admin_nav_treasury_full: 'నిధి నియంత్రణ',
  admin_nav_expenses: 'ఖర్చులు',
  admin_nav_expenses_full: 'ఖర్చులు',
  admin_nav_settle: 'సెటిల్',
  admin_nav_settle_full: 'సెటిల్‌మెంట్లు & జాబితా',
  admin_nav_excel: 'ఎక్సెల్',
  admin_nav_excel_full: 'ఎక్సెల్ & బ్యాకప్',
  admin_nav_events: 'కార్యక్రమాలు',
  admin_nav_events_full: 'కార్యక్రమాల క్యాలెండర్',
  admin_nav_slides: 'స్లైడ్‌లు',
  admin_nav_slides_full: 'హోమ్ స్లైడ్‌షో',
  admin_nav_audit: 'ఆడిట్',
  admin_nav_audit_full: 'ఆడిట్ ట్రయల్',
  admin_nav_more: 'మరిన్ని',
  admin_nav_more_title: 'మరిన్ని అడ్మిన్ ఎంపికలు',
  admin_title: 'అడ్మిన్ కమాండ్ సెంటర్',
  admin_sub: 'నిధి, వసూలుదారుల సెటిల్‌మెంట్లు, ఎక్సెల్ నివేదికలు & ఆడిట్',
  change_password: 'పాస్‌వర్డ్ మార్చు',
  print_report: 'రిపోర్ట్ ప్రింట్',
  master_excel: 'మాస్టర్ ఎక్సెల్',
  logout: 'లాగౌట్',
  admin_login_title: 'అడ్మిన్ లాగిన్',
  admin_login_sub: 'ట్రెజరీ నియంత్రణ, రివర్సల్స్ & ఎక్సెల్ కోసం అడ్మిన్ పాస్‌వర్డ్ నమోదు చేయండి.',
  admin_password_label: 'అడ్మిన్ పాస్‌వర్డ్ *',
  unlock_admin: 'అడ్మిన్ అన్‌లాక్ చేయండి',

  // Events / Videos / Slides Managers
  manage_events_sub: 'ప్రధాన పేజీ (/) లో కనిపించే పండుగ కార్యక్రమాలు & వీడియోలను మార్చండి.',
  load_sample_events: 'నమూనా కార్యక్రమాలు లోడ్ చేయండి',
  add_event: 'కార్యక్రమం జతచేయి',
  edit_btn: 'మార్చు',
  remove_btn: 'తొలగించు',
  save_btn: 'సేవ్',
  clear_all: 'అన్నీ తొలగించు',
  paste_yt_links: 'వీడియో లింకులు పేస్ట్ చేయండి (YouTube / Instagram)',
  publish_btn: 'ప్రచురించండి',
  publish_videos_btn: 'ప్రచురించండి',
  published_videos: 'ప్రచురించిన వీడియోలు',
  upload_slide_photos: 'స్లైడ్‌షో ఫోటోలు అప్‌లోడ్ చేయండి',
  choose_photos_btn: 'ఫోన్ నుండి ఫోటోలు ఎంచుకోండి',
  published_slides: 'ప్రచురించిన స్లైడ్‌షో ఫోటోలు',
  live_festival_label: 'లైవ్ పండుగ',
  net_treasury_balance: 'నికర ట్రెజరీ నిల్వ',
  total_collections: 'మొత్తం వసూళ్లు',
  total_expenses: 'మొత్తం ఖర్చులు',
  active_donors_sponsors: 'దాతలు & స్పాన్సర్లు',
  collector_leaderboard: 'వసూలుదారుల లీడర్‌బోర్డ్',
  payment_mode_split: 'చెల్లింపు విధానాల వివరాలు',
  recent_activity: 'తాజా కార్యకలాపాలు'
};

export function tr(key, englishFallback) {
  if (getLang() !== 'te') return englishFallback;
  return TE_DICT[key] ?? englishFallback;
}

const TE_MONTHS = [
  'జనవరి', 'ఫిబ్రవరి', 'మార్చి', 'ఏప్రిల్', 'మే', 'జూన్',
  'జూలై', 'ఆగస్టు', 'సెప్టెంబర్', 'అక్టోబర్', 'నవంబర్', 'డిసెంబర్'
];
const TE_WEEKDAYS_SHORT = ['ఆది', 'సోమ', 'మంగళ', 'బుధ', 'గురు', 'శుక్ర', 'శని'];

export function formatMonthTitleBilingual(dateObj) {
  if (getLang() === 'te') {
    return `${TE_MONTHS[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
  }
  return dateObj.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function getWeekdayLabelsBilingual() {
  if (getLang() === 'te') return TE_WEEKDAYS_SHORT;
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
}

const TE_VAARAM = {
  Bhanuvaram: 'ఆదివారం (భానువారం)',
  Somavaram: 'సోమవారం',
  Mangalavaram: 'మంగళవారం',
  Budhavaram: 'బుధవారం',
  Guruvaram: 'గురువారం',
  Shukravaram: 'శుక్రవారం',
  Shanivaram: 'శనివారం'
};

export function translateVaaram(vaaram) {
  if (getLang() !== 'te') return vaaram;
  return TE_VAARAM[vaaram] || vaaram;
}

const TE_SAMVATSARAM = {
  'Sri Vishwavasu Nama Samvatsaram': 'శ్రీ విశ్వావసు నామ సంవత్సరం',
  'Sri Parabhava Nama Samvatsaram': 'శ్రీ పరాభవ నామ సంవత్సరం',
  'Sri Plavanga Nama Samvatsaram': 'శ్రీ ప్లవంగ నామ సంవత్సరం'
};

export function translateSamvatsaram(s) {
  if (getLang() !== 'te') return s;
  return TE_SAMVATSARAM[s] || s;
}

const TE_FESTIVALS = {
  'Vinayaka Chavithi': 'వినాయక చవితి',
  'Gangamma Jathara': 'గంగమ్మ జాతర',
  'Devi Navaratri': 'దేవి నవరాత్రులు',
  'Sri Rama Navami': 'శ్రీ రామ నవమి',
  'Gramotsavam / Sankranti': 'గ్రామోత్సవం / సంక్రాంతి'
};

export function translateFestivalName(name) {
  if (getLang() !== 'te' || !name) return name;
  const trimmed = String(name).trim();
  return TE_FESTIVALS[trimmed] || translateTeluguText(trimmed);
}

const TE_TERMS = [
  ['Sri Parabhava Nama Samvatsaram', 'శ్రీ పరాభవ నామ సంవత్సరం'],
  ['Sri Plavanga Nama Samvatsaram', 'శ్రీ ప్లవంగ నామ సంవత్సరం'],
  ['Makara Sankranti (Pedda Panduga)', 'మకర సంక్రాంతి (పెద్ద పండుగ)'],
  ['Karthika Masam Begins', 'కార్తీక మాసం ప్రారంభం'],
  ['Sri Krishna Janmashtami', 'శ్రీ కృష్ణాష్టమి'],
  ['Dasara / Vijayadasami', 'దసరా / విజయదశమి'],
  ['Holika Dahan / Kamadahana', 'హోళికా దహనం / కామదహనం'],
  ['Bhishma / Jaya Ekadashi', 'భీష్మ / జయ ఏకాదశి'],
  ['Sravana Putrada Ekadashi', 'శ్రావణ పుత్రద ఏకాదశి'],
  ['Pausha Putrada Ekadashi', 'పుష్య పుత్రద ఏకాదశి'],
  ['Adhik Jyeshtha Purnima', 'అధిక జ్యేష్ఠ పౌర్ణమి'],
  ['Adhik Jyeshtha Pournami', 'అధిక జ్యేష్ఠ పౌర్ణమి'],
  ['Adhik Jyeshtha Amavasya', 'అధిక జ్యేష్ఠ అమావాస్య'],
  ['Sravana Purnima / Rakhi', 'శ్రావణ పౌర్ణమి / రాఖీ'],
  ['Vinayaka Chavithi', 'వినాయక చవితి'],
  ['Varalakshmi Vratham', 'వరలక్ష్మీ వ్రతం'],
  ['Sri Rama Navami', 'శ్రీ రామ నవమి'],
  ['Maha Shivaratri', 'మహా శివరాత్రి'],
  ['Hanuman Jayanti', 'హనుమాన్ జయంతి'],
  ['Nagula Chavithi', 'నాగుల చవితి'],
  ['Karthika Pournami', 'కార్తీక పౌర్ణమి'],
  ['Guru Purnima', 'గురు పౌర్ణమి'],
  ['Deepavali Amavasya', 'దీపావళి అమావాస్య'],
  ['Mahalaya Amavasya', 'మహాలయ అమావాస్య'],
  ['Deepavali', 'దీపావళి'],
  ['Ugadi', 'ఉగాది'],
  ['Bhogi', 'భోగి'],
  ['Kanuma', 'కనుమ'],
  ['Pournami', 'పౌర్ణమి'],
  ['Amavasya', 'అమావాస్య'],
  ['Ekadashi', 'ఏకాదశి'],
  ['Margashira', 'మార్గశిర'],
  ['Ashwayuja', 'ఆశ్వయుజ'],
  ['Bhadrapada', 'భాద్రపద'],
  ['Vaishakha', 'వైశాఖ'],
  ['Phalguna', 'ఫాల్గుణ'],
  ['Karthika', 'కార్తీక'],
  ['Sravana', 'శ్రావణ'],
  ['Ashadha', 'ఆషాఢ'],
  ['Jyeshtha', 'జ్యేష్ఠ'],
  ['Chaitra', 'చైత్ర'],
  ['Pushya', 'పుష్య'],
  ['Pausha', 'పుష్య'],
  ['Magha', 'మాఘ'],
  ['Adhik', 'అధిక'],
  ['Nija', 'నిజ'],
  ['Masam', 'మాసం']
];

export function translateTeluguText(str) {
  if (getLang() !== 'te' || !str) return str;
  let out = String(str);
  for (const [en, te] of TE_TERMS) {
    if (out.includes(en)) out = out.replaceAll(en, te);
  }
  return out;
}

const TE_CATS = {
  Pooja: 'పూజ',
  Annadanam: 'అన్నదానం',
  Cultural: 'సాంస్కృతిక',
  'Laddu Auction': 'లడ్డూ వేలం',
  Nimajjanam: 'నిమజ్జనం',
  Community: 'కమ్యూనిటీ'
};

export function translateCategory(cat) {
  if (getLang() !== 'te') return cat;
  return TE_CATS[cat] || cat;
}

export function renderLangToggleHTML(idPrefix = 'kush') {
  const lang = getLang();
  return `
    <div class="lang-switch" role="group" aria-label="Language">
      <button type="button" class="lang-btn ${lang === 'en' ? 'active' : ''}" data-set-lang="en" id="${idPrefix}-lang-en">EN</button>
      <button type="button" class="lang-btn ${lang === 'te' ? 'active' : ''}" data-set-lang="te" id="${idPrefix}-lang-te">తెలుగు</button>
    </div>
  `;
}

export function bindLangToggle(container, onChanged) {
  if (!container) return;
  container.querySelectorAll('[data-set-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.setLang;
      if (next === getLang()) return;
      setLang(next);
      container.querySelectorAll('[data-set-lang]').forEach((b) => {
        b.classList.toggle('active', b.dataset.setLang === next);
      });
      if (typeof onChanged === 'function') onChanged(next);
    });
  });
}
