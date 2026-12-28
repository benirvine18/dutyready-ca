// DutyReady CA — Pure Deterministic Transport Canada CARs Subpart 700 & 604 Engine
// Public regulatory rules only (CARs 700.27, 700.28, 700.29, 700.40, 700.42, 700.50, 700.51, 700.70 & 604.98).
// Zero DOM dependencies. Zero proprietary airline COM/CBA data.
// Planning & situational-awareness aid only — not an official dispatch legality check.

export const DAY_MIN = 1440;
export const WOCL_START = 2 * 60; // 02:00 local acclimatized time
export const WOCL_END = 6 * 60;   // 05:59 local acclimatized time (exclusive end 06:00)

export const CAR700 = {
  // Cumulative Flight Time Limits (CAR 700.27)
  ft28: 112,
  ft90: 300,
  ft365: 1000,
  // Cumulative Duty / Work Time Limits (CAR 700.29)
  work7Opt1: 60,
  work7Opt2: 70,
  work28: 192,
  work365: 2200,
  reserveWorkFactor: 0.33, // CAR 700.29(3)
  // Minimum Rest Periods (CAR 700.40)
  restHomeBase: 12,
  restHomeBaseHotel: 10,
  restAway: 10,
  // Time Zone / Acclimatization Rest (CAR 700.42)
  restTz4Away: 11,
  restTzOver4Away: 14,
  restTz4Home: 13,
  // Split Duty (CAR 700.50)
  splitMinBreakMin: 60,
  splitDefaultDeductMin: 45, // Standard post/pre-flight non-rest buffer
  // Consecutive Night / WOCL FDPs (CAR 700.51)
  maxConsecWoclFdp: 3,
  // Reserve Assignment Period (CAR 700.70)
  rapMaxHours: 14,
  rapRestBetweenHours: 10,
  // Subpart 604 Private Operator Baseline (CAR 604.99)
  subpart604MaxFdp: 14,
  subpart604SplitMaxFdp: 15,
};

export const SUBPART_PRESETS = {
  '705': { code: '705', name: 'CARs 705 — Airline Operations', uses700Table: true, defaultWork7Opt: 'opt1' },
  '704': { code: '704', name: 'CARs 704 — Commuter Operations', uses700Table: true, defaultWork7Opt: 'opt1' },
  '703': { code: '703', name: 'CARs 703 — Air Taxi Operations', uses700Table: true, defaultWork7Opt: 'opt2' },
  '604': { code: '604', name: 'CARs 604 — Private Operators', uses700Table: false, defaultWork7Opt: 'opt2' },
};

// CAR 700.28 Maximum Daily FDP Table (hours)
// Columns correspond to sector bands within each average flight-duration tier:
//   gt50   (>50 min avg flight): [1–4 sectors, 5–6 sectors, 7+ sectors]
//   m30to50 (30–50 min avg):     [1–7 sectors, 8–11 sectors, 12+ sectors]
//   lt30   (<30 min avg):        [1–11 sectors, 12–17 sectors, 18+ sectors]
export const BAND_SECTOR_LIMITS = {
  gt50: [4, 6],
  m30to50: [7, 11],
  lt30: [11, 17],
};

export const BAND_LABELS = {
  gt50: 'Over 50 min avg flight',
  m30to50: '30 to 50 min avg flight',
  lt30: 'Under 30 min avg flight',
};

export const FDP_TABLE = [
  { from: 0,    to: 239,  label: '00:00–03:59', values: [9.0,  9.0,  9.0]  },
  { from: 240,  to: 299,  label: '04:00–04:59', values: [10.0, 9.0,  9.0]  },
  { from: 300,  to: 359,  label: '05:00–05:59', values: [11.0, 10.0, 9.0]  },
  { from: 360,  to: 419,  label: '06:00–06:59', values: [12.0, 11.0, 10.0] },
  { from: 420,  to: 779,  label: '07:00–12:59', values: [13.0, 12.0, 11.0] },
  { from: 780,  to: 1019, label: '13:00–16:59', values: [12.5, 11.5, 10.5] },
  { from: 1020, to: 1319, label: '17:00–21:59', values: [12.0, 11.0, 10.0] },
  { from: 1320, to: 1379, label: '22:00–22:59', values: [11.0, 10.0, 9.0]  },
  { from: 1380, to: 1439, label: '23:00–23:59', values: [10.0, 9.0,  9.0]  },
];

// ---------- Time Helpers ----------
export const modDay = (m) => ((m % DAY_MIN) + DAY_MIN) % DAY_MIN;
const pad2 = (n) => (n < 10 ? '0' + n : String(n));

export function parseHM(str) {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

export function formatClock(totalMin) {
  const r = Math.round(totalMin);
  const days = Math.floor(r / DAY_MIN);
  const x = modDay(r);
  const base = `${pad2(Math.floor(x / 60))}:${pad2(x % 60)}`;
  if (days > 0) return `${base} (+${days}d)`;
  if (days < 0) return `${base} (${days}d)`;
  return base;
}

export function formatDuration(totalMin) {
  const r = Math.round(totalMin);
  const sign = r < 0 ? '-' : '';
  const abs = Math.abs(r);
  return `${sign}${Math.floor(abs / 60)}h ${pad2(abs % 60)}m`;
}

export function formatHours(h) {
  return formatDuration(h * 60);
}

/**
 * Checks whether an interval [startMin, endMin] overlaps the WOCL (02:00–05:59).
 */
export function touchesWocl(startMin, endMin) {
  if (endMin <= startMin) return false;
  // Check across up to 2 calendar days
  for (let d = -1; d <= 2; d++) {
    const wStart = d * DAY_MIN + WOCL_START;
    const wEnd = d * DAY_MIN + WOCL_END;
    if (startMin < wEnd && endMin > wStart) return true;
  }
  return false;
}

/**
 * Lookup base CAR 700.28 max FDP (hours) for a given report time, sectors, and duration band.
 */
export function lookupBaseFdp({ subpart = '705', startMin, sectors = 2, band = 'gt50' }) {
  const preset = SUBPART_PRESETS[subpart] || SUBPART_PRESETS['705'];
  if (!preset.uses700Table) {
    return {
      maxFdpHours: CAR700.subpart604MaxFdp,
      rowLabel: 'Subpart 604',
      colIndex: 0,
      citation: 'CAR 604.99 — Max 14h FDP (15h if ≤70h FDP in prior 30d or ≥24h pre-flight rest)',
    };
  }

  const m = modDay(startMin);
  const row = FDP_TABLE.find((r) => m >= r.from && m <= r.to) || FDP_TABLE[0];
  const [c1, c2] = BAND_SECTOR_LIMITS[band] || BAND_SECTOR_LIMITS.gt50;
  const sec = Math.max(1, Math.floor(Number(sectors) || 1));
  const colIndex = sec <= c1 ? 0 : sec <= c2 ? 1 : 2;
  const maxFdpHours = row.values[colIndex];

  return {
    maxFdpHours,
    rowLabel: row.label,
    colIndex,
    citation: `CAR 700.28 — Start ${row.label}, ${sec} sector(s) (${BAND_LABELS[band] || band}) → ${maxFdpHours.toFixed(1)}h base FDP`,
  };
}

/**
 * Calculate CAR 700.50 Split Duty extension.
 * Suitable accommodation (hotel/quiet room) during WOCL grants up to 100% of net break;
 * standard suitable accommodation grants 50% of net break (CAR 700.50(1)).
 */
export function calculateSplitExtension({
  subpart = '705',
  breakMinutes = 0,
  suitableAccommodation = true,
  breakInWocl = false,
  deductMinutes = CAR700.splitDefaultDeductMin,
}) {
  const brk = Math.max(0, Number(breakMinutes) || 0);
  if (brk < CAR700.splitMinBreakMin) {
    return {
      extensionHours: 0,
      netBreakMinutes: 0,
      citation: brk > 0 ? `CAR 700.50 — Break (${brk}m) under 60m minimum → 0h extension` : null,
    };
  }
  if (subpart === '604') {
    const ext = brk >= 240 && suitableAccommodation ? 1.0 : 0;
    return {
      extensionHours: ext,
      netBreakMinutes: brk,
      citation: ext > 0 ? 'CAR 604.99(2) — 4h+ rest break in suitable accommodation → +1.0h (15h max)' : 'CAR 604.99 — Requires ≥4h break for 15h split',
    };
  }
  if (!suitableAccommodation) {
    return {
      extensionHours: 0,
      netBreakMinutes: 0,
      citation: 'CAR 700.50 — Suitable accommodation required for split-duty extension → 0h',
    };
  }
  const netMin = Math.max(0, brk - Math.max(0, Number(deductMinutes) || 0));
  const factor = breakInWocl ? 1.0 : 0.5;
  const extensionHours = +( (netMin * factor) / 60 ).toFixed(2);
  return {
    extensionHours,
    netBreakMinutes: netMin,
    citation: `CAR 700.50 — ${brk}m break − ${deductMinutes}m buffer = ${netMin}m net × ${Math.round(factor * 100)}% → +${extensionHours.toFixed(2)}h`,
  };
}

/**
 * Calculate CAR 700.40 & 700.42 Minimum Rest after duty.
 */
export function calculateMinimumRest({
  location = 'away', // 'home' | 'home_hotel' | 'away'
  timeZonesCrossed = 0,
  precedingDutyHours = 0,
}) {
  const tz = Math.abs(Number(timeZonesCrossed) || 0);
  const dutyH = Math.max(0, Number(precedingDutyHours) || 0);
  const candidates = [];

  if (location === 'home') {
    candidates.push({ hours: CAR700.restHomeBase, reason: 'CAR 700.40(1)(a) — Home base minimum rest (12h)' });
    if (tz >= 4) {
      candidates.push({ hours: CAR700.restTz4Home, reason: `CAR 700.42 — Returning home after ${tz} time zones (13h min + local night)` });
    }
  } else if (location === 'home_hotel') {
    candidates.push({ hours: CAR700.restHomeBaseHotel, reason: 'CAR 700.40(1)(b) — Home base in suitable hotel accommodation (10h)' });
    if (tz >= 4) {
      candidates.push({ hours: CAR700.restTz4Home, reason: `CAR 700.42 — Returning home after ${tz} time zones (13h min)` });
    }
  } else {
    candidates.push({ hours: CAR700.restAway, reason: 'CAR 700.40(1)(b) — Away from home base minimum rest (10h)' });
    if (tz === 4) {
      candidates.push({ hours: CAR700.restTz4Away, reason: 'CAR 700.42(1) — Away from base after 4 time-zone crossing (11h)' });
    } else if (tz > 4) {
      candidates.push({ hours: CAR700.restTzOver4Away, reason: `CAR 700.42(1) — Away from base after >4 time zones (${tz} zones → 14h)` });
    }
  }

  // If duty exceeded base rest or extended via unforeseen/split, rest must at least cover minimum
  const governing = candidates.reduce((a, b) => (b.hours > a.hours ? b : a), candidates[0]);
  return {
    minRestHours: governing.hours,
    governingReason: governing.reason,
    allChecks: candidates,
    dutyReferenceHours: dutyH,
  };
}

/**
 * Full single-day CARs 700 + optional user OverlayProfile calculation.
 */
export function evaluateDailyDuty(input, overlay = null) {
  const {
    subpart = '705',
    reportTime = '07:00',
    sectors = 2,
    band = 'gt50',
    postFlightMin = 15,
    splitBreakMin = 0,
    suitableAccommodation = true,
    breakInWocl = false,
    location = 'away',
    timeZonesCrossed = 0,
    isReserveCallout = false,
    rapStartTime = null,
    plannedFlightHours = 0,
    plannedDutyHours = 0,
  } = input;

  const startMin = parseHM(reportTime);
  if (startMin === null) {
    return { error: 'Invalid report time (use HH:MM, e.g. 06:30)' };
  }

  const citations = [];
  const base = lookupBaseFdp({ subpart, startMin, sectors, band });
  citations.push(base.citation);

  const deductMin = overlay?.enabled && Number.isFinite(overlay.splitDeductMin)
    ? overlay.splitDeductMin
    : CAR700.splitDefaultDeductMin;

  const split = calculateSplitExtension({
    subpart,
    breakMinutes: splitBreakMin,
    suitableAccommodation,
    breakInWocl,
    deductMinutes: deductMin,
  });
  if (split.citation) citations.push(split.citation);

  let carMaxFdpHours = +(base.maxFdpHours + split.extensionHours).toFixed(2);
  let effectiveMaxFdpHours = carMaxFdpHours;
  let governingSource = `CAR ${subpart === '604' ? '604.99' : '700.28'}`;

  // Reserve call-out check (CAR 700.70(4)): RAP + FDP combined cap when unacclimatized/reserve
  let rapWarning = null;
  if (isReserveCallout && rapStartTime) {
    const rapMin = parseHM(rapStartTime);
    if (rapMin !== null) {
      let elapsedRapMin = startMin - rapMin;
      if (elapsedRapMin < 0) elapsedRapMin += DAY_MIN;
      const maxCombinedHours = Math.min(carMaxFdpHours + 4, 18); // CAR 700.70(4) general envelope
      const remainingFromCombined = +(maxCombinedHours - elapsedRapMin / 60).toFixed(2);
      citations.push(`CAR 700.70 — Reserve started ${rapStartTime} (${formatDuration(elapsedRapMin)} prior to report)`);
      if (remainingFromCombined < effectiveMaxFdpHours) {
        effectiveMaxFdpHours = Math.max(0, remainingFromCombined);
        governingSource = 'CAR 700.70 (RAP + FDP)';
        rapWarning = `Reserve start ${rapStartTime} caps remaining FDP to ${effectiveMaxFdpHours.toFixed(2)}h.`;
      }
    }
  }

  // Optional User-Configured Company / CBA Overlay (stricter limit always wins)
  let overlayApplied = null;
  if (overlay && overlay.enabled) {
    const isNight = startMin >= (overlay.nightStartMin ?? 23 * 60) || startMin < (overlay.nightEndMin ?? 5 * 60);
    const overlayCap = isNight && overlay.maxDutyNightHours
      ? Number(overlay.maxDutyNightHours)
      : Number(overlay.maxDutyHours || 0);

    if (overlayCap > 0 && overlayCap < effectiveMaxFdpHours) {
      effectiveMaxFdpHours = overlayCap;
      governingSource = `${overlay.profileName || 'Company Overlay'} (${isNight ? 'Night' : 'Day'} cap)`;
      overlayApplied = `Company Overlay "${overlay.profileName || 'Custom'}" reduced max FDP from ${carMaxFdpHours.toFixed(2)}h to ${overlayCap.toFixed(2)}h.`;
      citations.push(overlayApplied);
    }
  }

  const maxFdpEndMin = startMin + Math.round(effectiveMaxFdpHours * 60);
  const pfMin = overlay?.enabled && Number.isFinite(overlay.postFlightMin)
    ? Number(overlay.postFlightMin)
    : Number(postFlightMin || 15);
  const maxDutyReleaseMin = maxFdpEndMin + pfMin;
  const woclInfringed = touchesWocl(startMin, maxFdpEndMin);

  if (woclInfringed) {
    citations.push('CAR 700.51 — Duty encroaches WOCL (02:00–05:59): max 3 consecutive WOCL FDPs.');
  }

  const carRest = calculateMinimumRest({
    location,
    timeZonesCrossed,
    precedingDutyHours: plannedDutyHours || effectiveMaxFdpHours,
  });
  let effectiveMinRestHours = carRest.minRestHours;
  let restGoverning = carRest.governingReason;

  if (overlay && overlay.enabled) {
    const overlayRest = location === 'home'
      ? Number(overlay.restHomeHours || 0)
      : Number(overlay.restAwayHours || 0);
    if (overlayRest > effectiveMinRestHours) {
      effectiveMinRestHours = overlayRest;
      restGoverning = `${overlay.profileName || 'Company Overlay'} — Min ${location === 'home' ? 'home' : 'away'} rest (${overlayRest}h)`;
    }
  }
  citations.push(restGoverning);

  const earliestNextReportMin = maxDutyReleaseMin + Math.round(effectiveMinRestHours * 60);

  return {
    subpart,
    reportTime,
    startMin,
    carBaseFdpHours: base.maxFdpHours,
    splitExtensionHours: split.extensionHours,
    carMaxFdpHours,
    effectiveMaxFdpHours,
    governingSource,
    overlayApplied,
    maxFdpEndClock: formatClock(maxFdpEndMin),
    postFlightMin: pfMin,
    maxDutyReleaseClock: formatClock(maxDutyReleaseMin),
    woclInfringed,
    minRestHours: effectiveMinRestHours,
    restGoverning,
    earliestNextReportClock: formatClock(earliestNextReportMin),
    rapWarning,
    plannedFlightHours: Number(plannedFlightHours) || 0,
    citations,
  };
}

/**
 * Evaluate rolling 7 / 28 / 90 / 365-day cumulative CARs 700.27 & 700.29 totals.
 * Supports multi-operator bridging (705, 704, 703, 604, reserve, training).
 *
 * Entry shape:
 * { id, date: 'YYYY-MM-DD', operator, subpart, type: 'flight'|'reserve'|'training'|'day_off',
 *   flightHours, dutyHours, reserveHours, wocl: boolean }
 */
export function evaluateRollingLimits(entries = [], referenceDateStr = null, work7Option = 'opt1') {
  const refDate = referenceDateStr
    ? new Date(`${referenceDateStr}T23:59:59Z`)
    : new Date();

  const msPerDay = 86400000;
  const sumWindow = (days) => {
    let flight = 0;
    let duty = 0;
    let reserveCredit = 0;
    const operators = new Set();

    for (const e of entries) {
      if (!e || !e.date) continue;
      if (e.type === 'day_off') continue;
      const d = new Date(`${e.date}T12:00:00Z`);
      const diffDays = Math.floor((refDate - d) / msPerDay);
      if (diffDays < 0 || diffDays >= days) continue;

      const fh = Math.max(0, Number(e.flightHours) || 0);
      const dh = Math.max(0, Number(e.dutyHours) || 0);
      const sh = Math.max(0, Number(e.standbyHours) || 0); // CAR 700.29(3): airport standby = 100%
      const rh = Math.max(0, Number(e.reserveHours) || 0); // CAR 700.29(3): RAP reserve = 33%
      const rCredit = +(rh * CAR700.reserveWorkFactor).toFixed(2);

      flight += fh;
      duty += dh + sh + rCredit;
      reserveCredit += rCredit;
      if (e.operator) operators.add(e.operator);
    }

    return {
      flightHours: +flight.toFixed(2),
      dutyHours: +duty.toFixed(2),
      reserveCreditHours: +reserveCredit.toFixed(2),
      operators: Array.from(operators),
    };
  };

  const w7 = sumWindow(7);
  const w28 = sumWindow(28);
  const w90 = sumWindow(90);
  const w365 = sumWindow(365);

  const work7Limit = work7Option === 'opt2' ? CAR700.work7Opt2 : CAR700.work7Opt1;

  // Consecutive WOCL counter (CAR 700.51: resets on day_off or calendar gap > 1 day)
  const sorted = [...entries]
    .filter((e) => e && e.date)
    .sort((a, b) => b.date.localeCompare(a.date));
  let consecWocl = 0;
  let prevDateMs = null;
  for (const e of sorted) {
    if (e.type === 'day_off') break;
    const curMs = new Date(`${e.date}T12:00:00Z`).getTime();
    if (prevDateMs !== null && Math.round((prevDateMs - curMs) / msPerDay) > 1) break;
    if (e.wocl) {
      consecWocl++;
      prevDateMs = curMs;
    } else {
      break;
    }
  }

  const mkMetric = (label, citation, used, limit) => {
    const remaining = +(limit - used).toFixed(2);
    const pct = Math.min(100, Math.round((used / limit) * 100));
    const status = remaining < 0 ? 'EXCEEDED' : pct >= 85 ? 'WARNING' : 'OK';
    return { label, citation, used, limit, remaining, pct, status };
  };

  const metrics = [
    mkMetric('7-Day Duty / Work Time', `CAR 700.29(1) (${work7Option === 'opt2' ? 'Opt 2: 70h' : 'Opt 1: 60h'})`, w7.dutyHours, work7Limit),
    mkMetric('28-Day Duty / Work Time', 'CAR 700.29(1)', w28.dutyHours, CAR700.work28),
    mkMetric('365-Day Duty / Work Time', 'CAR 700.29(1)', w365.dutyHours, CAR700.work365),
    mkMetric('28-Day Flight Time', 'CAR 700.27(1)', w28.flightHours, CAR700.ft28),
    mkMetric('90-Day Flight Time', 'CAR 700.27(1)', w90.flightHours, CAR700.ft90),
    mkMetric('365-Day Flight Time', 'CAR 700.27(1)', w365.flightHours, CAR700.ft365),
  ];

  return {
    referenceDate: refDate.toISOString().slice(0, 10),
    work7Option,
    metrics,
    consecWocl,
    woclStatus: consecWocl >= CAR700.maxConsecWoclFdp ? 'WARNING' : 'OK',
    operatorsBridged: w365.operators,
    reserveCredit365: w365.reserveCreditHours,
  };
}
