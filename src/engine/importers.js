// DutyReady CA — Client-Side Schedule & Logbook Importers (.ics & CSV)
// Zero FLICA credential scraping. Runs 100% locally in the browser or Node.

const US_AIRPORT_HINTS = new Set([
  'JFK', 'LGA', 'EWR', 'BOS', 'ORD', 'MDW', 'ATL', 'DFW', 'DEN', 'LAX', 'SFO',
  'SEA', 'LAS', 'MCO', 'MIA', 'FLL', 'PHX', 'CLT', 'DTW', 'MSP', 'PHL', 'DCA',
  'IAD', 'BWI', 'IAH', 'SLC', 'SAN', 'TPA', 'BNA', 'AUS', 'RDU', 'CLE', 'PIT',
  'CVG', 'IND', 'CMH', 'MKE', 'MCI', 'STL', 'PDX', 'HNL', 'ANC', 'RSW', 'SJC',
]);

/**
 * Detect whether a trip summary/location indicates a U.S. layover/transborder trip.
 */
export function detectRegion(text = '') {
  const upper = String(text || '').toUpperCase();
  if (/\b(USA|UNITED STATES|US LAYOVER|TRANSBORDER)\b/.test(upper)) return 'US';
  const tokens = upper.match(/\bK?[A-Z]{3}\b/g) || [];
  for (const tok of tokens) {
    const iata = tok.length === 4 && tok.startsWith('K') ? tok.slice(1) : tok;
    if (US_AIRPORT_HINTS.has(iata)) return 'US';
  }
  return 'CA';
}

function parseIcsDate(raw) {
  // Supports YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS or YYYYMMDD
  const clean = String(raw || '').trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(clean);
  if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00', s = '00', z] = m;
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}${z ? 'Z' : 'Z'}`;
  const dt = new Date(iso);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Parse a FLICA / Airline / Device Calendar .ics file into DutyReady entries.
 */
export function parseIcsSchedule(icsText, defaultOperator = 'Imported (.ics)', defaultSubpart = '705', tzOffsetHours = -5) {
  // Unfold RFC 5545 folded lines (CRLF + space/tab)
  const unfolded = String(icsText || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events = [];
  let current = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
    } else if (line === 'END:VEVENT' && current) {
      events.push(current);
      current = null;
    } else if (current) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).split(';')[0].toUpperCase();
      const val = line.slice(idx + 1).trim();
      current[key] = val;
    }
  }

  const entries = [];
  let idx = 1;
  for (const ev of events) {
    const start = parseIcsDate(ev.DTSTART);
    const end = parseIcsDate(ev.DTEND);
    if (!start || !end) continue;

    const durationHours = Math.max(0, +((end - start) / 3600000).toFixed(2));
    const summary = (ev.SUMMARY || '').replace(/\\,/g, ',').replace(/\\n/g, ' ');
    const desc = (ev.DESCRIPTION || '').replace(/\\,/g, ',').replace(/\\n/g, ' ');
    const loc = ev.LOCATION || '';
    const combined = `${summary} ${loc} ${desc}`;

    const isOff = /\b(OFF|DO|VAC|VACATION|UTF|OWT|STT|GDO)\b/i.test(summary);
    if (isOff) continue;

    const isStandby = /\b(STBY|STANDBY|AIRPORT\s*STANDBY)\b/i.test(summary);
    const isReserve = !isStandby && /\b(RSV|RAP|RES|SBA|SBB|SBE|RESERVE)\b/i.test(summary);
    const isTraining = /\b(SIM|TRN|GROUND|RECURRENT|PPC|LOFT)\b/i.test(summary);
    const isMultiDayPairing = durationHours > 16;

    const date = start.toISOString().slice(0, 10);
    const region = detectRegion(combined);

    // Check if description contains explicit block/flight hours (e.g. "BLK 4:30" or "FLT 4.5")
    let flightHours = 0;
    const blkMatch = /\b(?:BLK|BLOCK|FLT|FLIGHT)\s*[:=]?\s*(\d{1,2})[:.](\d{2})\b/i.exec(combined);
    if (blkMatch) {
      const h = Number(blkMatch[1]);
      const mOrDec = Number(blkMatch[2]);
      flightHours = blkMatch[0].includes(':') ? +(h + mOrDec / 60).toFixed(2) : Number(`${h}.${blkMatch[2]}`);
    } else if (!isReserve && !isStandby && !isTraining && !isMultiDayPairing) {
      // Conservative estimate when ICS only gives duty block without legs
      flightHours = +(Math.max(0, durationHours - 1.25) * 0.65).toFixed(2);
    }

    const localHour = ((start.getUTCHours() + Number(tzOffsetHours)) % 24 + 24) % 24;
    const wocl = localHour >= 2 && localHour < 6;

    entries.push({
      id: `ics-${date}-${idx++}`,
      date,
      operator: defaultOperator,
      subpart: defaultSubpart,
      type: isStandby ? 'standby' : isReserve ? 'reserve' : isTraining ? 'training' : 'flight',
      summary: summary || 'Imported Duty',
      flightHours: (isReserve || isStandby) ? 0 : flightHours,
      dutyHours: isReserve ? 0 : (isStandby ? durationHours : (isMultiDayPairing ? 0 : durationHours)),
      standbyHours: 0,
      reserveHours: isReserve ? durationHours : 0,
      awayHours: isMultiDayPairing ? durationHours : (/\b(LAYOVER|RON|PAIRING|TRIP)\b/i.test(combined) ? durationHours : 0),
      region,
      perDiemReceivedCad: 0,
      wocl,
    });
  }

  return {
    count: entries.length,
    entries,
  };
}

/**
 * Simple RFC-4180 CSV line splitter supporting quoted fields.
 */
function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parse a generic / FCV / LogTen / ForeFlight / DutyReady CSV file.
 */
export function parseCsvEntries(csvText, defaultOperator = 'Imported (CSV)', defaultSubpart = '705') {
  const lines = String(csvText || '').trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { count: 0, entries: [], errors: ['CSV must include a header row and at least one data row.'] };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (...names) => headers.findIndex((h) => names.some((n) => h === n || h.includes(n)));

  const colDate = findCol('date', 'dutydate', 'flightdate');
  const colOp = findCol('operator', 'airline', 'company');
  const colSubpart = findCol('subpart', 'car', 'part');
  const colType = findCol('type', 'dutytype', 'category');
  const colFlight = findCol('flighthours', 'totaltime', 'block', 'flight', 'flt');
  const colDuty = findCol('dutyhours', 'duty', 'fdp', 'work');
  const colReserve = findCol('reservehours', 'reserve', 'rap', 'standby');
  const colAway = findCol('awayhours', 'tafb', 'layover', 'trip');
  const colRegion = findCol('region', 'country', 'dest', 'to');
  const colPerDiem = findCol('perdiem', 'allowance', 'reimbursement');
  const colWocl = findCol('wocl', 'night');
  const colNotes = findCol('summary', 'pairing', 'route', 'remarks', 'notes');

  if (colDate === -1) {
    return { count: 0, entries: [], errors: ['Could not find a Date column in the CSV header.'] };
  }

  const entries = [];
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const rawDate = cols[colDate];
    if (!rawDate) continue;

    // Normalize YYYY-MM-DD
    const dMatch = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(rawDate);
    if (!dMatch) {
      errors.push(`Row ${i + 1}: unrecognized date "${rawDate}" (use YYYY-MM-DD)`);
      continue;
    }
    const date = `${dMatch[1]}-${dMatch[2].padStart(2, '0')}-${dMatch[3].padStart(2, '0')}`;
    const numAt = (idx) => (idx >= 0 && cols[idx] ? Math.max(0, parseFloat(cols[idx]) || 0) : 0);

    const rawType = (colType >= 0 ? cols[colType] : '').toLowerCase();
    const reserveHours = numAt(colReserve);
    const type = rawType.includes('off')
      ? 'day_off'
      : rawType.includes('res') || rawType.includes('rap') || reserveHours > 0
      ? 'reserve'
      : rawType.includes('trn') || rawType.includes('sim')
      ? 'training'
      : 'flight';

    const notes = colNotes >= 0 ? cols[colNotes] : '';
    const regionRaw = colRegion >= 0 ? cols[colRegion] : '';
    const region = /^US$/i.test(regionRaw) ? 'US' : detectRegion(`${regionRaw} ${notes}`);

    entries.push({
      id: `csv-${date}-${i}`,
      date,
      operator: (colOp >= 0 && cols[colOp]) || defaultOperator,
      subpart: (colSubpart >= 0 && cols[colSubpart]) || defaultSubpart,
      type,
      summary: notes || `${type.toUpperCase()} duty`,
      flightHours: numAt(colFlight),
      dutyHours: numAt(colDuty),
      reserveHours,
      awayHours: numAt(colAway),
      region,
      perDiemReceivedCad: numAt(colPerDiem),
      wocl: colWocl >= 0 ? /^(true|yes|1|y)$/i.test(cols[colWocl] || '') : false,
    });
  }

  return { count: entries.length, entries, errors };
}

/**
 * Deterministic deduplication key so re-importing updated monthly .ics or CSVs
 * overwrites modified entries cleanly without double-counting rolling hours.
 */
export function entryDedupeKey(e) {
  const normSummary = String(e.summary || '').trim().toLowerCase().slice(0, 40);
  const normOp = String(e.operator || '').trim().toLowerCase();
  return `${e.date}|${e.type || 'flight'}|${normOp}|${normSummary}`;
}

export function dedupeEntries(existing, incoming) {
  const map = new Map();
  for (const e of existing || []) map.set(entryDedupeKey(e), e);
  let added = 0;
  let updated = 0;
  for (const e of incoming || []) {
    const k = entryDedupeKey(e);
    if (map.has(k)) updated += 1;
    else added += 1;
    map.set(k, e);
  }
  const merged = [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { entries: merged, added, updated };
}

/**
 * Auto-detect and parse ForeFlight Logbook CSV (which starts with Aircraft Table
 * metadata before the "Flights Table" header), LogTen Pro TSV/CSV, or standard CSV.
 */
export function parsePresetCsv(rawText, preset = 'auto', defaultOperator = 'Imported (Logbook)', defaultSubpart = '705') {
  let text = String(rawText || '').trim();
  if (!text) return { count: 0, entries: [], errors: ['Empty CSV input.'], detectedPreset: preset };

  // Convert LogTen Pro TSV to CSV if tabs dominate the first non-empty line
  const firstLines = text.split(/\r?\n/).slice(0, 5);
  const isTsv = preset === 'logten' || firstLines.some((l) => l.includes('\t') && !l.includes(','));
  if (isTsv) {
    text = text
      .split(/\r?\n/)
      .map((l) => l.split('\t').map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
  }

  // ForeFlight Logbook CSV contains "Flights Table" before the actual flights header
  const lines = text.split(/\r?\n/);
  const ffIdx = lines.findIndex((l) => /^"?Flights Table"?/i.test(l.trim()));
  let detectedPreset = preset;
  if (ffIdx >= 0 && ffIdx + 1 < lines.length) {
    text = lines.slice(ffIdx + 1).join('\n');
    detectedPreset = 'foreflight';
  } else if (isTsv) {
    detectedPreset = 'logten';
  } else if (/tafb|per.?diem|layover/i.test(lines[0] || '')) {
    detectedPreset = 'fcv';
  }

  const res = parseCsvEntries(text, defaultOperator, defaultSubpart);
  return { ...res, detectedPreset };
}

/**
 * Generate a 100% offline iOS / Google Calendar .ics file with VALARM alerts
 * (-60M and -30M) for Max FDP or Rest Complete so alarms fire even out of cell coverage.
 */
export function generateAlertIcs({ title, description, targetEpochMs, alarmMinutes = [60, 30, 0] }) {
  const fmtUtc = (ms) => {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  };
  const nowStr = fmtUtc(Date.now());
  const startStr = fmtUtc(targetEpochMs);
  const endStr = fmtUtc(targetEpochMs + 15 * 60000);
  const uid = `dutyready-${targetEpochMs}@dutyready.ca`;

  const alarms = alarmMinutes.map((m) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title}${m > 0 ? ` in ${m} min` : ' NOW'}`,
    `TRIGGER:-PT${m}M`,
    'END:VALARM',
  ].join('\r\n')).join('\r\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DutyReady CA//Offline Pilot Alerts//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStr}`,
    `DTSTART:${startStr}`,
    `DTEND:${endStr}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${String(description || '').replace(/\r?\n/g, '\\n')}`,
    alarms,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
