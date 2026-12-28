/**
 * DutyReady CA — Pilot Preferences & Data Backup/Restore Schema
 */

export const DEFAULT_PREFS = {
  defaultSubpart: '705',           // '705' | '704' | '703' | '604' | 'medevac'
  workLimitOption: 'option1',      // 'option1' (60h/7d) | 'option2' (70h/7d)
  singlePilotIfr: false,
  medevacCategory: '704_705_aeroplane', // '704_705_aeroplane' | '703_or_heli'
  medevacOnCall: false,
  northernExemption: false,        // TC Dec 15, 2026 Northern/Remote 18-carrier exemption
  northernExemptionRef: '',
  homeBaseIcao: 'CYUL',
  homeTz: 'America/Toronto',
  clockDisplay: 'local',           // 'local' | 'utc' | 'dual'
  durationFormat: 'hhmm',          // 'hhmm' | 'decimal'
  defaultPostFlightMin: 15,
  province: 'ON',                  // 'QC' auto-enables Revenu Québec TP-66-V notice
  defaultPerDiemRate: 0,
  usdToCadRate: 1.37,
  theme: 'dark',                   // 'dark' | 'oled-red' | 'daylight'
};

export function sanitizePrefs(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
  return {
    ...DEFAULT_PREFS,
    defaultSubpart: ['705', '704', '703', '604', 'medevac'].includes(raw.defaultSubpart) ? raw.defaultSubpart : DEFAULT_PREFS.defaultSubpart,
    workLimitOption: raw.workLimitOption === 'option2' ? 'option2' : 'option1',
    singlePilotIfr: Boolean(raw.singlePilotIfr),
    medevacCategory: raw.medevacCategory === '703_or_heli' ? '703_or_heli' : '704_705_aeroplane',
    medevacOnCall: Boolean(raw.medevacOnCall),
    northernExemption: Boolean(raw.northernExemption),
    northernExemptionRef: String(raw.northernExemptionRef || '').slice(0, 60),
    homeBaseIcao: String(raw.homeBaseIcao || 'CYUL').toUpperCase().slice(0, 4),
    homeTz: String(raw.homeTz || 'America/Toronto'),
    clockDisplay: ['local', 'utc', 'dual'].includes(raw.clockDisplay) ? raw.clockDisplay : 'local',
    durationFormat: raw.durationFormat === 'decimal' ? 'decimal' : 'hhmm',
    defaultPostFlightMin: Math.max(0, Math.min(120, Number(raw.defaultPostFlightMin ?? 15) || 0)),
    province: String(raw.province || 'ON').toUpperCase().slice(0, 2),
    defaultPerDiemRate: Math.max(0, Number(raw.defaultPerDiemRate || 0) || 0),
    usdToCadRate: Math.max(0.5, Math.min(3.0, Number(raw.usdToCadRate || 1.37) || 1.37)),
    theme: ['dark', 'oled-red', 'daylight'].includes(raw.theme) ? raw.theme : 'dark',
  };
}

export function formatDurationPref(hours, fmt = 'hhmm') {
  if (!Number.isFinite(hours)) return '—';
  if (fmt === 'decimal') return `${Number(hours).toFixed(2)}h`;
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}
