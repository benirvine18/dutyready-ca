import {
  calculateDailyDuty,
  calculateRollingLimits,
  getDefaultRollingLimits,
  hoursToHm,
  parseTimeToMin,
  minToTime,
} from './src/engine/cars700.js';
import {
  calculateMedevacDaily,
  calculateMedevacRolling,
  NORTHERN_EXEMPTION_LIMITS,
} from './src/engine/medevac.js';
import {
  AIRPORTS,
  lookupAirport,
  analyzeRoute,
} from './src/engine/airports.js';
import {
  DEFAULT_PREFS,
  normalizePrefs,
  formatDuration,
} from './src/engine/prefs.js';
import {
  DEFAULT_OVERLAY,
  applyDailyOverlay,
  applyRollingOverlay,
} from './src/engine/overlay.js';
import {
  parseIcs,
  parsePresetCsv,
  dedupeEntries,
  generateAlertIcs,
} from './src/engine/importers.js';
import {
  calculateTl2Summary,
  tl2ToCsv,
} from './src/engine/tl2.js';

const STORAGE_KEYS = {
  logs: 'dutyready_logs_v1',
  overlay: 'dutyready_overlay_v1',
  prefs: 'dutyready_prefs_v2',
  timer: 'dutyready_timer_v2',
  crTimer: 'dutyready_crtimer_v2',
};

const $ = (id) => document.getElementById(id);

let state = {
  logs: loadJson(STORAGE_KEYS.logs, []),
  overlay: { ...DEFAULT_OVERLAY, ...loadJson(STORAGE_KEYS.overlay, {}) },
  prefs: normalizePrefs(loadJson(STORAGE_KEYS.prefs, DEFAULT_PREFS)),
  timer: loadJson(STORAGE_KEYS.timer, null),
  crTimer: loadJson(STORAGE_KEYS.crTimer, null),
  lastDaily: null,
  lastRoute: null,
  wakeLock: null,
  notified: { min60: false, min30: false, end: false },
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function saveJson(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

function fmtH(hours) {
  return formatDuration(hours, state.prefs.durationFormat);
}

// --- Service Worker & iOS Install Banner ---
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
function updateOnlineBadge() {
  const b = $('offlineBadge');
  if (!b) return;
  b.textContent = navigator.onLine ? 'Offline Ready' : 'Offline Mode';
  b.className = `badge ${navigator.onLine ? 'ok' : 'warn'}`;
}
window.addEventListener('online', updateOnlineBadge);
window.addEventListener('offline', updateOnlineBadge);
updateOnlineBadge();

const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (isIos && !isStandalone && $('iosInstallBanner')) {
  $('iosInstallBanner').style.display = 'block';
}

// --- Tabs ---
function switchTab(name) {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
}
document.querySelectorAll('.tabs button').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// --- Theme & Prefs ---
function applyPrefsToUi() {
  document.body.dataset.theme = state.prefs.theme || 'dark';
  $('pSubpart').value = state.prefs.defaultSubpart;
  $('pHomeIcao').value = state.prefs.homeBaseIcao;
  $('pTheme').value = state.prefs.theme;
  $('pDurFmt').value = state.prefs.durationFormat;
  $('pPostFlight').value = state.prefs.defaultPostFlightMin;
  $('pProv').value = state.prefs.province;
  $('pSpIfr').checked = !!state.prefs.singlePilotIfr;
  $('pMedOnCall').checked = !!state.prefs.medevacOnCall;
  $('pNorthEx').checked = !!state.prefs.northernExemption;
  $('tl2Prov').value = state.prefs.province;
  $('tl2Fx').value = state.prefs.usdToCadRate;
}

function hydrateDefaultsFromPrefs() {
  $('dSubpart').value = state.prefs.defaultSubpart;
  $('dPostFlight').value = state.prefs.defaultPostFlightMin;
  const today = new Date().toISOString().slice(0, 10);
  $('rRefDate').value = today;
  $('mDate').value = today;
}

// --- TAB 1: DAILY CALCULATOR (Standard + Medevac) ---
function syncSubpartFields() {
  const isMed = $('dSubpart').value === 'medevac';
  $('medevacFields').style.display = isMed ? 'block' : 'none';
  $('fBand').style.display = isMed ? 'none' : 'flex';
  $('fLocation').style.display = isMed ? 'none' : 'flex';
  $('fRapStart').style.display = isMed ? 'none' : 'flex';
  $('fBreakWocl').style.display = isMed ? 'none' : 'flex';
}

function runDaily() {
  syncSubpartFields();
  const subpart = $('dSubpart').value;
  const reportTime = $('dReport').value || '07:00';
  const sectors = Number($('dSectors').value) || 1;
  const tz = Number($('dTz').value) || 0;
  const postFlight = Number($('dPostFlight').value) || 15;
  const splitBreak = Number($('dSplitBreak').value) || 0;
  const suitAcc = $('dSuitAcc').checked;

  let res;
  if (subpart === 'medevac') {
    const med = calculateMedevacDaily({
      reportTime,
      sectors,
      splitBreakMin: splitBreak,
      suitableAccommodation: suitAcc,
      restTravelMin: Number($('mTravelMin').value) || 0,
      postFlightMin: postFlight,
      postFdpPositioningExcessMin: Number($('mPosMin').value) || 0,
      augmentedCrew: $('mAugmented').value,
      timeZonesCrossed: tz,
      inNorthernDomesticAirspace: $('mNda').checked,
      uocExtensionHours: Number($('mUocHrs').value) || 0,
      delayedReportHours: Number($('mDelayHrs').value) || 0,
      isReserveCallout: $('mReserveNight').checked,
      reserveProtectedRest: !$('mReserveNight').checked,
    });
    res = {
      subpart: 'medevac',
      maxFdpHours: med.maxFdpHours,
      fdpEndTime: med.fdpEndTime,
      releaseTime: med.releaseTime,
      minRestHours: med.minRestHours,
      earliestNextReport: med.earliestNextReport,
      governing: 'CARs 700 Div IV Medevac',
      woclStatus: $('mReserveNight').checked ? 'Night Reserve (700.134)' : 'Medevac Div IV',
      woclWarn: $('mReserveNight').checked,
      citations: med.citations,
      rapWarning: med.warnings.join(' · '),
    };
  } else {
    const base = calculateDailyDuty({
      subpart,
      reportTime,
      sectors,
      avgDurationBand: $('dBand').value,
      restLocation: $('dLocation').value,
      timeZonesCrossed: tz,
      postFlightMin: postFlight,
      splitBreakMin: splitBreak,
      suitableAccommodation: suitAcc,
      breakInWocl: $('dBreakWocl').checked,
      rapStartTime: $('dRapStart').value || null,
    });
    const merged = applyDailyOverlay(base, state.overlay, $('dLocation').value);
    res = {
      subpart,
      maxFdpHours: merged.maxFdpHours,
      fdpEndTime: merged.fdpEndTime,
      releaseTime: merged.releaseTime,
      minRestHours: merged.minRestHours,
      earliestNextReport: merged.earliestNextReport,
      governing: merged.governing || 'CARs Base',
      woclStatus: base.woclOverlap ? 'WOCL Encroachment' : 'No WOCL',
      woclWarn: !!base.woclOverlap,
      citations: merged.citations || base.citations,
      rapWarning: base.rapWarning || '',
    };
  }

  state.lastDaily = { ...res, reportTime };

  $('overlayActiveTag').textContent = state.overlay.enabled ? `Overlay: ${state.overlay.name || 'Custom CBA'}` : 'CARs Base Only';
  $('kMaxFdp').textContent = fmtH(res.maxFdpHours);
  $('kGov').textContent = res.governing;
  $('kFdpEnd').textContent = res.fdpEndTime;
  $('kRelease').textContent = `Release ${res.releaseTime}`;
  $('kMinRest').textContent = fmtH(res.minRestHours);
  $('kRestCit').textContent = subpart === 'medevac' ? 'CAR 700.116 / .118 / .133' : 'CAR 700.40 / .42';
  $('kNextReport').textContent = res.earliestNextReport;

  $('woclBadge').textContent = res.woclStatus;
  $('woclBadge').className = `badge ${res.woclWarn ? 'warn' : 'ok'}`;

  if (res.rapWarning) {
    $('rapAlert').style.display = 'block';
    $('rapAlert').textContent = res.rapWarning;
  } else {
    $('rapAlert').style.display = 'none';
  }

  if (state.prefs.northernExemption) {
    $('northernExemptionBanner').style.display = 'block';
    $('northernExemptionBanner').innerHTML = `<strong>TC Dec 15, 2026 Northern/Remote Exemption Reference:</strong> ${NORTHERN_EXEMPTION_LIMITS.maxFdpHours}h FDP · ${NORTHERN_EXEMPTION_LIMITS.duty7d}h/7d · ${NORTHERN_EXEMPTION_LIMITS.duty28d}h/28d. <em>${NORTHERN_EXEMPTION_LIMITS.note}</em>`;
  } else {
    $('northernExemptionBanner').style.display = 'none';
  }

  $('dCitations').innerHTML = res.citations.map((c) => `<li>${escapeHtml(c)}</li>`).join('');
}

['dSubpart', 'dReport', 'dSectors', 'dBand', 'dLocation', 'dTz', 'dPostFlight', 'dSplitBreak', 'dRapStart', 'dSuitAcc', 'dBreakWocl',
 'mTravelMin', 'mAugmented', 'mDelayHrs', 'mUocHrs', 'mPosMin', 'mReserveNight', 'mNda'].forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('input', runDaily);
  if (el) el.addEventListener('change', runDaily);
});

$('btnCopyCard').addEventListener('click', async () => {
  if (!state.lastDaily) return;
  const r = state.lastDaily;
  const text = `DutyReady CA (${r.subpart.toUpperCase()}) | Report ${r.reportTime} | Max FDP ${fmtH(r.maxFdpHours)} (End ${r.fdpEndTime}) | Release ${r.releaseTime} | Min Rest ${fmtH(r.minRestHours)} | Next Report ${r.earliestNextReport}`;
  try {
    await navigator.clipboard.writeText(text);
    $('btnCopyCard').textContent = 'Copied!';
    setTimeout(() => { $('btnCopyCard').textContent = 'Copy Legality Card'; }, 1500);
  } catch { alert(text); }
});

// --- TAB 2: LIVE TIMERS & OFFLINE .ICS ALERTS ---
function startFdpTimerNow() {
  if (!state.lastDaily) runDaily();
  const now = Date.now();
  const fdpMs = Math.round(state.lastDaily.maxFdpHours * 3600 * 1000);
  const restMs = Math.round(state.lastDaily.minRestHours * 3600 * 1000);
  state.timer = {
    mode: 'fdp',
    subpart: state.lastDaily.subpart,
    startTs: now,
    endTs: now + fdpMs,
    uocHours: 0,
    minRestMs: restMs,
  };
  state.notified = { min60: false, min30: false, end: false };
  saveJson(STORAGE_KEYS.timer, state.timer);
  tickTimers();
}

$('btnStartTimerFromDaily').addEventListener('click', () => {
  startFdpTimerNow();
  switchTab('timers');
});
$('btnStartFdpNow').addEventListener('click', startFdpTimerNow);

$('btnEnterUoc').addEventListener('click', () => {
  if (!state.timer || state.timer.mode !== 'fdp') {
    startFdpTimerNow();
  }
  const addHrs = state.timer.subpart === 'medevac' ? 3 : 2;
  if (state.timer.uocHours > 0) return;
  state.timer.uocHours = addHrs;
  state.timer.endTs += addHrs * 3600 * 1000;
  saveJson(STORAGE_KEYS.timer, state.timer);
  tickTimers();
});

$('btnStartRestNow').addEventListener('click', () => {
  const restHrs = state.lastDaily ? state.lastDaily.minRestHours : 10;
  const now = Date.now();
  state.timer = {
    mode: 'rest',
    subpart: state.lastDaily ? state.lastDaily.subpart : '705',
    startTs: now,
    endTs: now + Math.round(restHrs * 3600 * 1000),
    uocHours: 0,
  };
  saveJson(STORAGE_KEYS.timer, state.timer);
  tickTimers();
});

$('btnStopTimer').addEventListener('click', () => {
  state.timer = null;
  saveJson(STORAGE_KEYS.timer, null);
  tickTimers();
});

$('btnWakeLock').addEventListener('click', async () => {
  if (state.wakeLock) {
    try { await state.wakeLock.release(); } catch {}
    state.wakeLock = null;
    $('btnWakeLock').textContent = 'Keep Screen Awake: OFF';
    return;
  }
  if ('wakeLock' in navigator) {
    try {
      state.wakeLock = await navigator.wakeLock.request('screen');
      $('btnWakeLock').textContent = 'Keep Screen Awake: ON';
      state.wakeLock.addEventListener('release', () => {
        state.wakeLock = null;
        $('btnWakeLock').textContent = 'Keep Screen Awake: OFF';
      });
    } catch {
      $('notifStatus').textContent = 'Wake Lock unavailable on this browser/mode.';
    }
  } else {
    $('notifStatus').textContent = 'Screen Wake Lock is not supported on this browser.';
  }
});

$('btnEnableNotif').addEventListener('click', async () => {
  if (!('Notification' in window)) {
    $('notifStatus').textContent = 'Browser notifications unavailable — use Export Offline Alarm (.ics) instead.';
    return;
  }
  const perm = await Notification.requestPermission();
  $('notifStatus').textContent = perm === 'granted'
    ? 'Foreground browser alerts enabled (-60m, -30m, and hard limit).'
    : 'Notification permission denied — use Export Offline Alarm (.ics) for guaranteed iPhone/iPad alerts.';
});

$('btnExportAlarmIcs').addEventListener('click', () => {
  const endDate = state.timer ? new Date(state.timer.endTs) : new Date(Date.now() + 10 * 3600 * 1000);
  const label = state.timer && state.timer.mode === 'rest'
    ? 'DutyReady CA — Rest Complete / Earliest Legal Report'
    : 'DutyReady CA — Max FDP Hard Limit';
  const ics = generateAlertIcs({
    title: label,
    endDate,
    description: `Generated offline by DutyReady CA (${(state.lastDaily?.subpart || '705').toUpperCase()}).`,
  });
  downloadFile('dutyready-alert.ics', ics, 'text/calendar;charset=utf-8');
});

// Controlled Rest Timer (45m + 15m recovery)
$('btnStartCr').addEventListener('click', () => {
  state.crTimer = { startTs: Date.now() };
  saveJson(STORAGE_KEYS.crTimer, state.crTimer);
  tickTimers();
});
$('btnStopCr').addEventListener('click', () => {
  state.crTimer = null;
  saveJson(STORAGE_KEYS.crTimer, null);
  tickTimers();
});

function formatCountdown(ms) {
  const neg = ms < 0;
  const abs = Math.abs(Math.floor(ms / 1000));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const str = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return neg ? `-${str}` : str;
}

function fireNotif(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body }); } catch {}
  }
}

function tickTimers() {
  const now = Date.now();
  if (!state.timer) {
    $('timerClock').textContent = '00:00:00';
    $('timerClock').className = 'timer-clock ok';
    $('timerStatusBadge').textContent = 'Standby';
    $('timerStatusBadge').className = 'badge';
    $('timerModeLabel').textContent = 'No active duty timer — tap Start FDP Now or launch from Daily Calc';
    $('timerMeta').textContent = 'Timestamp-anchored (zero iOS Safari drift)';
  } else {
    const rem = state.timer.endTs - now;
    $('timerClock').textContent = formatCountdown(rem);
    const endStr = new Date(state.timer.endTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    if (state.timer.mode === 'rest') {
      $('timerModeLabel').textContent = 'Minimum Legal Rest Countdown';
      $('timerMeta').textContent = `Earliest Legal Report: ${endStr}`;
      $('timerStatusBadge').textContent = rem <= 0 ? 'Rest Complete' : 'In Rest';
      $('timerStatusBadge').className = `badge ${rem <= 0 ? 'ok' : ''}`;
      $('timerClock').className = `timer-clock ${rem <= 0 ? 'ok' : 'warn'}`;
    } else {
      $('timerModeLabel').textContent = state.timer.uocHours > 0
        ? `ACTIVE FDP — UOC +${state.timer.uocHours}h EXTENSION`
        : 'Active Flight Duty Period Countdown';
      $('timerMeta').textContent = `Hard FDP End: ${endStr} (${state.timer.subpart.toUpperCase()})`;
      let cls = 'ok';
      if (state.timer.uocHours > 0) cls = 'uoc';
      else if (rem <= 30 * 60 * 1000) cls = 'danger';
      else if (rem <= 90 * 60 * 1000) cls = 'warn';
      $('timerClock').className = `timer-clock ${cls}`;
      $('timerStatusBadge').textContent = state.timer.uocHours > 0 ? `UOC +${state.timer.uocHours}h` : (rem <= 0 ? 'EXCEEDED' : 'Active FDP');
      $('timerStatusBadge').className = `badge ${cls === 'ok' ? 'ok' : cls === 'warn' ? 'warn' : 'danger'}`;

      if (rem <= 60 * 60 * 1000 && rem > 30 * 60 * 1000 && !state.notified.min60) {
        state.notified.min60 = true;
        fireNotif('DutyReady CA: 60 min FDP remaining', `Hard FDP end at ${endStr}`);
      }
      if (rem <= 30 * 60 * 1000 && rem > 0 && !state.notified.min30) {
        state.notified.min30 = true;
        fireNotif('DutyReady CA: 30 min FDP remaining', `Hard FDP end at ${endStr}`);
      }
      if (rem <= 0 && !state.notified.end) {
        state.notified.end = true;
        fireNotif('DutyReady CA: Max FDP Reached', 'Consider UOC or release from duty.');
      }
    }
  }

  // Controlled Rest 45m + 15m recovery
  if (!state.crTimer) {
    $('crClock').textContent = '45:00';
    $('crClock').className = 'timer-clock ok';
    $('crBadge').textContent = 'Ready';
    $('crStageLabel').textContent = '45m Cruise Rest + 15m Recovery Buffer';
  } else {
    const elapsedSec = Math.floor((now - state.crTimer.startTs) / 1000);
    if (elapsedSec < 45 * 60) {
      const rem = 45 * 60 - elapsedSec;
      $('crClock').textContent = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
      $('crClock').className = 'timer-clock ok';
      $('crBadge').textContent = 'In Controlled Rest';
      $('crStageLabel').textContent = 'Stage 1/2: Cruise Controlled Rest (45 min max)';
    } else if (elapsedSec < 60 * 60) {
      const rem = 60 * 60 - elapsedSec;
      $('crClock').textContent = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
      $('crClock').className = 'timer-clock warn';
      $('crBadge').textContent = 'Recovery Buffer';
      $('crStageLabel').textContent = 'Stage 2/2: Mandatory 15-min Recovery Buffer (no flight duties)';
    } else {
      $('crClock').textContent = '00:00';
      $('crClock').className = 'timer-clock ok';
      $('crBadge').textContent = 'Fit for Duties';
      $('crStageLabel').textContent = 'Controlled Rest + 15-min Recovery Complete';
    }
  }
}
setInterval(tickTimers, 1000);

// --- TAB 3: ROLLING LIMITS (Standard + Medevac) ---
function renderRolling() {
  const refDate = $('rRefDate').value || new Date().toISOString().slice(0, 10);
  const regime = $('rRegime').value;
  const opt = $('rOption').value;
  $('rollingCountBadge').textContent = `${state.logs.length} entries`;

  const alertsEl = $('rollingAlerts');
  const gaugesEl = $('rollingGauges');
  alertsEl.innerHTML = '';

  if (regime === 'medevac') {
    const medRes = calculateMedevacRolling(state.logs, {
      referenceDate: refDate,
      category: opt === 'option2' ? '703' : '704_705',
      onCall: state.prefs.medevacOnCall,
    });
    if (medRes.alerts.length) {
      alertsEl.innerHTML = medRes.alerts.map((a) => `<div class="alert warn">${escapeHtml(a)}</div>`).join('');
    }
    const items = [
      { label: '7-Day Flight (700.103)', used: medRes.totals.flight7d, max: medRes.limits.flight7d },
      { label: '30-Day Flight (700.103)', used: medRes.totals.flight30d, max: medRes.limits.flight30d },
      { label: '90-Day Flight (700.103)', used: medRes.totals.flight90d, max: medRes.limits.flight90d },
      { label: '365-Day Flight (700.103)', used: medRes.totals.flight365d, max: medRes.limits.flight365d },
      { label: '30-Day Rest Days (700.119)', used: medRes.restDaysIn30d, max: 3, unit: 'days', inverse: true },
      { label: 'Consecutive >12h FDPs (700.120)', used: medRes.consecutiveOver12h, max: 3, unit: 'days' },
    ];
    gaugesEl.innerHTML = items.map(renderGaugeHtml).join('');
  } else {
    const baseLimits = getDefaultRollingLimits(opt);
    const limits = applyRollingOverlay(baseLimits, state.overlay);
    const res = calculateRollingLimits(state.logs, { referenceDate: refDate, dutyOption: opt, limits });
    const items = [
      { label: '28-Day Flight (700.27)', used: res.flight28d, max: limits.flight28d },
      { label: '90-Day Flight (700.27)', used: res.flight90d, max: limits.flight90d },
      { label: '365-Day Flight (700.27)', used: res.flight365d, max: limits.flight365d },
      { label: '7-Day Duty (700.29)', used: res.duty7d, max: limits.duty7d },
      { label: '28-Day Duty (700.29)', used: res.duty28d, max: limits.duty28d },
      { label: '365-Day Duty (700.29)', used: res.duty365d, max: limits.duty365d },
    ];
    if (state.prefs.northernExemption) {
      alertsEl.innerHTML = `<div class="exemption-banner"><strong>TC Dec 15, 2026 Northern Exemption Comparison:</strong> 7d Duty ${res.duty7d.toFixed(1)} / ${NORTHERN_EXEMPTION_LIMITS.duty7d}h · 28d Duty ${res.duty28d.toFixed(1)} / ${NORTHERN_EXEMPTION_LIMITS.duty28d}h</div>`;
    }
    gaugesEl.innerHTML = items.map(renderGaugeHtml).join('');
  }

  renderLogTable();
  renderTl2();
}

function renderGaugeHtml({ label, used, max, unit = 'h', inverse = false }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  let cls = 'ok';
  if (inverse) cls = used >= max ? 'ok' : 'warn';
  else if (pct >= 95) cls = 'danger';
  else if (pct >= 80) cls = 'warn';
  const uText = unit === 'h' ? `${Number(used).toFixed(1)}h / ${max}h` : `${used} / ${max} ${unit}`;
  return `
    <div class="gauge">
      <div class="g-head"><span>${escapeHtml(label)}</span><strong>${uText}</strong></div>
      <div class="g-bar"><div class="g-fill ${cls}" style="width:${pct}%"></div></div>
    </div>`;
}

function renderLogTable() {
  const wrap = $('logTableWrap');
  if (!state.logs.length) {
    wrap.innerHTML = '<p class="muted">No entries yet. Add one above, load the sample log, or import an .ics / ForeFlight / LogTen CSV.</p>';
    return;
  }
  const rows = [...state.logs].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 40);
  wrap.innerHTML = `
    <table>
      <thead><tr><th>Date</th><th>Operator</th><th>Subpart</th><th>Flt</th><th>Duty</th><th>Away</th><th>Reg</th><th>Route / Notes</th><th></th></tr></thead>
      <tbody>
        ${rows.map((r, i) => `<tr>
          <td>${escapeHtml(r.date || '')}</td>
          <td>${escapeHtml(r.operator || '—')}</td>
          <td>${escapeHtml(String(r.subpart || '705'))}</td>
          <td>${Number(r.flightHours || 0).toFixed(1)}h</td>
          <td>${Number(r.dutyHours || 0).toFixed(1)}h</td>
          <td>${Number(r.awayHours || 0).toFixed(1)}h</td>
          <td>${escapeHtml(r.region || 'CA')}</td>
          <td>${escapeHtml(r.notes || '')}</td>
          <td><button class="chip" data-del="${i}">×</button></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
  wrap.querySelectorAll('[data-del]').forEach((b) => {
    b.addEventListener('click', () => {
      const sorted = [...state.logs].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const target = sorted[Number(b.dataset.del)];
      state.logs = state.logs.filter((x) => x !== target);
      saveJson(STORAGE_KEYS.logs, state.logs);
      renderRolling();
    });
  });
}

['rRefDate', 'rRegime', 'rOption'].forEach((id) => $(id).addEventListener('change', renderRolling));

$('btnAddEntry').addEventListener('click', () => {
  const entry = {
    date: $('mDate').value || new Date().toISOString().slice(0, 10),
    operator: $('mOp').value.trim() || 'Primary Operator',
    subpart: $('mSubpart').value,
    flightHours: Number($('mFlight').value) || 0,
    dutyHours: Number($('mDuty').value) || 0,
    awayHours: Number($('mAway').value) || 0,
    region: $('mRegion').value,
    perDiemReceived: Number($('mPerDiem').value) || 0,
    notes: $('mNotes').value.trim(),
  };
  state.logs.push(entry);
  saveJson(STORAGE_KEYS.logs, state.logs);
  renderRolling();
});

$('btnLoadDemo').addEventListener('click', () => {
  const base = new Date();
  const demo = [
    { offset: 0, op: 'Regional Airline', sub: '705', flt: 5.2, duty: 10.4, away: 24, reg: 'US', pd: 60, notes: 'CYUL-CYYZ-KORD' },
    { offset: 1, op: 'Regional Airline', sub: '705', flt: 4.8, duty: 9.6, away: 24, reg: 'CA', pd: 55, notes: 'KORD-CYYZ-CYUL' },
    { offset: 3, op: 'Northern Medevac', sub: 'medevac', flt: 6.1, duty: 12.6, away: 14, reg: 'CA', pd: 40, notes: 'CYQT-CYXL-CYRL' },
    { offset: 4, op: 'Northern Medevac', sub: 'medevac', flt: 5.4, duty: 12.4, away: 13, reg: 'CA', pd: 40, notes: 'CYQT-CYPL-CYQT' },
    { offset: 5, op: 'Charter 704', sub: '704', flt: 4.0, duty: 8.5, away: 12, reg: 'CA', pd: 0, notes: 'CYUL-CYQB-CYUL' },
  ].map((d) => {
    const dt = new Date(base.getTime() - d.offset * 86400000).toISOString().slice(0, 10);
    return { date: dt, operator: d.op, subpart: d.sub, flightHours: d.flt, dutyHours: d.duty, awayHours: d.away, region: d.reg, perDiemReceived: d.pd, notes: d.notes };
  });
  const merged = dedupeEntries(state.logs, demo);
  state.logs = merged.merged;
  saveJson(STORAGE_KEYS.logs, state.logs);
  renderRolling();
});

$('btnClearLogs').addEventListener('click', () => {
  if (!confirm('Clear all locally stored duty logs?')) return;
  state.logs = [];
  saveJson(STORAGE_KEYS.logs, []);
  renderRolling();
});

// --- TAB 4: 100% OFFLINE NORTH AMERICAN SVG ROUTE MAP ---
function projectLonLat(lon, lat) {
  // Simple equirectangular projection tuned for North America (-142..-50 lon, 24..72 lat)
  const x = ((lon - (-142)) / (92)) * 800;
  const y = ((72 - lat) / 48) * 420;
  return [Math.max(16, Math.min(784, x)), Math.max(16, Math.min(404, y))];
}

function renderRouteMap() {
  const raw = $('mapRouteInput').value || 'CYUL-CYYZ-KORD-CYUL';
  const analysis = analyzeRoute(raw);
  state.lastRoute = analysis;

  $('mKpiSectors').textContent = String(analysis.sectors);
  $('mKpiNm').textContent = `${analysis.totalNm.toLocaleString()} NM`;
  $('mKpiTz').textContent = `${analysis.maxTzDiff}h`;
  $('mKpiRegion').textContent = analysis.touchesUs ? 'US$23 (TL2)' : (analysis.hasNda ? 'NDA · CA$23' : 'CA$23 (TL2)');
  $('mapTl2Badge').textContent = analysis.touchesUs ? 'Transborder US$23' : 'Domestic CA$23';
  $('mapTl2Badge').className = `badge ${analysis.touchesUs ? 'warn' : 'ok'}`;

  const notes = [];
  if (analysis.triggers700_42) notes.push('CAR 700.42: ≥4 time zones crossed — extra acclimatization / rest rules apply.');
  if (analysis.hasNda) notes.push('CAR 700.132: Route enters Northern Domestic Airspace (≥60°N) — Medevac >4 TZ rest cap exempt.');
  if (analysis.touchesUs) notes.push('CRA TL2: U.S. stop detected — eligible for US$23/meal transborder rate (converted at BoC FX).');
  if (analysis.unknown.length) notes.push(`Unrecognized codes skipped: ${analysis.unknown.join(', ')}`);
  if (!notes.length) notes.push('Standard domestic pairing (<4 time zones crossed).');
  $('mapRuleNote').textContent = notes.join(' ');

  // Build 100% offline SVG map with TZ bands, 60°N NDA line, all DB dots, and great-circle arcs
  const ndaY = projectLonLat(-100, 60)[1];
  const tzBands = [-120, -105, -90, -75, -60].map((lon) => {
    const x = projectLonLat(lon, 45)[0];
    return `<line x1="${x}" y1="0" x2="${x}" y2="420" stroke="#1e293b" stroke-dasharray="4 4" stroke-width="1"/>`;
  }).join('');

  const bgDots = AIRPORTS.map((a) => {
    const [x, y] = projectLonLat(a.lon, a.lat);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2" fill="${a.country === 'US' ? '#334155' : '#1e3a5f'}" />`;
  }).join('');

  const arcs = analysis.legs.map((leg) => {
    const [x1, y1] = projectLonLat(leg.from.lon, leg.from.lat);
    const [x2, y2] = projectLonLat(leg.to.lon, leg.to.lat);
    const mx = (x1 + x2) / 2;
    const my = Math.min(y1, y2) - Math.min(45, Math.hypot(x2 - x1, y2 - y1) * 0.16);
    return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round"/>`;
  }).join('');

  const pins = analysis.airports.map((a) => {
    const [x, y] = projectLonLat(a.lon, a.lat);
    const fill = a.country === 'US' ? '#f59e0b' : (a.nda ? '#a855f7' : '#22c55e');
    return `<g>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="${fill}" stroke="#060b16" stroke-width="2"/>
      <text x="${(x + 8).toFixed(1)}" y="${(y - 6).toFixed(1)}" fill="#f8fafc" font-size="11" font-weight="700">${a.icao}</text>
    </g>`;
  }).join('');

  $('mapSvgWrap').innerHTML = `
    <svg viewBox="0 0 800 420" role="img" aria-label="Offline North American Route Map">
      <rect width="800" height="420" fill="#060b16"/>
      ${tzBands}
      <line x1="0" y1="${ndaY.toFixed(1)}" x2="800" y2="${ndaY.toFixed(1)}" stroke="#a855f7" stroke-dasharray="6 4" stroke-width="1.2" opacity="0.7"/>
      <text x="12" y="${(ndaY - 5).toFixed(1)}" fill="#c084fc" font-size="10">60°N Northern Domestic Airspace (CAR 700.132)</text>
      <text x="12" y="406" fill="#64748b" font-size="10">Offline Airport DB (${AIRPORTS.length} North American airports · Green=CA · Purple=NDA · Amber=US)</text>
      ${bgDots}
      ${arcs}
      ${pins}
    </svg>`;

  if (analysis.legs.length) {
    $('mapLegTable').innerHTML = `
      <table>
        <thead><tr><th>Leg</th><th>Cities</th><th>Distance</th><th>TZ Delta</th><th>TL2 Rate</th></tr></thead>
        <tbody>
          ${analysis.legs.map((l) => `<tr>
            <td><strong>${l.from.icao} → ${l.to.icao}</strong></td>
            <td>${escapeHtml(l.from.name)} → ${escapeHtml(l.to.name)}</td>
            <td>${l.nm} NM</td>
            <td>${l.tzDiff}h</td>
            <td>${l.region === 'US' ? 'US$23' : 'CA$23'}</td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  } else {
    $('mapLegTable').innerHTML = '';
  }
}

$('btnAnalyzeRoute').addEventListener('click', renderRouteMap);
$('mapRouteInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') renderRouteMap(); });
document.querySelectorAll('[data-route]').forEach((c) => {
  c.addEventListener('click', () => {
    $('mapRouteInput').value = c.dataset.route;
    renderRouteMap();
  });
});
$('btnPushRouteDaily').addEventListener('click', () => {
  if (!state.lastRoute) renderRouteMap();
  $('dSectors').value = Math.max(1, state.lastRoute.sectors);
  $('dTz').value = Math.round(state.lastRoute.maxTzDiff);
  if (state.lastRoute.hasNda) $('mNda').checked = true;
  runDaily();
  switchTab('daily');
});

// --- TAB 5: SMART IMPORT & CRA FORM TL2 ---
function handleImported(entries, label) {
  const { merged, added, skipped } = dedupeEntries(state.logs, entries);
  state.logs = merged;
  saveJson(STORAGE_KEYS.logs, state.logs);
  $('importFeedback').textContent = `${label}: added ${added} new entries (${skipped} duplicates skipped).`;
  renderRolling();
}

$('fileIcs').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const parsed = parseIcs(text, { tzOffsetHours: state.prefs.homeBaseTzOffset || -5 });
  handleImported(parsed, `ICS (${file.name})`);
});

$('fileCsv').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const parsed = parsePresetCsv(text);
  handleImported(parsed.entries, `${parsed.format.toUpperCase()} CSV (${file.name})`);
});

$('btnPullSheets').addEventListener('click', async () => {
  const url = $('sheetsUrl').value.trim();
  if (!url) return;
  $('importFeedback').textContent = 'Fetching published Google Sheet CSV...';
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const text = await resp.text();
    const parsed = parsePresetCsv(text);
    handleImported(parsed.entries, `Google Sheets (${parsed.format})`);
  } catch (err) {
    $('importFeedback').textContent = `Could not fetch Google Sheet (${err.message}). Make sure the sheet is Published to Web as CSV.`;
  }
});

function renderTl2() {
  const year = Number($('tl2Year').value) || 2026;
  const fx = Number($('tl2Fx').value) || 1.37;
  const prov = $('tl2Prov').value || 'ON';
  const summary = calculateTl2Summary(state.logs, { taxYear: year, usdToCadRate: fx, province: prov });
  $('tl2Meals').textContent = String(summary.totalMeals);
  $('tl2Gross').textContent = `$${summary.grossCad.toFixed(2)}`;
  $('tl2PerDiem').textContent = `$${summary.totalPerDiemCad.toFixed(2)}`;
  $('tl2Net').textContent = `$${summary.deductibleLine22900Cad.toFixed(2)}`;
  const notices = [
    'Simplified method: CA$23/meal domestic, US$23/meal U.S. transborder (1 meal per 4h away, max 3/24h).',
    'Employer must complete and sign CRA Form TL2 Part 3.',
  ];
  if (prov === 'QC') notices.push('Quebec Resident: Revenu Québec Form TP-66-V is also required alongside federal TL2.');
  $('tl2Notices').innerHTML = `<strong>CRA TL2 Compliance Notes:</strong><ul>${notices.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`;
}
['tl2Year', 'tl2Fx', 'tl2Prov'].forEach((id) => $(id).addEventListener('change', renderTl2));

$('btnExportTl2').addEventListener('click', () => {
  const year = Number($('tl2Year').value) || 2026;
  const fx = Number($('tl2Fx').value) || 1.37;
  const prov = $('tl2Prov').value || 'ON';
  const summary = calculateTl2Summary(state.logs, { taxYear: year, usdToCadRate: fx, province: prov });
  const csv = tl2ToCsv(summary, { taxYear: year, province: prov });
  downloadFile(`dutyready-cra-tl2-${year}.csv`, csv, 'text/csv;charset=utf-8');
});

// --- TAB 6: OPTIONS & CBA OVERLAY ---
$('btnSavePrefs').addEventListener('click', () => {
  const icao = ($('pHomeIcao').value || 'CYUL').trim().toUpperCase();
  const ap = lookupAirport(icao);
  state.prefs = normalizePrefs({
    ...state.prefs,
    defaultSubpart: $('pSubpart').value,
    homeBaseIcao: icao,
    homeBaseTzOffset: ap ? ap.tz : state.prefs.homeBaseTzOffset,
    theme: $('pTheme').value,
    durationFormat: $('pDurFmt').value,
    defaultPostFlightMin: Number($('pPostFlight').value) || 15,
    province: $('pProv').value,
    singlePilotIfr: $('pSpIfr').checked,
    medevacOnCall: $('pMedOnCall').checked,
    northernExemption: $('pNorthEx').checked,
  });
  saveJson(STORAGE_KEYS.prefs, state.prefs);
  applyPrefsToUi();
  $('dSubpart').value = state.prefs.defaultSubpart;
  $('dPostFlight').value = state.prefs.defaultPostFlightMin;
  runDaily();
  renderRolling();
  $('btnSavePrefs').textContent = 'Saved!';
  setTimeout(() => { $('btnSavePrefs').textContent = 'Save Preferences'; }, 1400);
});

$('btnBackupJson').addEventListener('click', () => {
  const payload = JSON.stringify({ version: 2, prefs: state.prefs, overlay: state.overlay, logs: state.logs }, null, 2);
  downloadFile('dutyready-ca-backup.json', payload, 'application/json');
});

$('fileRestoreJson').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (Array.isArray(data.logs)) state.logs = data.logs;
    if (data.prefs) state.prefs = normalizePrefs(data.prefs);
    if (data.overlay) state.overlay = { ...DEFAULT_OVERLAY, ...data.overlay };
    saveJson(STORAGE_KEYS.logs, state.logs);
    saveJson(STORAGE_KEYS.prefs, state.prefs);
    saveJson(STORAGE_KEYS.overlay, state.overlay);
    applyPrefsToUi();
    hydrateOverlayUi();
    runDaily();
    renderRolling();
    alert('Backup restored!');
  } catch {
    alert('Invalid backup JSON file.');
  }
});

function hydrateOverlayUi() {
  $('oEnabled').checked = !!state.overlay.enabled;
  $('oName').value = state.overlay.name || '';
  $('oMaxFdp').value = state.overlay.maxFdpCapHours ?? '';
  $('oRestHome').value = state.overlay.minRestHomeHours ?? '';
  $('oRestAway').value = state.overlay.minRestAwayHours ?? '';
  $('oFlt28').value = state.overlay.flight28dCap ?? '';
  $('oDuty7').value = state.overlay.duty7dCap ?? '';
}

$('btnSaveOverlay').addEventListener('click', () => {
  const numOrNull = (v) => (v === '' || v === null ? null : Number(v));
  state.overlay = {
    enabled: $('oEnabled').checked,
    name: $('oName').value.trim() || 'Custom CBA',
    maxFdpCapHours: numOrNull($('oMaxFdp').value),
    minRestHomeHours: numOrNull($('oRestHome').value),
    minRestAwayHours: numOrNull($('oRestAway').value),
    flight28dCap: numOrNull($('oFlt28').value),
    duty7dCap: numOrNull($('oDuty7').value),
  };
  saveJson(STORAGE_KEYS.overlay, state.overlay);
  runDaily();
  renderRolling();
  $('btnSaveOverlay').textContent = 'Saved!';
  setTimeout(() => { $('btnSaveOverlay').textContent = 'Save CBA Overlay'; }, 1400);
});

$('btnResetOverlay').addEventListener('click', () => {
  state.overlay = { ...DEFAULT_OVERLAY };
  saveJson(STORAGE_KEYS.overlay, state.overlay);
  hydrateOverlayUi();
  runDaily();
  renderRolling();
});

function downloadFile(name, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// --- Boot ---
applyPrefsToUi();
hydrateDefaultsFromPrefs();
hydrateOverlayUi();
runDaily();
renderRolling();
renderRouteMap();
tickTimers();
