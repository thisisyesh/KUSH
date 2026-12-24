// KUSH — Excel Export & Multi-Member Consolidator (SheetJS)
import {
  ENTRY_TYPES,
  EXPENSE_CATEGORIES,
  formatDateTime,
  isCashMode,
  isNonMonetaryMode,
  isTransferCategory,
  isWriteOffMode,
  normalizeMemberName,
  normalizePaymentMode
} from './constants.js';

function sheetToAoAColA(XLSX, ws) {
  const ref = ws['!ref'] || 'A1';
  const startCol = XLSX.utils.decode_range(ref).s.c;
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, range: 0, defval: '' });
  if (startCol <= 0) return rows;
  const pad = Array(startCol).fill('');
  return rows.map((r) => pad.concat(r));
}

function getXLSX() {
  if (!window.XLSX) {
    throw new Error('Excel library (SheetJS) not loaded.');
  }
  return window.XLSX;
}

function excelSerialToISO(XLSX, val, fallback = '2026-08-01') {
  if (val === null || val === undefined || val === '' || val === '-') return fallback;
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    const d = XLSX.SSF.parse_date_code(val);
    if (d && d.y && d.m && d.d) {
      return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
    }
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return fallback;
}

function inferExpenseCategory(itemText) {
  const low = String(itemText || '').toLowerCase();
  if (low.includes('poojari')) return 'Poojari';
  if (low.includes('centring')) return 'Centring';
  if (low.includes('pulla') || low.includes('malla')) return 'Pulla Malla';
  if (low.includes('annadanam') || low.includes('nimarjanam') || low.includes('veggie') || low.includes('grocer') || low.includes('sweet')) return 'Annadhanam';
  if (low.includes('photo')) return 'Photo Studio';
  if (low.includes('paper shot') || low.includes('blast')) return 'Paper Blast';
  if (low.includes('drum')) return 'Drums';
  if (low.includes('light') || low.includes('strip')) return 'Light Decoration';
  if (low.includes('stage') || low.includes('cloth') || low.includes('kundan')) return 'Stage Decoration';
  if (low.includes('laddu plate')) return 'Laddu Plates';
  if (low.includes('laddu')) return 'Laddu';
  if (low.includes('police')) return 'Police Permission';
  if (low.includes('permission')) return 'General Permission';
  if (low.includes('transport') || low.includes('auto') || low.includes('tracker')) return 'Transport';
  if (low.includes('pooja') || low.includes('coconut') || low.includes('flower') || low.includes('fruit') || low.includes('oil') || low.includes('samagri') || low.includes('darba') || low.includes('gummadi') || low.includes('banana')) return 'Pooja Samagri';
  if (low.includes('gift') && low.includes('kid')) return 'Gifts for Children';
  if (low.includes('return gift')) return 'Return Gifts';
  if (low.includes('banner')) return 'Banner';
  if (low.includes('pandri')) return 'Pandri for Street Lights';
  if (low.includes('ladder')) return '10 Feet Ladders for Rent';
  if (low.includes('arati') || low.includes('aarati')) return 'Aarati Chetlu';
  if (low.includes('tiffin') || low.includes('meal') || low.includes('tea') || low.includes('biriyani') || low.includes('water') || low.includes('shirt') || low.includes('butter milk') || low.includes('cool drink')) return 'Food for KUSH Members';
  if (low.includes('plug') || low.includes('wire') || low.includes('electric') || low.includes('1c') || low.includes('pin')) return 'Electric Works Expenses';
  if (low.includes('aswarth')) return 'Aswarth Donation';
  return 'Miscellaneous';
}

function isTransferExpenseRow(itemText, currentMember) {
  const low = String(itemText || '').trim().toLowerCase();
  if (low === 'yeshu' || low === 'yeshwanth' || low.includes('transfered by nani') || low.includes('prabhu _kush') || low.includes('prabhu_kush')) {
    return true;
  }
  if (low.includes('yeshwanth') && currentMember === 'Nani Anna') return true;
  return false;
}

function inferTransferRecipient(itemText) {
  const low = String(itemText || '').toLowerCase();
  if (low.includes('yeshu') || low.includes('yeshwanth')) return 'Yeshwanth';
  if (low.includes('kush')) return 'KUSH Bank';
  if (low.includes('prabhu')) return 'Prabhu Anna';
  if (low.includes('nani')) return 'Nani Anna';
  return 'KUSH Bank';
}

function deterministicLegacyId(year, tag, idx, name, amt) {
  const slug = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 28);
  return `legacy-${year}-${tag}-${idx}-${slug}-${Math.round(Number(amt) || 0)}`;
}

function makeAutoSheet(XLSX, rows, opts = {}) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const skipRow0 = Boolean(opts.mergeTitleRow);
  const colWidths = [];
  rows.forEach((row, rIdx) => {
    if (skipRow0 && rIdx === 0) return;
    if (!Array.isArray(row)) return;
    row.forEach((val, cIdx) => {
      const len = String(val ?? '').length;
      colWidths[cIdx] = Math.max(colWidths[cIdx] || 10, len);
    });
  });
  ws['!cols'] = colWidths.map((w) => ({ wch: Math.min(Math.max(w + 4, 12), 46) }));
  if (skipRow0 && rows[0]?.length) {
    const endCol = Math.max(colWidths.length - 1, 2);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: endCol } }];
  }
  return ws;
}

/**
 * Export entries for a given year into a formatted multi-sheet .xlsx workbook.
 */
export function exportLedgerToExcel(entries, year, filePrefix = 'KUSH', festivalName = 'Vinayaka Chavithi') {
  const XLSX = getXLSX();
  const wb = XLSX.utils.book_new();

  const byId = new Map(entries.map((e) => [e.id, e]));
  const reversedIds = new Set(
    entries
      .filter((e) => e.entry_type === ENTRY_TYPES.ADJUSTMENT && !isTransferCategory(e.category) && e.ref_entry_id)
      .map((e) => e.ref_entry_id)
  );

  const chanda = entries.filter((e) => e.entry_type === ENTRY_TYPES.CHANDA);
  const members = entries.filter((e) => e.entry_type === ENTRY_TYPES.MEMBER_DONATION);
  const sponsors = entries.filter((e) => e.entry_type === ENTRY_TYPES.SPONSOR);
  const expenses = entries.filter((e) => e.entry_type === ENTRY_TYPES.EXPENSE);
  const adjustments = entries.filter((e) => e.entry_type === ENTRY_TYPES.ADJUSTMENT);

  const catMap = {};
  EXPENSE_CATEGORIES.forEach((c) => (catMap[c] = 0));
  expenses.forEach((e) => {
    const c = e.category || 'Miscellaneous';
    catMap[c] = (catMap[c] || 0) + Number(e.amount || 0);
  });

  const sumRealized = (arr) => arr.reduce((s, e) => (isWriteOffMode(e.payment_mode) ? s : s + Number(e.amount || 0)), 0);

  let totalChanda = sumRealized(chanda);
  let totalMembers = sumRealized(members);
  let totalSponsors = sumRealized(sponsors);
  let totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  let writeOffTotal = [...chanda, ...members, ...sponsors]
    .filter((e) => isWriteOffMode(e.payment_mode))
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  let unlinkedAdj = 0;

  adjustments.forEach((a) => {
    if (isTransferCategory(a.category)) return;
    const amt = Number(a.amount || 0);
    const ref = a.ref_entry_id ? byId.get(a.ref_entry_id) : null;
    if (ref?.entry_type === ENTRY_TYPES.EXPENSE) {
      totalExpenses -= amt;
      const c = ref.category || a.category || 'Miscellaneous';
      catMap[c] = (catMap[c] || 0) - amt;
    } else if (ref?.entry_type === ENTRY_TYPES.CHANDA) {
      totalChanda += amt;
    } else if (ref?.entry_type === ENTRY_TYPES.MEMBER_DONATION) {
      totalMembers += amt;
    } else if (ref?.entry_type === ENTRY_TYPES.SPONSOR) {
      totalSponsors += amt;
    } else {
      unlinkedAdj += amt;
    }
  });

  const totalIncome = totalChanda + totalMembers + totalSponsors;
  const netBalance = totalIncome - totalExpenses + unlinkedAdj;

  // 1. Expenditure Summary
  const summaryRows = [
    [`KUSH ${String(festivalName || 'Vinayaka Chavithi').toUpperCase()} ${year} — CONSOLIDATED SUMMARY`],
    ['Metric', 'Amount (INR)'],
    ['Total Chanda Collection (Realized)', totalChanda],
    ['Total KUSH Members Donation (Realized)', totalMembers],
    ['Total Sponsors, Laddu, Lucky Draw & Hundi (Realized)', totalSponsors],
    ['Total Income (Realized)', totalIncome],
    ['Total Expenses (Net)', totalExpenses],
    ['Written-Off / Uncollected Pledges', writeOffTotal],
    ['Manual Adjustments', unlinkedAdj],
    ['NET BALANCE IN HAND', netBalance],
    [],
    ['SL.No', 'Expense Category', 'Net Amount (INR)']
  ];
  let idx = 1;
  Object.entries(catMap).forEach(([cat, amt]) => {
    if (amt !== 0) summaryRows.push([idx++, cat, amt]);
  });
  summaryRows.push(['', 'TOTAL EXPENSES (NET)', totalExpenses]);
  XLSX.utils.book_append_sheet(wb, makeAutoSheet(XLSX, summaryRows, { mergeTitleRow: true }), `Expenditure of ${year}`);

  // 2. Chanda Collection
  const chandaRows = [
    ['SL.No', 'Date', 'Timestamp', 'Donor Name', 'Mobile', 'Amount', 'Payment Mode', 'Collected By', 'Reversed?', 'Notes'],
    ...chanda.map((e, i) => [
      i + 1,
      e.date,
      formatDateTime(e.created_at, e.date),
      e.name_or_item,
      e.mobile || '',
      Number(e.amount || 0),
      e.payment_mode,
      e.member_name,
      reversedIds.has(e.id) ? 'YES' : '',
      e.notes || ''
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAutoSheet(XLSX, chandaRows), 'Chanda Collection');

  // 3. 1000+ VIP Donors
  const vip = chanda.filter((e) => Number(e.amount || 0) >= 1000 && !reversedIds.has(e.id));
  const vipRows = [
    ['SL.No', 'Donor Name', 'Mobile Number', 'Amount', 'Payment Mode', 'Date', 'Collected By'],
    ...vip.map((e, i) => [
      i + 1,
      e.name_or_item,
      e.mobile || '',
      Number(e.amount || 0),
      e.payment_mode,
      e.date,
      e.member_name
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAutoSheet(XLSX, vipRows), '1000 above members');

  // 4. KUSH Members Donation
  const memberRows = [
    ['SL.No', 'Member Name', 'Received Amount', 'Payment Mode', 'Date', 'Reversed?', 'Notes'],
    ...members.map((e, i) => [
      i + 1,
      e.name_or_item,
      Number(e.amount || 0),
      e.payment_mode,
      e.date,
      reversedIds.has(e.id) ? 'YES' : '',
      e.notes || ''
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAutoSheet(XLSX, memberRows), 'KUSH Members Donation');

  // 5. Sponsors & In-Kind
  const sponsorRows = [
    ['SL.No', 'Sponsor Name', 'Sponsor Type', 'In-Kind Item', 'Amount', 'Payment Mode', 'Date', 'Recorded By', 'Reversed?'],
    ...sponsors.map((e, i) => [
      i + 1,
      e.name_or_item,
      e.category || 'General Sponsor',
      e.in_kind_item || '-',
      Number(e.amount || 0),
      e.payment_mode,
      e.date,
      e.member_name,
      reversedIds.has(e.id) ? 'YES' : ''
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAutoSheet(XLSX, sponsorRows), 'Sponsors & In-Kind');

  // 6. Expenses
  const expenseRows = [
    ['SL.No', 'Date', 'Spent By (Member)', 'Category', 'Item / Description', 'Amount', 'Payment Mode', 'Reversed?', 'Notes'],
    ...expenses.map((e, i) => [
      i + 1,
      e.date,
      e.member_name,
      e.category || 'Miscellaneous',
      e.name_or_item,
      Number(e.amount || 0),
      e.payment_mode,
      reversedIds.has(e.id) ? 'YES' : '',
      e.notes || ''
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAutoSheet(XLSX, expenseRows), 'Expenses');

  // 7. Member Settlements Summary (with Transfers!)
  const memberSettle = {};
  const ensureMem = (m) => {
    const key = m || 'Unknown';
    if (!memberSettle[key]) memberSettle[key] = { cashIn: 0, upiIn: 0, transferNet: 0, spent: 0 };
    return memberSettle[key];
  };
  [...chanda, ...members, ...sponsors].forEach((e) => {
    if (isNonMonetaryMode(e.payment_mode)) return;
    const ms = ensureMem(e.member_name);
    if (isCashMode(e.payment_mode)) ms.cashIn += Number(e.amount || 0);
    else ms.upiIn += Number(e.amount || 0);
  });
  expenses.forEach((e) => {
    ensureMem(e.member_name).spent += Number(e.amount || 0);
  });
  adjustments.forEach((a) => {
    const amt = Number(a.amount || 0);
    if (isTransferCategory(a.category)) {
      ensureMem(a.member_name).transferNet -= amt;
      if (a.in_kind_item) ensureMem(a.in_kind_item).transferNet += amt;
      return;
    }
    const ref = a.ref_entry_id ? byId.get(a.ref_entry_id) : null;
    const ms = ensureMem(ref?.member_name || a.member_name);
    if (ref?.entry_type === ENTRY_TYPES.EXPENSE) {
      ms.spent -= amt;
    } else if (ref) {
      if (isCashMode(ref.payment_mode)) ms.cashIn += amt;
      else if (!isNonMonetaryMode(ref.payment_mode)) ms.upiIn += amt;
    }
  });
  const settleRows = [
    ['KUSH Member', 'Cash Collected', 'UPI Collected', 'Transfers Net (+/-)', 'Expenses Paid (Net)', 'Net Balance Held'],
    ...Object.entries(memberSettle).map(([m, v]) => [
      m,
      v.cashIn,
      v.upiIn,
      v.transferNet,
      v.spent,
      v.cashIn + v.upiIn + v.transferNet - v.spent
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAutoSheet(XLSX, settleRows), 'Member Settlements');

  // 8. Audit Log
  const auditRows = [
    ['Entry ID', 'Year', 'Type', 'Date', 'Name / Item', 'Category', 'Recipient / Item', 'Amount', 'Mode', 'Member', 'Mobile', 'Ref Entry ID', 'Reason / Notes', 'Created By', 'Timestamp'],
    ...entries.map((e) => [
      e.id,
      e.year,
      e.entry_type,
      e.date,
      e.name_or_item,
      e.category || '',
      e.in_kind_item || '',
      Number(e.amount || 0),
      e.payment_mode,
      e.member_name,
      e.mobile || '',
      e.ref_entry_id || '',
      e.notes || '',
      e.created_by,
      e.created_at
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAutoSheet(XLSX, auditRows), 'Audit Log');

  // 9. Raw Sync Sheet
  const rawObjects = entries.map((e) => ({
    id: e.id,
    year: e.year,
    entry_type: e.entry_type,
    date: e.date,
    name_or_item: e.name_or_item,
    amount: Number(e.amount || 0),
    payment_mode: e.payment_mode,
    category: e.category || '',
    member_name: e.member_name,
    mobile: e.mobile || '',
    in_kind_item: e.in_kind_item || '',
    notes: e.notes || '',
    ref_entry_id: e.ref_entry_id || '',
    created_by: e.created_by,
    created_at: e.created_at,
    device_id: e.device_id || ''
  }));
  const rawWs = XLSX.utils.json_to_sheet(rawObjects);
  rawWs['!cols'] = Array(16).fill({ wch: 18 });
  XLSX.utils.book_append_sheet(wb, rawWs, '_KUSH_RAW_SYNC');

  const safePrefix = filePrefix.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safePrefix}_${year}_Ledger.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

/**
 * Parse multiple member .xlsx files (and legacy KUSH 2026.xlsx files) for Consolidation.
 * Uses range: 0 so column indices match absolute Excel letters (A=0, B=1, ...).
 */
export async function parseMemberExcelFiles(fileList) {
  const XLSX = getXLSX();
  const byId = new Map();
  const fileStats = [];
  let duplicatesSkipped = 0;

  const addParsed = (rec) => {
    if (byId.has(rec.id)) {
      duplicatesSkipped += 1;
      return false;
    }
    byId.set(rec.id, rec);
    return true;
  };

  for (const file of Array.from(fileList)) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    let countInFile = 0;

    if (wb.SheetNames.includes('_KUSH_RAW_SYNC')) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets['_KUSH_RAW_SYNC']);
      rows.forEach((r) => {
        if (!r.id || !r.entry_type) return;
        countInFile += 1;
        addParsed({
          id: String(r.id),
          year: Number(r.year) || 2026,
          entry_type: String(r.entry_type),
          date: excelSerialToISO(XLSX, r.date, '2026-08-01'),
          name_or_item: String(r.name_or_item || ''),
          amount: Number(r.amount) || 0,
          payment_mode: normalizePaymentMode(r.payment_mode || 'Cash'),
          category: String(r.category || ''),
          member_name: normalizeMemberName(r.member_name || ''),
          mobile: String(r.mobile || ''),
          in_kind_item: String(r.in_kind_item || ''),
          notes: String(r.notes || ''),
          ref_entry_id: String(r.ref_entry_id || ''),
          created_by: String(r.created_by || r.member_name || ''),
          created_at: String(r.created_at || new Date().toISOString()),
          device_id: String(r.device_id || '')
        });
      });
    } else {
      const yearMatch = file.name.match(/20\d{2}/);
      const fileYear = yearMatch ? Number(yearMatch[0]) : 2026;
      const defaultDate = `${fileYear}-08-01`;

      // 1. Build VIP mobile lookup map from '1000 above members'
      const vipMobiles = new Map();
      if (wb.SheetNames.includes('1000 above members')) {
        const aoa = sheetToAoAColA(XLSX, wb.Sheets['1000 above members']);
        aoa.forEach((row) => {
          const name = String(row[2] || '').trim().toLowerCase();
          const mobile = String(row[3] || '').replace(/\D/g, '');
          if (name && mobile.length >= 10) vipMobiles.set(name, mobile);
        });
      }

      // 2. Parse Chanda Collection + Laddu Amount + Sponsors + Annadanam Sponsors
      if (wb.SheetNames.includes('Chanda Collection')) {
        const aoa = sheetToAoAColA(XLSX, wb.Sheets['Chanda Collection']);

        // Main Chanda rows (A..E -> 0..4)
        aoa.forEach((row, rIdx) => {
          if (rIdx === 0) return;
          const sl = Number(row[0]);
          const name = String(row[2] || '').trim();
          const amt = Number(String(row[3] || '').replace(/,/g, ''));
          if (sl > 0 && name && amt > 0) {
            countInFile += 1;
            const mode = normalizePaymentMode(row[4] || 'Cash');
            const mobile = vipMobiles.get(name.toLowerCase()) || '';
            addParsed({
              id: deterministicLegacyId(fileYear, 'chanda', rIdx, name, amt),
              year: fileYear,
              entry_type: ENTRY_TYPES.CHANDA,
              date: excelSerialToISO(XLSX, row[1], defaultDate),
              name_or_item: name,
              amount: amt,
              payment_mode: mode,
              category: '',
              member_name: isCashMode(mode) ? 'Prabhu Anna' : 'Nani Anna',
              mobile,
              in_kind_item: '',
              notes: `Imported from ${file.name}`,
              ref_entry_id: '',
              created_by: 'Legacy Import',
              created_at: new Date().toISOString(),
              device_id: 'legacy'
            });
          }
        });

        // Laddu Amount sub-table (M..P -> 12..15)
        aoa.forEach((row, rIdx) => {
          if (rIdx < 4) return;
          const sl = Number(row[12]);
          const name = String(row[13] || '').trim();
          const amt = Number(String(row[14] || '').replace(/,/g, ''));
          if (sl > 0 && name && amt > 0 && !name.toLowerCase().includes('total')) {
            countInFile += 1;
            const rawModeStr = String(row[15] || 'UPI');
            const mode = normalizePaymentMode(rawModeStr);
            addParsed({
              id: deterministicLegacyId(fileYear, 'laddu', rIdx, name, amt),
              year: fileYear,
              entry_type: ENTRY_TYPES.SPONSOR,
              date: defaultDate,
              name_or_item: name,
              amount: amt,
              payment_mode: mode,
              category: 'Laddu Auction / Amount',
              member_name: rawModeStr.toLowerCase().includes('prabhu') ? 'Prabhu Anna' : 'Nani Anna',
              mobile: '',
              in_kind_item: 'Laddu',
              notes: `Imported from ${file.name} (Laddu Amount)`,
              ref_entry_id: '',
              created_by: 'Legacy Import',
              created_at: new Date().toISOString(),
              device_id: 'legacy'
            });
          }
        });

        // Sponsers & Annadanam Sponsers sub-table (T..W -> 19..22)
        let inAnnadanamSection = false;
        aoa.forEach((row, rIdx) => {
          const marker = String(row[19] || '').toLowerCase();
          if (marker.includes('annadanam')) {
            inAnnadanamSection = true;
            return;
          }
          const sl = Number(row[19]);
          const name = String(row[20] || '').trim();
          const item = String(row[21] || '').trim();
          const rawAmt = String(row[22] || '').replace(/,/g, '').trim();
          const amt = rawAmt === '-' || rawAmt === '' ? 0 : Number(rawAmt);
          if (sl > 0 && name && (amt > 0 || (item && item !== '-'))) {
            countInFile += 1;
            const isInKind = amt === 0 && item && item !== '-';
            addParsed({
              id: deterministicLegacyId(fileYear, inAnnadanamSection ? 'anna-spon' : 'spon', rIdx, name, amt),
              year: fileYear,
              entry_type: ENTRY_TYPES.SPONSOR,
              date: defaultDate,
              name_or_item: name,
              amount: Number.isFinite(amt) ? amt : 0,
              payment_mode: 'UPI',
              category: inAnnadanamSection
                ? (isInKind ? 'Annadanam Sponsor (In-Kind Item)' : 'Annadanam Sponsor (Cash/UPI)')
                : 'General Sponsor',
              member_name: 'Prabhu Anna',
              mobile: '',
              in_kind_item: item === '-' ? '' : item,
              notes: `Imported from ${file.name}`,
              ref_entry_id: '',
              created_by: 'Legacy Import',
              created_at: new Date().toISOString(),
              device_id: 'legacy'
            });
          }
        });
      }

      // 3. Parse KUSH Members Donation (B=1..E=4 and H=7..K=10)
      if (wb.SheetNames.includes('KUSH Members Donation')) {
        const aoa = sheetToAoAColA(XLSX, wb.Sheets['KUSH Members Donation']);
        aoa.forEach((row, rIdx) => {
          [[1, 2, 3, 4], [7, 8, 9, 10]].forEach(([slIdx, nameIdx, amtIdx, modeIdx]) => {
            const sl = Number(row[slIdx]);
            const name = String(row[nameIdx] || '').trim();
            const amt = Number(String(row[amtIdx] || '').replace(/,/g, ''));
            const mode = normalizePaymentMode(row[modeIdx] || 'UPI');
            if (sl > 0 && name && amt > 0) {
              countInFile += 1;
              addParsed({
                id: deterministicLegacyId(fileYear, `mem-${slIdx}`, rIdx, name, amt),
                year: fileYear,
                entry_type: ENTRY_TYPES.MEMBER_DONATION,
                date: defaultDate,
                name_or_item: name,
                amount: amt,
                payment_mode: mode,
                category: '',
                member_name: mode.includes('Prabhu') ? 'Prabhu Anna' : (isCashMode(mode) ? 'Shyam' : 'Nani Anna'),
                mobile: '',
                in_kind_item: '',
                notes: `Imported from ${file.name}`,
                ref_entry_id: '',
                created_by: 'Legacy Import',
                created_at: new Date().toISOString(),
                device_id: 'legacy'
              });
            }
          });
        });
      }

      // 4. Parse Expenses (multi-column member blocks + Lucky Draw & Hundi in X16:Y17)
      if (wb.SheetNames.includes('Expenses')) {
        const aoa = sheetToAoAColA(XLSX, wb.Sheets['Expenses']);
        const blocks = [
          { dateCol: 0, itemCol: 1, amtCol: 2, defaultMem: 'Nani Anna' },
          { dateCol: 5, itemCol: 6, amtCol: 7, defaultMem: 'Prabhu Anna' },
          { dateCol: 10, itemCol: 11, amtCol: 12, defaultMem: 'Yeshwanth' },
          { dateCol: 14, itemCol: 15, amtCol: 16, defaultMem: 'Vinay Anna' }
        ];

        blocks.forEach((b) => {
          let currentMember = b.defaultMem;
          for (let rIdx = 0; rIdx < aoa.length; rIdx++) {
            const row = aoa[rIdx];
            const c0 = String(row[b.dateCol] || '').trim();
            const item = String(row[b.itemCol] || '').trim();
            const rawAmt = String(row[b.amtCol] || '').replace(/,/g, '').trim();

            if (c0 && !item && !rawAmt) {
              currentMember = normalizeMemberName(c0) || currentMember;
              continue;
            }
            if (c0.toLowerCase() === 'date' || c0.toLowerCase() === 'total' || item.toLowerCase() === 'total') {
              continue;
            }
            const amt = Number(rawAmt);
            if (item && Number.isFinite(amt) && amt > 0) {
              countInFile += 1;
              if (isTransferExpenseRow(item, currentMember)) {
                const toMem = inferTransferRecipient(item);
                addParsed({
                  id: deterministicLegacyId(fileYear, `xfer-${b.dateCol}`, rIdx, item, amt),
                  year: fileYear,
                  entry_type: ENTRY_TYPES.ADJUSTMENT,
                  date: excelSerialToISO(XLSX, row[b.dateCol], defaultDate),
                  name_or_item: `Transfer: ${currentMember} → ${toMem}`,
                  amount: amt,
                  payment_mode: currentMember === 'Nani Anna' ? 'UPI' : 'Cash',
                  category: 'Internal Transfer',
                  member_name: currentMember,
                  mobile: '',
                  in_kind_item: toMem,
                  notes: `Imported from ${file.name} (${item})`,
                  ref_entry_id: '',
                  created_by: 'Legacy Import',
                  created_at: new Date().toISOString(),
                  device_id: 'legacy'
                });
              } else {
                addParsed({
                  id: deterministicLegacyId(fileYear, `exp-${b.dateCol}`, rIdx, item, amt),
                  year: fileYear,
                  entry_type: ENTRY_TYPES.EXPENSE,
                  date: excelSerialToISO(XLSX, row[b.dateCol], defaultDate),
                  name_or_item: item,
                  amount: amt,
                  payment_mode: currentMember === 'Nani Anna' ? 'UPI' : 'Cash',
                  category: inferExpenseCategory(item),
                  member_name: currentMember,
                  mobile: '',
                  in_kind_item: '',
                  notes: `Imported from ${file.name}`,
                  ref_entry_id: '',
                  created_by: 'Legacy Import',
                  created_at: new Date().toISOString(),
                  device_id: 'legacy'
                });
              }
            }
          }
        });

        // Lucky Draw & Hundi in X16:Y17 (cols 23..24)
        aoa.forEach((row, rIdx) => {
          const label = String(row[23] || '').trim();
          const low = label.toLowerCase();
          const amt = Number(String(row[24] || '').replace(/,/g, '').trim());
          if ((low.includes('lucky draw') || low.includes('hundi')) && Number.isFinite(amt) && amt > 0) {
            countInFile += 1;
            addParsed({
              id: deterministicLegacyId(fileYear, 'special-in', rIdx, label, amt),
              year: fileYear,
              entry_type: ENTRY_TYPES.SPONSOR,
              date: defaultDate,
              name_or_item: label,
              amount: amt,
              payment_mode: 'Cash',
              category: low.includes('lucky') ? 'Lucky Draw' : 'Hundi',
              member_name: 'Prabhu Anna',
              mobile: '',
              in_kind_item: '',
              notes: `Imported from ${file.name}`,
              ref_entry_id: '',
              created_by: 'Legacy Import',
              created_at: new Date().toISOString(),
              device_id: 'legacy'
            });
          }
        });
      }
    }

    fileStats.push({ fileName: file.name, rowsRead: countInFile });
  }

  return {
    entries: Array.from(byId.values()),
    fileStats,
    duplicatesSkipped
  };
}
