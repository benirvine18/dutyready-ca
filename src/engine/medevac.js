/**
 * DutyReady CA — CARs Subpart 700, Division IV (Medical Evacuation Flights)
 * Deterministic statutory engine: CARs 700.100–700.135 (SOR/96-433)
 * Plus opt-in TC Dec 15, 2026 Northern/Remote Ministerial Exemption reference mode.
 * Pure ES module, zero DOM dependencies.
 */

import { formatHours } from './cars700.js';

function parseClockToMin(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}
function formatClock(totalMin) {
  const dayOffset = Math.floor(totalMin / 1440);
  const norm = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  const base = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return dayOffset > 0 ? `${base} (+${dayOffset}d)` : base;
}

export const NORTHERN_EXEMPTION_LIMITS = {
  maxFdpHours: 14.0,
  duty7dHours: 70,
  duty28dHours: 210,
  citation: 'TC Ministerial Exemption (Dec 15, 2026 — Northern/Remote 18 Carriers)',
};

export const MEDEVAC_AUGMENTED_MAX = {
  none: { hours: 14.0, label: 'Standard 2-Pilot / Single-Pilot', citation: 'CAR 700.104' },
  observer: { hours: 15.0, label: 'Augmented +1 (Observer Seat)', citation: 'CAR 700.131(1)(a)' },
  class2: { hours: 17.0, label: 'Augmented +1 (Class 2 Rest Facility)', citation: 'CAR 700.131(1)(b)' },
  class1: { hours: 20.0, label: 'Augmented +1 (Class 1 Rest Facility)', citation: 'CAR 700.131(1)(c)' },
};

/**
 * Evaluate a single Division IV Medevac Flight Duty Period (CARs 700.104–700.135).
 */
export function evaluateMedevacDuty(input, overlay = null) {
  const {
    reportTime = '07:00',
    sectors = 2,
    postFlightMin = 15,
    restTravelMin = 30,          // Round-trip travel to/from rest facility (CAR 700.116)
    splitBreakMin = 0,           // Must be >= 240 min (4h) for CAR 700.118
    suitableAccommodation = true,
    augmentedClass = 'none',     // 'none' | 'observer' | 'class2' | 'class1'
    delayHours = 0,              // CAR 700.121 delayed reporting (>3h)
    uocExtensionHours = 0,       // CAR 700.133 up to +3.0h
    isReserveCallout = false,
    reserveProtectedRest = true, // CAR 700.134(1) 10h rest / 22:00-06:00 undisturbed
    calledNightWindow = false,   // Called between 22:00-06:00 without protected rest
    timeZonesCrossed = 0,
    isNorthernDomesticAirspace = false, // CAR 700.132 exempts NDA
    postFdpPositioningMin = 0,   // CAR 700.117 positioning beyond max FDP
  } = input;

  const origReportMin = parseClockToMin(reportTime);
  if (origReportMin === null) return { error: 'Invalid report time (expected HH:MM)' };

  const citations = [];
  let effectiveReportMin = origReportMin;

  // CAR 700.121 — Delayed Reporting (>3h notice before leaving rest facility)
  if (Number(delayHours) > 3) {
    effectiveReportMin = origReportMin + 180;
    citations.push(`CAR 700.121 — Delay >3h notified prior to leaving rest facility → FDP starts 3h after original report (${formatClock(effectiveReportMin)})`);
  }

  // Base FDP: CAR 700.104 flat 14h (no start-time table / no WOCL reduction)
  let baseFdp = 14.0;
  let governingSource = 'CAR 700.104 (Medevac)';
  citations.push('CAR 700.104 — Medevac flat 14.0h max FDP (no 700.28 start-time table or WOCL reduction)');

  // CAR 700.131 — Augmented Crew (+1 crew, max 3 flights)
  const aug = MEDEVAC_AUGMENTED_MAX[augmentedClass] || MEDEVAC_AUGMENTED_MAX.none;
  let augmentedApplied = false;
  if (augmentedClass !== 'none') {
    if (Number(sectors) <= 3) {
      baseFdp = aug.hours;
      governingSource = aug.citation;
      augmentedApplied = true;
      citations.push(`${aug.citation} — ${aug.label} (≤3 flights) → ${aug.hours.toFixed(1)}h max FDP; subsequent rest must be ≥ duty period`);
    } else {
      citations.push('CAR 700.131 — Augmented crew extension ineligible when scheduled for >3 flights');
    }
  }

  // CAR 700.134 — Medevac Reserve / On-Call penalty
  let reserveRestPenaltyFactor = 0;
  if (isReserveCallout && (!reserveProtectedRest || calledNightWindow)) {
    baseFdp = Math.min(baseFdp, 10.0);
    governingSource = 'CAR 700.134(3)';
    reserveRestPenaltyFactor = 0.5;
    citations.push('CAR 700.134(3) — Reserve callout 22:00–06:00 or without protected 10h rest → max FDP drops to 10.0h + subsequent rest increased by 50% of preceding FDP');
  } else if (isReserveCallout) {
    citations.push('CAR 700.134(1) — Protected 10h rest in 24h provided → standard 14.0h Medevac FDP applies');
  }

  // CAR 700.118 — Medevac Split Flight Duty (>= 4 consecutive hours uninterrupted in suitable accommodation)
  let splitExtHours = 0;
  if (Number(splitBreakMin) >= 240 && suitableAccommodation) {
    splitExtHours = Math.min(3.0, Number(((splitBreakMin / 60) * 0.5).toFixed(2)));
    citations.push(`CAR 700.118 — Split break ${splitBreakMin} min (≥4h suitable acc) → +${splitExtHours.toFixed(2)}h FDP (50%, max +3h); subsequent rest +${splitExtHours.toFixed(2)}h`);
  } else if (Number(splitBreakMin) > 0) {
    citations.push(`CAR 700.118 — Split break ${splitBreakMin} min requires ≥240 min (4h) uninterrupted in suitable accommodation`);
  }

  // CAR 700.133 — Unforeseen Operational Circumstances (flat +3h max PIC discretion)
  const uocExt = Math.max(0, Math.min(3.0, Number(uocExtensionHours) || 0));
  if (uocExt > 0) {
    citations.push(`CAR 700.133 — Medevac UOC PIC discretion +${uocExt.toFixed(1)}h (max +3.0h; notify operator, keep 24 mo; subsequent rest +${uocExt.toFixed(1)}h)`);
  }

  let effectiveMaxFdp = Number((baseFdp + splitExtHours + uocExt).toFixed(2));

  // Optional stricter CBA/Company Overlay
  if (overlay && overlay.enabled && Number.isFinite(overlay.maxFdpHours) && overlay.maxFdpHours < effectiveMaxFdp) {
    effectiveMaxFdp = overlay.maxFdpHours;
    governingSource = `Overlay: ${overlay.profileName || 'Custom'}`;
    citations.push(`Company/CBA Overlay (${overlay.profileName || 'Custom'}) — Stricter max FDP ${overlay.maxFdpHours}h governs`);
  }

  // CAR 700.116 — Minimum Rest: 10h + travel time to/from rest facility
  const travelHours = Math.max(0, Number(restTravelMin) || 0) / 60;
  let minRestHours = 10.0 + travelHours;
  citations.push(`CAR 700.116(1) — Minimum rest 10.0h + ${Math.round(restTravelMin)} min travel = ${formatHours(minRestHours)}`);

  // Add split-duty extension rest penalty (CAR 700.118(2))
  if (splitExtHours > 0) minRestHours += splitExtHours;

  // Add UOC extension rest penalty (CAR 700.133(2))
  if (uocExt > 0) minRestHours += uocExt;

  // Add Reserve night/unprotected rest penalty (CAR 700.134(3))
  if (reserveRestPenaltyFactor > 0) {
    const reserveAdd = Number((effectiveMaxFdp * reserveRestPenaltyFactor).toFixed(2));
    minRestHours += reserveAdd;
    citations.push(`CAR 700.134(3) — Reserve rest penalty +50% of FDP (+${formatHours(reserveAdd)})`);
  }

  // CAR 700.117 — Post-FDP Positioning exceeding max FDP (+50% of excess travel)
  if (Number(postFdpPositioningMin) > 0) {
    const posRestAdd = Number(((postFdpPositioningMin / 60) * 0.5).toFixed(2));
    minRestHours += posRestAdd;
    citations.push(`CAR 700.117 — Post-FDP positioning ${postFdpPositioningMin} min → additional rest +${formatHours(posRestAdd)} (50%)`);
  }

  // CAR 700.131 — Augmented crew rest >= duty period
  const totalDutyHours = effectiveMaxFdp + (Number(postFlightMin) || 0) / 60;
  if (augmentedApplied && minRestHours < totalDutyHours) {
    minRestHours = totalDutyHours;
    citations.push(`CAR 700.131(3) — Augmented crew subsequent rest must be ≥ duty period (${formatHours(totalDutyHours)})`);
  }

  // CAR 700.132 — Long-range (>4h TZ difference, exempts Northern Domestic Airspace)
  if (Number(timeZonesCrossed) > 4) {
    if (isNorthernDomesticAirspace) {
      citations.push('CAR 700.132(1) — >4 time zones crossed inside Northern Domestic Airspace (exempt from long-range cap)');
    } else {
      if (minRestHours < effectiveMaxFdp) minRestHours = effectiveMaxFdp;
      citations.push(`CAR 700.132(1) — >4 time zones crossed (non-NDA) → max 3 flights & subsequent rest ≥ FDP (${formatHours(effectiveMaxFdp)})`);
    }
  }

  if (overlay && overlay.enabled && Number.isFinite(overlay.minRestAwayHours) && overlay.minRestAwayHours > minRestHours) {
    minRestHours = overlay.minRestAwayHours;
    citations.push(`Company/CBA Overlay — Stricter min rest ${overlay.minRestAwayHours}h governs`);
  }

  minRestHours = Number(minRestHours.toFixed(2));
  const fdpEndMin = effectiveReportMin + Math.round(effectiveMaxFdp * 60);
  const dutyReleaseMin = fdpEndMin + (Number(postFlightMin) || 0);
  const earliestNextReportMin = dutyReleaseMin + Math.round(minRestHours * 60);

  return {
    subpart: 'medevac',
    reportTime: formatClock(effectiveReportMin),
    baseFdpHours: baseFdp,
    splitExtensionHours: splitExtHours,
    uocExtensionHours: uocExt,
    effectiveMaxFdpHours: effectiveMaxFdp,
    governingSource,
    maxFdpEndClock: formatClock(fdpEndMin),
    maxDutyReleaseClock: formatClock(dutyReleaseMin),
    postFlightMin: Number(postFlightMin) || 0,
    minRestHours,
    earliestNextReportClock: formatClock(earliestNextReportMin),
    woclInfringed: false, // CAR 700.104 has no WOCL mechanic
    rapWarning: (isReserveCallout && (!reserveProtectedRest || calledNightWindow))
      ? 'CAR 700.134(3): Night/unprotected reserve callout caps FDP at 10h and adds +50% FDP to next rest.'
      : null,
    citations,
  };
}

/**
 * Evaluate CARs Division IV Medevac rolling flight-time & off-duty limits (700.103, 700.119, 700.120).
 * Includes ALL flying across operators per CAR 700.103(2)(a).
 */
export function evaluateMedevacRolling(entries, referenceDateStr, options = {}) {
  const {
    aircraftCategory = '704_705_aeroplane', // '704_705_aeroplane' (40h/7d) | '703_or_heli' (60h/7d)
    onCall = false,                         // true -> 100h/30d, false -> 120h/30d
    singlePilotIfr = false,
  } = options;

  const refDate = new Date(`${referenceDateStr}T12:00:00Z`);
  const MS_DAY = 86400000;

  const sumFlight = (days) => {
    const startMs = refDate.getTime() - (days - 1) * MS_DAY;
    let flight = 0;
    for (const e of entries) {
      const dMs = new Date(`${e.date}T12:00:00Z`).getTime();
      if (dMs >= startMs && dMs <= refDate.getTime()) {
        flight += Number(e.flightHours || 0);
      }
    }
    return Number(flight.toFixed(2));
  };

  const max7d = aircraftCategory === '703_or_heli' ? 60 : 40;
  const max30d = onCall ? 100 : 120;

  const flt1 = sumFlight(1);
  const flt7 = sumFlight(7);
  const flt30 = sumFlight(30);
  const flt90 = sumFlight(90);
  const flt365 = sumFlight(365);

  const mk = (label, used, max, citation) => {
    const pct = max > 0 ? Math.round((used / max) * 100) : 0;
    return {
      label, used, max, remaining: Number(Math.max(0, max - used).toFixed(2)),
      pct, status: used > max ? 'EXCEEDED' : pct >= 85 ? 'WARNING' : 'OK', citation,
    };
  };

  const flightLimits = [
    mk(`7-Day Flight (${aircraftCategory === '703_or_heli' ? '703/Heli' : '704/705 Aeroplane'})`, flt7, max7d, 'CAR 700.103(1)(a)/(b)'),
    mk(`30-Day Flight (${onCall ? 'On-Call' : 'Scheduled'})`, flt30, max30d, 'CAR 700.103(1)(c)'),
    mk('90-Day Flight', flt90, 300, 'CAR 700.103(1)(d)'),
    mk('365-Day Flight', flt365, 1200, 'CAR 700.103(1)(e)'),
  ];
  if (singlePilotIfr) {
    flightLimits.unshift(mk('24-Hour Single-Pilot', flt1, 8, 'CAR 700.103(1)(f)'));
  }

  // CAR 700.120: Consecutive FDPs > 12h streak (breaks on day_off, <=12h FDP, or date gap >1 day)
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  let consecLongFdp = 0;
  let prevDateMs = null;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const e = sorted[i];
    const dMs = new Date(`${e.date}T12:00:00Z`).getTime();
    if (dMs > refDate.getTime()) continue;
    if (prevDateMs !== null && Math.round((prevDateMs - dMs) / MS_DAY) > 1) break;
    if (e.type === 'day_off') break;
    const fdp = Number(e.dutyHours || 0);
    if (fdp > 12) {
      consecLongFdp += 1;
      prevDateMs = dMs;
    } else {
      break;
    }
  }

  // CAR 700.119(1): Time free from duty check (36h/7d, OR 3 consec days/17d, OR 4 consec days/19d)
  const isDayOff = (dateStr) => {
    const match = entries.filter((e) => e.date === dateStr);
    if (match.length === 0) return true;
    return match.every((e) => e.type === 'day_off' || (Number(e.dutyHours || 0) === 0 && Number(e.flightHours || 0) === 0));
  };
  const maxConsecOffInWindow = (days) => {
    let best = 0, cur = 0;
    for (let i = days - 1; i >= 0; i--) {
      const ds = new Date(refDate.getTime() - i * MS_DAY).toISOString().slice(0, 10);
      if (isDayOff(ds)) { cur += 1; best = Math.max(best, cur); } else { cur = 0; }
    }
    return best;
  };
  const off7 = maxConsecOffInWindow(7);
  const off17 = maxConsecOffInWindow(17);
  const off19 = maxConsecOffInWindow(19);
  const offDutyCompliant = off7 >= 2 || off17 >= 3 || off19 >= 4; // 2 calendar days ~= >=36h

  // Mixed-regime detection
  const subparts = new Set(entries.map((e) => e.subpart).filter(Boolean));
  const mixedRegime = subparts.has('medevac') && ([...subparts].some((s) => ['703', '704', '705'].includes(s)));

  return {
    referenceDate: referenceDateStr,
    flightLimits,
    consecLongFdp,
    longFdpAlert: consecLongFdp >= 3
      ? {
          status: 'WARNING',
          message: `CAR 700.120: ${consecLongFdp} consecutive FDPs >12h — mandatory ≥24 consecutive hours free from flight duty required.`,
        }
      : null,
    offDuty700119: {
      compliant: offDutyCompliant,
      maxConsecOff7d: off7,
      maxConsecOff17d: off17,
      maxConsecOff19d: off19,
      citation: 'CAR 700.119(1)',
    },
    mixedRegime,
  };
}
