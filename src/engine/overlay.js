// DutyReady CA — User-Configurable Company / CBA Overlay Schema
// Zero proprietary airline data is bundled. Pilots optionally enter their own
// stricter company/CBA thresholds locally; the stricter of CARs 700 or Overlay governs.

export function createBlankOverlay() {
  return {
    enabled: false,
    profileName: '',
    maxDutyHours: null,
    maxDutyNightHours: null,
    nightStartMin: 23 * 60, // 23:00
    nightEndMin: 5 * 60,    // 05:00
    postFlightMin: 15,
    splitDeductMin: 45,
    restHomeHours: null,
    restAwayHours: null,
    perDiemCadPerHour: 0,
    perDiemUsdPerHour: 0,
  };
}

export function sanitizeOverlay(raw = {}) {
  const base = createBlankOverlay();
  const posNum = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const nonNeg = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  return {
    enabled: Boolean(raw.enabled),
    profileName: String(raw.profileName || '').trim().slice(0, 60),
    maxDutyHours: posNum(raw.maxDutyHours),
    maxDutyNightHours: posNum(raw.maxDutyNightHours),
    nightStartMin: nonNeg(raw.nightStartMin, base.nightStartMin),
    nightEndMin: nonNeg(raw.nightEndMin, base.nightEndMin),
    postFlightMin: nonNeg(raw.postFlightMin, base.postFlightMin),
    splitDeductMin: nonNeg(raw.splitDeductMin, base.splitDeductMin),
    restHomeHours: posNum(raw.restHomeHours),
    restAwayHours: posNum(raw.restAwayHours),
    perDiemCadPerHour: nonNeg(raw.perDiemCadPerHour, 0),
    perDiemUsdPerHour: nonNeg(raw.perDiemUsdPerHour, 0),
  };
}
