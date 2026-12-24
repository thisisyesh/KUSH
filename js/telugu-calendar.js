// KUSH — Hardcoded 2026 & 2027 Telugu Panchangam Calendar (Festivals, Masams, Pournami, Amavasya, Ekadashi)

const TELUGU_MONTH_META = {
  2026: [
    { masam: 'Pushya - Magha Masam', samvatsaram: 'Sri Vishwavasu Nama Samvatsaram' },
    { masam: 'Magha - Phalguna Masam', samvatsaram: 'Sri Vishwavasu Nama Samvatsaram' },
    { masam: 'Phalguna - Chaitra (Ugadi Mar 19)', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Chaitra - Vaishakha Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Vaishakha - Adhik Jyeshtha', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Adhik Jyeshtha - Nija Jyeshtha', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Jyeshtha - Ashadha Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Ashadha - Sravana Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Sravana - Bhadrapada Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Bhadrapada - Ashwayuja Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Ashwayuja - Karthika Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Karthika - Margashira Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' }
  ],
  2027: [
    { masam: 'Margashira - Pushya Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Pushya - Magha Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Magha - Phalguna Masam', samvatsaram: 'Sri Parabhava Nama Samvatsaram' },
    { masam: 'Phalguna - Chaitra (Ugadi Apr 7)', samvatsaram: 'Sri Plavanga Nama Samvatsaram' },
    { masam: 'Chaitra - Vaishakha Masam', samvatsaram: 'Sri Plavanga Nama Samvatsaram' },
    { masam: 'Vaishakha - Jyeshtha Masam', samvatsaram: 'Sri Plavanga Nama Samvatsaram' },
    { masam: 'Jyeshtha - Ashadha Masam', samvatsaram: 'Sri Plavanga Nama Samvatsaram' },
    { masam: 'Ashadha - Sravana Masam', samvatsaram: 'Sri Plavanga Nama Samvatsaram' },
    { masam: 'Sravana - Bhadrapada Masam', samvatsaram: 'Sri Plavanga Nama Samvatsaram' },
    { masam: 'Bhadrapada - Ashwayuja Masam', samvatsaram: 'Sri Plavanga Nama Samvatsaram' },
    { masam: 'Ashwayuja - Karthika Masam', samvatsaram: 'Sri Plavanga Nama Samvatsaram' },
    { masam: 'Karthika - Margashira Masam', samvatsaram: 'Sri Plavanga Nama Samvatsaram' }
  ]
};

export const TELUGU_FESTIVALS = {
  // 2026 Telugu Festivals
  '2026-01-14': 'Bhogi',
  '2026-01-15': 'Makara Sankranti (Pedda Panduga)',
  '2026-01-16': 'Kanuma',
  '2026-02-15': 'Maha Shivaratri',
  '2026-03-03': 'Holika Dahan / Kamadahana',
  '2026-03-19': 'Ugadi (Sri Parabhava Nama Samvatsaram)',
  '2026-03-27': 'Sri Rama Navami',
  '2026-07-29': 'Guru Purnima',
  '2026-08-21': 'Varalakshmi Vratham',
  '2026-08-28': 'Sravana Purnima / Rakhi',
  '2026-09-04': 'Sri Krishna Janmashtami',
  '2026-09-14': 'Vinayaka Chavithi',
  '2026-10-20': 'Dasara / Vijayadasami',
  '2026-11-08': 'Deepavali',
  '2026-11-10': 'Karthika Masam Begins',
  '2026-11-13': 'Nagula Chavithi',
  '2026-11-24': 'Karthika Pournami',

  // 2027 Telugu Festivals
  '2027-01-14': 'Bhogi',
  '2027-01-15': 'Makara Sankranti (Pedda Panduga)',
  '2027-01-16': 'Kanuma',
  '2027-03-06': 'Maha Shivaratri',
  '2027-03-21': 'Holika Dahan / Kamadahana',
  '2027-04-07': 'Ugadi (Sri Plavanga Nama Samvatsaram)',
  '2027-04-15': 'Sri Rama Navami',
  '2027-04-20': 'Hanuman Jayanti',
  '2027-07-16': 'Guru Purnima',
  '2027-08-13': 'Varalakshmi Vratham',
  '2027-08-15': 'Sravana Purnima / Rakhi',
  '2027-08-24': 'Sri Krishna Janmashtami',
  '2027-09-04': 'Vinayaka Chavithi',
  '2027-10-09': 'Dasara / Vijayadasami',
  '2027-10-29': 'Deepavali',
  '2027-11-01': 'Karthika Masam Begins',
  '2027-11-02': 'Nagula Chavithi',
  '2027-11-10': 'Karthika Pournami'
};

export const TELUGU_POURNAMI = {
  // 2026 (13 Pournamis)
  '2026-01-03': 'Pausha Pournami',
  '2026-02-01': 'Magha Pournami',
  '2026-03-03': 'Phalguna Pournami',
  '2026-04-02': 'Chaitra Pournami',
  '2026-05-01': 'Vaishakha Pournami',
  '2026-05-31': 'Adhik Jyeshtha Pournami',
  '2026-06-29': 'Jyeshtha Pournami',
  '2026-07-29': 'Ashadha Pournami',
  '2026-08-28': 'Sravana Pournami',
  '2026-09-26': 'Bhadrapada Pournami',
  '2026-10-26': 'Ashwayuja Pournami',
  '2026-11-24': 'Karthika Pournami',
  '2026-12-23': 'Margashira Pournami',

  // 2027 (12 Pournamis)
  '2027-01-23': 'Pausha Pournami',
  '2027-02-21': 'Magha Pournami',
  '2027-03-21': 'Phalguna Pournami',
  '2027-04-20': 'Chaitra Pournami',
  '2027-05-19': 'Vaishakha Pournami',
  '2027-06-17': 'Jyeshtha Pournami',
  '2027-07-16': 'Ashadha Pournami',
  '2027-08-15': 'Sravana Pournami',
  '2027-09-13': 'Bhadrapada Pournami',
  '2027-10-12': 'Ashwayuja Pournami',
  '2027-11-10': 'Karthika Pournami',
  '2027-12-10': 'Margashira Pournami'
};

export const TELUGU_AMAVASYA = {
  // 2026
  '2026-01-18': 'Magha Amavasya (Chollangi)',
  '2026-02-17': 'Phalguna Amavasya',
  '2026-03-18': 'Chaitra Amavasya',
  '2026-04-17': 'Vaishakha Amavasya',
  '2026-05-16': 'Jyeshtha Amavasya',
  '2026-06-15': 'Adhik Jyeshtha Amavasya',
  '2026-07-14': 'Ashadha Amavasya',
  '2026-08-12': 'Sravana Amavasya',
  '2026-09-11': 'Mahalaya Amavasya',
  '2026-10-10': 'Ashwayuja Amavasya',
  '2026-11-08': 'Deepavali Amavasya',
  '2026-12-08': 'Margashira Amavasya',

  // 2027
  '2027-02-06': 'Magha Amavasya',
  '2027-03-07': 'Phalguna Amavasya',
  '2027-04-06': 'Chaitra Amavasya',
  '2027-05-05': 'Vaishakha Amavasya',
  '2027-06-03': 'Jyeshtha Amavasya',
  '2027-07-02': 'Ashadha Amavasya',
  '2027-07-31': 'Sravana Amavasya',
  '2027-08-29': 'Bhadrapada Amavasya',
  '2027-09-29': 'Mahalaya Amavasya',
  '2027-10-29': 'Deepavali Amavasya',
  '2027-11-27': 'Margashira Amavasya',
  '2027-12-26': 'Pushya Amavasya'
};

export const TELUGU_EKADASHI = {
  // 2026
  '2026-01-14': 'Shattila Ekadashi',
  '2026-01-29': 'Jaya Ekadashi',
  '2026-02-13': 'Vijaya Ekadashi',
  '2026-02-27': 'Amalaki Ekadashi',
  '2026-03-15': 'Papamochani Ekadashi',
  '2026-03-29': 'Kamada Ekadashi',
  '2026-04-13': 'Varuthini Ekadashi',
  '2026-04-27': 'Mohini Ekadashi',
  '2026-05-13': 'Apara Ekadashi',
  '2026-05-27': 'Padmini Ekadashi',
  '2026-05-31': 'Nirjala Ekadashi',
  '2026-06-12': 'Yogini Ekadashi',
  '2026-06-26': 'Parama Ekadashi',
  '2026-06-28': 'Devashayani Ekadashi',
  '2026-07-13': 'Kamika Ekadashi',
  '2026-07-28': 'Sravana Putrada Ekadashi',
  '2026-08-12': 'Aja Ekadashi',
  '2026-08-27': 'Parivartini Ekadashi',
  '2026-09-11': 'Indira Ekadashi',
  '2026-09-26': 'Pasankusa Ekadashi',
  '2026-10-11': 'Rama Ekadashi',
  '2026-11-02': 'Utthana Ekadashi',
  '2026-11-17': 'Utpanna Ekadashi',
  '2026-12-02': 'Mokshada Ekadashi',
  '2026-12-31': 'Saphala Ekadashi',

  // 2027
  '2027-01-03': 'Saphala Ekadashi',
  '2027-01-18': 'Pausha Putrada Ekadashi',
  '2027-02-02': 'Shattila Ekadashi',
  '2027-02-17': 'Bhishma / Jaya Ekadashi',
  '2027-03-04': 'Vijaya Ekadashi',
  '2027-03-19': 'Amalaki Ekadashi',
  '2027-04-03': 'Papamochani Ekadashi',
  '2027-05-02': 'Kamada Ekadashi',
  '2027-05-03': 'Varuthini Ekadashi',
  '2027-06-01': 'Mohini Ekadashi',
  '2027-06-30': 'Apara Ekadashi',
  '2027-07-15': 'Nirjala Ekadashi',
  '2027-07-30': 'Yogini Ekadashi',
  '2027-08-14': 'Devashayani Ekadashi',
  '2027-08-29': 'Kamika Ekadashi',
  '2027-09-13': 'Sravana Putrada Ekadashi',
  '2027-09-28': 'Aja Ekadashi',
  '2027-10-13': 'Parivartini Ekadashi',
  '2027-10-28': 'Indira Ekadashi',
  '2027-11-12': 'Pasankusa Ekadashi',
  '2027-11-27': 'Rama Ekadashi',
  '2027-12-12': 'Utthana Ekadashi',
  '2027-12-27': 'Mokshada Ekadashi'
};

export function getTeluguMonthMeta(year, monthIndex) {
  const y = Number(year);
  const m = Number(monthIndex);
  const rows = TELUGU_MONTH_META[y];
  if (!rows || !rows[m]) {
    return { supported: false, samvatsaram: '', masam: '' };
  }
  return { supported: true, ...rows[m] };
}

export function getTeluguDayInfo(isoDate) {
  const festival = TELUGU_FESTIVALS[isoDate] || '';
  const pournami = TELUGU_POURNAMI[isoDate] || '';
  const amavasya = TELUGU_AMAVASYA[isoDate] || '';
  const ekadashi = TELUGU_EKADASHI[isoDate] || '';
  const labels = [festival, pournami, amavasya, ekadashi].filter(Boolean);
  return {
    festival,
    pournami,
    amavasya,
    ekadashi,
    labels,
    hasAny: labels.length > 0
  };
}

export const TELUGU_WEEKDAYS = [
  {
    vaaram: 'Bhanuvaram',
    rahukalam: '04:30 PM – 06:00 PM',
    yamagandam: '12:00 PM – 01:30 PM',
    gulikakalam: '03:00 PM – 04:30 PM',
    abhijit: '11:48 AM – 12:36 PM',
    durmuhurtam: '04:24 PM – 05:12 PM',
    brahmaMuhurtham: '04:24 AM – 05:12 AM'
  },
  {
    vaaram: 'Somavaram',
    rahukalam: '07:30 AM – 09:00 AM',
    yamagandam: '10:30 AM – 12:00 PM',
    gulikakalam: '01:30 PM – 03:00 PM',
    abhijit: '11:48 AM – 12:36 PM',
    durmuhurtam: '12:24 PM – 01:12 PM, 02:48 PM – 03:36 PM',
    brahmaMuhurtham: '04:24 AM – 05:12 AM'
  },
  {
    vaaram: 'Mangalavaram',
    rahukalam: '03:00 PM – 04:30 PM',
    yamagandam: '09:00 AM – 10:30 AM',
    gulikakalam: '12:00 PM – 01:30 PM',
    abhijit: '11:48 AM – 12:36 PM',
    durmuhurtam: '08:24 AM – 09:12 AM, 10:48 PM – 11:36 PM',
    brahmaMuhurtham: '04:24 AM – 05:12 AM'
  },
  {
    vaaram: 'Budhavaram',
    rahukalam: '12:00 PM – 01:30 PM',
    yamagandam: '07:30 AM – 09:00 AM',
    gulikakalam: '10:30 AM – 12:00 PM',
    abhijit: 'Not Observed',
    durmuhurtam: '11:36 AM – 12:24 PM',
    brahmaMuhurtham: '04:24 AM – 05:12 AM'
  },
  {
    vaaram: 'Guruvaram',
    rahukalam: '01:30 PM – 03:00 PM',
    yamagandam: '06:00 AM – 07:30 AM',
    gulikakalam: '09:00 AM – 10:30 AM',
    abhijit: '11:48 AM – 12:36 PM',
    durmuhurtam: '10:00 AM – 10:48 AM, 02:48 PM – 03:36 PM',
    brahmaMuhurtham: '04:24 AM – 05:12 AM'
  },
  {
    vaaram: 'Shukravaram',
    rahukalam: '10:30 AM – 12:00 PM',
    yamagandam: '03:00 PM – 04:30 PM',
    gulikakalam: '07:30 AM – 09:00 AM',
    abhijit: '11:48 AM – 12:36 PM',
    durmuhurtam: '08:24 AM – 09:12 AM, 12:24 PM – 01:12 PM',
    brahmaMuhurtham: '04:24 AM – 05:12 AM'
  },
  {
    vaaram: 'Shanivaram',
    rahukalam: '09:00 AM – 10:30 AM',
    yamagandam: '01:30 PM – 03:00 PM',
    gulikakalam: '06:00 AM – 07:30 AM',
    abhijit: '11:48 AM – 12:36 PM',
    durmuhurtam: '06:00 AM – 07:36 AM',
    brahmaMuhurtham: '04:24 AM – 05:12 AM'
  }
];

export function getTeluguDailyTimings(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate || '')) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay();
  const base = TELUGU_WEEKDAYS[dow] || TELUGU_WEEKDAYS[0];
  const monthMeta = getTeluguMonthMeta(y, m - 1);
  const info = getTeluguDayInfo(isoDate);
  return {
    isoDate,
    dow,
    weekdayLabel: dt.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }),
    ...base,
    masam: monthMeta.masam,
    samvatsaram: monthMeta.samvatsaram,
    info
  };
}

export function getTeluguMonthEntries(year, monthIndex) {
  const prefix = `${Number(year)}-${String(Number(monthIndex) + 1).padStart(2, '0')}-`;
  const byDate = new Map();

  const pushEntry = (iso, kind, label) => {
    if (!iso.startsWith(prefix)) return;
    if (!byDate.has(iso)) byDate.set(iso, []);
    byDate.get(iso).push({ kind, label });
  };

  Object.entries(TELUGU_FESTIVALS).forEach(([d, l]) => pushEntry(d, 'festival', l));
  Object.entries(TELUGU_POURNAMI).forEach(([d, l]) => pushEntry(d, 'pournami', l));
  Object.entries(TELUGU_AMAVASYA).forEach(([d, l]) => pushEntry(d, 'amavasya', l));
  Object.entries(TELUGU_EKADASHI).forEach(([d, l]) => pushEntry(d, 'ekadashi', l));

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items]) => {
      const dayNum = Number(date.split('-')[2]);
      const primary = items[0];
      return {
        date,
        dayNum,
        kind: primary.kind,
        labels: items.map((x) => x.label)
      };
    });
}
