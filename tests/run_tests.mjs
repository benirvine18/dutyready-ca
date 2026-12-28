import { evaluateMedevacDuty, evaluateMedevacRolling } from '../src/engine/medevac.js';
import { analyzeRoute, lookupAirport } from '../src/engine/airports.js';
import { sanitizePrefs, formatDurationPref } from '../src/engine/prefs.js';
import { dedupeEntries, parsePresetCsv, generateAlertIcs } from '../src/engine/importers.js';
import assert from 'node:assert/strict';
import {
  CAR700,
  parseHM,
  formatClock,
  formatDuration,
  touchesWocl,
  lookupBaseFdp,
  calculateSplitExtension,
  calculateMinimumRest,
  evaluateDailyDuty,
  evaluateRollingLimits,
} from '../src/engine/cars700.js';
import { createBlankOverlay, sanitizeOverlay } from '../src/engine/overlay.js';
import { detectRegion, parseIcsSchedule, parseCsvEntries } from '../src/engine/importers.js';
import { computeSimplifiedMeals, calculateTl2Summary, exportTl2Csv } from '../src/engine/tl2.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// --- 1. Time Helpers & WOCL ---
test('parseHM valid and invalid', () => {
  assert.equal(parseHM('07:00'), 420);
  assert.equal(parseHM('0700'), 420);
  assert.equal(parseHM('23:59'), 1439);
  assert.equal(parseHM('24:00'), null);
  assert.equal(parseHM('bad'), null);
});

test('formatClock & formatDuration', () => {
  assert.equal(formatClock(420), '07:00');
  assert.equal(formatClock(1500), '01:00 (+1d)');
  assert.equal(formatDuration(780), '13h 00m');
  assert.equal(formatDuration(95), '1h 35m');
});

test('touchesWocl checks 02:00-05:59 accurately', () => {
  assert.equal(touchesWocl(420, 1080), false); // 07:00-18:00
  assert.equal(touchesWocl(300, 900), true);   // 05:00-15:00 touches WOCL
  assert.equal(touchesWocl(1200, 1620), true); // 20:00-03:00 (+1d) touches WOCL
  assert.equal(touchesWocl(360, 900), false);  // 06:00-15:00 starts right after WOCL
});

// --- 2. CAR 700.28 Base FDP Table ---
const fdpCases = [
  ['00:30', 2, 'gt50', 9.0],
  ['04:15', 4, 'gt50', 10.0],
  ['04:15', 5, 'gt50', 9.0],
  ['05:30', 4, 'gt50', 11.0],
  ['05:30', 6, 'gt50', 10.0],
  ['05:30', 7, 'gt50', 9.0],
  ['06:00', 4, 'gt50', 12.0],
  ['07:00', 4, 'gt50', 13.0],
  ['12:59', 5, 'gt50', 12.0],
  ['12:59', 8, 'gt50', 11.0],
  ['13:00', 3, 'gt50', 12.5],
  ['16:59', 6, 'gt50', 11.5],
  ['17:00', 2, 'gt50', 12.0],
  ['22:30', 4, 'gt50', 11.0],
  ['23:15', 4, 'gt50', 10.0],
  // m30to50 band
  ['08:00', 7, 'm30to50', 13.0],
  ['08:00', 8, 'm30to50', 12.0],
  ['08:00', 12, 'm30to50', 11.0],
  // lt30 band
  ['08:00', 11, 'lt30', 13.0],
  ['08:00', 15, 'lt30', 12.0],
  ['08:00', 18, 'lt30', 11.0],
];

for (const [hm, sectors, band, expected] of fdpCases) {
  test(`CAR 700.28 FDP ${hm} ${sectors}sec ${band} -> ${expected}h`, () => {
    const res = lookupBaseFdp({ subpart: '705', startMin: parseHM(hm), sectors, band });
    assert.equal(res.maxFdpHours, expected);
    assert.ok(res.citation.includes('CAR 700.28'));
  });
}

test('CAR 604.98 private operator baseline is 14h', () => {
  const res = lookupBaseFdp({ subpart: '604', startMin: parseHM('07:00'), sectors: 4, band: 'gt50' });
  assert.equal(res.maxFdpHours, 14);
});

// --- 3. CAR 700.50 Split Duty ---
test('Split duty under 60m grants 0h', () => {
  const s = calculateSplitExtension({ breakMinutes: 55, suitableAccommodation: true });
  assert.equal(s.extensionHours, 0);
});

test('Split duty 180m non-WOCL with 45m buffer -> 50% of 135m = 1.13h', () => {
  const s = calculateSplitExtension({ breakMinutes: 180, suitableAccommodation: true, breakInWocl: false });
  assert.equal(s.extensionHours, 1.13);
});

test('Split duty 180m in WOCL with 45m buffer -> 100% of 135m = 2.25h', () => {
  const s = calculateSplitExtension({ breakMinutes: 180, suitableAccommodation: true, breakInWocl: true });
  assert.equal(s.extensionHours, 2.25);
});

test('Split duty without suitable accommodation grants 0h', () => {
  const s = calculateSplitExtension({ breakMinutes: 240, suitableAccommodation: false });
  assert.equal(s.extensionHours, 0);
});

test('Subpart 604 split duty 4h+ grants +1.0h', () => {
  const s = calculateSplitExtension({ subpart: '604', breakMinutes: 240, suitableAccommodation: true });
  assert.equal(s.extensionHours, 1.0);
});

// --- 4. CAR 700.40 & 700.42 Minimum Rest ---
test('Home base rest = 12h; home hotel = 10h; away = 10h', () => {
  assert.equal(calculateMinimumRest({ location: 'home' }).minRestHours, 12);
  assert.equal(calculateMinimumRest({ location: 'home_hotel' }).minRestHours, 10);
  assert.equal(calculateMinimumRest({ location: 'away' }).minRestHours, 10);
});

test('CAR 700.42 timezone crossings', () => {
  assert.equal(calculateMinimumRest({ location: 'away', timeZonesCrossed: 4 }).minRestHours, 11);
  assert.equal(calculateMinimumRest({ location: 'away', timeZonesCrossed: 5 }).minRestHours, 14);
  assert.equal(calculateMinimumRest({ location: 'home', timeZonesCrossed: 4 }).minRestHours, 13);
});

// --- 5. Full Daily Evaluation & User Overlay Precedence ---
test('Daily duty baseline 07:00 2sec -> 13h FDP, 20:00 end, 20:15 release, 06:15 (+1d) next report away', () => {
  const r = evaluateDailyDuty({ reportTime: '07:00', sectors: 2, band: 'gt50', postFlightMin: 15, location: 'away' });
  assert.equal(r.effectiveMaxFdpHours, 13);
  assert.equal(r.maxFdpEndClock, '20:00');
  assert.equal(r.maxDutyReleaseClock, '20:15');
  assert.equal(r.minRestHours, 10);
  assert.equal(r.earliestNextReportClock, '06:15 (+1d)');
  assert.equal(r.woclInfringed, false);
});

test('Stricter user Overlay caps FDP and increases rest', () => {
  const ov = sanitizeOverlay({
    enabled: true,
    profileName: 'Custom CBA',
    maxDutyHours: 11.5,
    restAwayHours: 11,
    postFlightMin: 20,
  });
  const r = evaluateDailyDuty({ reportTime: '07:00', sectors: 2, band: 'gt50', location: 'away' }, ov);
  assert.equal(r.effectiveMaxFdpHours, 11.5);
  assert.equal(r.minRestHours, 11);
  assert.equal(r.postFlightMin, 20);
  assert.ok(r.governingSource.includes('Custom CBA'));
});

test('Looser user Overlay NEVER relaxes CARs 700 limit', () => {
  const ov = sanitizeOverlay({
    enabled: true,
    profileName: 'Looser Test',
    maxDutyHours: 15, // CAR 700.28 is 13h -> CAR must govern!
    restHomeHours: 9, // CAR 700.40 is 12h -> CAR must govern!
  });
  const r = evaluateDailyDuty({ reportTime: '07:00', sectors: 2, band: 'gt50', location: 'home' }, ov);
  assert.equal(r.effectiveMaxFdpHours, 13);
  assert.equal(r.minRestHours, 12);
});

test('Blank overlay defaults disabled with zero airline data', () => {
  const b = createBlankOverlay();
  assert.equal(b.enabled, false);
  assert.equal(b.profileName, '');
});

// --- 6. Rolling 7/28/90/365-Day Cumulative Limits & Multi-Operator Bridging ---
test('Rolling limits sum multi-operator flight + duty + 33% reserve credit accurately', () => {
  const entries = [
    { date: '2026-12-20', operator: 'Regional 705', subpart: '705', type: 'flight', flightHours: 6.5, dutyHours: 11.0, reserveHours: 0, wocl: true },
    { date: '2026-12-21', operator: 'Regional 705', subpart: '705', type: 'reserve', flightHours: 0, dutyHours: 0, reserveHours: 12.0, wocl: false }, // 3.96h duty credit
    { date: '2026-12-22', operator: 'Charter 703', subpart: '703', type: 'flight', flightHours: 4.5, dutyHours: 9.0, reserveHours: 0, wocl: false },
    { date: '2026-11-01', operator: 'Charter 703', subpart: '703', type: 'flight', flightHours: 40.0, dutyHours: 60.0, reserveHours: 0, wocl: false }, // inside 90d, outside 28d
  ];
  const r = evaluateRollingLimits(entries, '2026-12-22', 'opt1');
  const m7 = r.metrics.find((m) => m.label.startsWith('7-Day'));
  const m28Duty = r.metrics.find((m) => m.label === '28-Day Duty / Work Time');
  const m28Flt = r.metrics.find((m) => m.label === '28-Day Flight Time');
  const m90Flt = r.metrics.find((m) => m.label === '90-Day Flight Time');

  assert.equal(m7.used, 23.96);      // 11 + 3.96 + 9
  assert.equal(m28Duty.used, 23.96);
  assert.equal(m28Flt.used, 11.0);
  assert.equal(m90Flt.used, 51.0);
  assert.deepEqual(r.operatorsBridged.sort(), ['Charter 703', 'Regional 705']);
  assert.equal(r.reserveCredit365, 3.96);
});

test('Rolling limit flags EXCEEDED when 7-day Opt 1 > 60h, OK on Opt 2 (70h)', () => {
  const entries = [
    { date: '2026-12-18', type: 'flight', flightHours: 10, dutyHours: 13 },
    { date: '2026-12-19', type: 'flight', flightHours: 10, dutyHours: 13 },
    { date: '2026-12-20', type: 'flight', flightHours: 10, dutyHours: 13 },
    { date: '2026-12-21', type: 'flight', flightHours: 10, dutyHours: 13 },
    { date: '2026-12-22', type: 'flight', flightHours: 8,  dutyHours: 12 },
  ]; // 64h duty
  const opt1 = evaluateRollingLimits(entries, '2026-12-22', 'opt1');
  const opt2 = evaluateRollingLimits(entries, '2026-12-22', 'opt2');
  assert.equal(opt1.metrics[0].status, 'EXCEEDED');
  assert.equal(opt2.metrics[0].status, 'WARNING'); // 64/70 = 91%
});

// --- 7. Client-Side .ics & CSV Importers ---
test('detectRegion identifies US transborder vs Canadian trips', () => {
  assert.equal(detectRegion('YUL-BOS-YUL Layover'), 'US');
  assert.equal(detectRegion('CYYZ-KORD'), 'US');
  assert.equal(detectRegion('CYYZ-CYUL-CYHZ'), 'CA');
});

test('parseIcsSchedule parses FLICA-style VEVENTs, skips days off, detects reserve and US trips', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'DTSTART:20261215T110000Z',
    'DTEND:20261215T200000Z',
    'SUMMARY:PAIRING YUL-BOS',
    'DESCRIPTION:BLK 5:30 US LAYOVER',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART:20261216T080000Z',
    'DTEND:20261216T200000Z',
    'SUMMARY:RAP AM RESERVE',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART:20261217T000000Z',
    'DTEND:20261217T235900Z',
    'SUMMARY:STT DAY OFF',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const res = parseIcsSchedule(ics, 'Test Carrier', '705');
  assert.equal(res.count, 2);
  assert.equal(res.entries[0].region, 'US');
  assert.equal(res.entries[0].flightHours, 5.5);
  assert.equal(res.entries[1].type, 'reserve');
  assert.equal(res.entries[1].reserveHours, 12);
});

test('parseCsvEntries parses multi-operator CSV with quoted fields', () => {
  const csv = [
    'Date,Operator,Subpart,Type,Flight Hours,Duty Hours,Away Hours,Region,Per Diem,Summary',
    '2026-12-10,"Northern Air, Inc.",704,flight,5.2,10.5,28,CA,45.00,"YWG-YTH RON"',
    '2026-12-12,Regional 705,705,flight,6.0,11.0,36,US,110.00,"YYZ-ORD-YYZ"',
  ].join('\n');
  const res = parseCsvEntries(csv);
  assert.equal(res.count, 2);
  assert.equal(res.errors.length, 0);
  assert.equal(res.entries[0].operator, 'Northern Air, Inc.');
  assert.equal(res.entries[1].region, 'US');
  assert.equal(res.entries[1].awayHours, 36);
});

// --- 8. CRA Form TL2 Meal & Lodging Worksheet ---
const mealCases = [
  [3.9, 0],
  [4.0, 1],
  [8.0, 2],
  [12.0, 3],
  [23.9, 3],
  [24.0, 3],
  [28.0, 4],
  [36.0, 6],
  [72.0, 9],
];
for (const [hrs, expectedMeals] of mealCases) {
  test(`CRA TL2 simplified meals for ${hrs}h away -> ${expectedMeals} meals`, () => {
    assert.equal(computeSimplifiedMeals(hrs), expectedMeals);
  });
}

test('CRA TL2 domestic per-diem wipeout warning + US transborder net claim', () => {
  const entries = [
    // 24h domestic trip: 3 meals x CA$23 = CA$69 gross; tax-free per diem = CA$84 (3.50/h) -> CA$0 net!
    { date: '2026-03-10', summary: 'YUL-YVR', region: 'CA', awayHours: 24, perDiemReceivedCad: 84 },
    // 24h US trip: 3 meals x US$23 x 1.40 = CA$96.60 gross; tax-free per diem = CA$72 -> CA$24.60 net -> 50% = CA$12.30
    { date: '2026-03-15', summary: 'YYZ-BOS', region: 'US', awayHours: 24, perDiemReceivedCad: 72 },
  ];
  const s = calculateTl2Summary(entries, { usdToCadRate: 1.40, taxYear: 2026 });
  assert.equal(s.ca.meals, 3);
  assert.equal(s.ca.grossCad, 69);
  assert.equal(s.ca.netBefore50Cad, 0);
  assert.equal(s.us.meals, 3);
  assert.equal(s.us.grossUsd, 69);
  assert.equal(s.us.grossCad, 96.6);
  assert.equal(s.us.netBefore50Cad, 24.6);
  // Total gross 165.60 - total per diem 156.00 = 9.60 x 50% = 4.80
  assert.equal(s.line22900DeductionCad, 4.8);
  assert.ok(s.warnings.some((w) => w.includes('Domestic per-diem check')));
  assert.ok(s.warnings.some((w) => w.includes('Part 3')));

  const csvOut = exportTl2Csv(s);
  assert.ok(csvOut.includes('ESTIMATED LINE 22900 DEDUCTION (50%)'));
  assert.ok(csvOut.includes('Part 3'));
});



// --- 9. QA Regression Tests (Aviation SaaS Bot P0/P1/P2 catches) ---
test('QA P0-1: CAR 604 FDP cites CAR 604.99 (not 604.98)', () => {
  const res = lookupBaseFdp({ subpart: '604', startMin: parseHM('07:00'), sectors: 2, band: 'gt50' });
  assert.ok(res.citation.includes('CAR 604.99'));
  const daily = evaluateDailyDuty({ subpart: '604', reportTime: '07:00', sectors: 2 });
  assert.equal(daily.governingSource, 'CAR 604.99');
});

test('QA P0-2: Consecutive WOCL breaks on day_off or calendar gap > 1 day', () => {
  const spaced = [
    { date: '2026-12-01', type: 'flight', flightHours: 4, dutyHours: 8, wocl: true },
    { date: '2026-12-10', type: 'flight', flightHours: 4, dutyHours: 8, wocl: true },
    { date: '2026-12-20', type: 'flight', flightHours: 4, dutyHours: 8, wocl: true },
  ];
  const r = evaluateRollingLimits(spaced, '2026-12-20', 'opt1');
  assert.equal(r.consecWocl, 1);
  assert.equal(r.woclStatus, 'OK');
});

test('QA P1-3: Airport STANDBY counts as 100% dutyHours (not 33% reserveHours)', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'DTSTART:20261218T120000Z',
    'DTEND:20261218T200000Z',
    'SUMMARY:AIRPORT STANDBY YYZ',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const res = parseIcsSchedule(ics, 'Test Carrier', '705', -5);
  assert.equal(res.entries[0].type, 'standby');
  assert.equal(res.entries[0].dutyHours, 8);
  assert.equal(res.entries[0].reserveHours, 0);
});

test('QA P1-4: ICS WOCL uses local acclimatized time (UTC-5), not raw UTC', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'DTSTART:20261218T030000Z', // 22:00 EST -> NOT WOCL
    'DTEND:20261218T070000Z',
    'SUMMARY:LATE FLIGHT YUL',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART:20261219T080000Z', // 03:00 EST -> IS WOCL
    'DTEND:20261219T140000Z',
    'SUMMARY:EARLY WOCL FLIGHT',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const res = parseIcsSchedule(ics, 'Test Carrier', '705', -5);
  assert.equal(res.entries[0].wocl, false);
  assert.equal(res.entries[1].wocl, true);
});

test('QA P2-5: Decimal block hours with colon earlier in description parse accurately', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'DTSTART:20261219T120000Z',
    'DTEND:20261219T200000Z',
    'SUMMARY:YYZ-YUL',
    'DESCRIPTION:Report 07:00 FLT 4.50',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const res = parseIcsSchedule(ics, 'Test Carrier', '705', -5);
  assert.equal(res.entries[0].flightHours, 4.5);
});



// --- V2 TESTS: CARs 700 Division IV Medevac (700.100–700.135) ---
test('Medevac CAR 700.104 flat 14h FDP regardless of WOCL report time', () => {
  const r = evaluateMedevacDuty({ reportTime: '03:00', sectors: 5, restTravelMin: 30 });
  assert.equal(r.effectiveMaxFdpHours, 14.0);
  assert.equal(r.woclInfringed, false);
  assert.equal(r.minRestHours, 10.5);
  assert.ok(r.citations.some((c) => c.includes('CAR 700.104')));
});

test('Medevac CAR 700.118 split duty requires >=4h and caps at +3h with rest penalty', () => {
  const shortSplit = evaluateMedevacDuty({ reportTime: '07:00', splitBreakMin: 180, restTravelMin: 0 });
  assert.equal(shortSplit.splitExtensionHours, 0);
  const validSplit = evaluateMedevacDuty({ reportTime: '07:00', splitBreakMin: 360, restTravelMin: 0 });
  assert.equal(validSplit.splitExtensionHours, 3.0);
  assert.equal(validSplit.effectiveMaxFdpHours, 17.0);
  assert.equal(validSplit.minRestHours, 13.0);
});

test('Medevac CAR 700.134(3) night/unprotected reserve drops FDP to 10h + 50% rest penalty', () => {
  const r = evaluateMedevacDuty({ reportTime: '01:30', isReserveCallout: true, calledNightWindow: true, restTravelMin: 0 });
  assert.equal(r.effectiveMaxFdpHours, 10.0);
  assert.equal(r.minRestHours, 15.0);
  assert.ok(r.rapWarning.includes('700.134'));
});

test('Medevac CAR 700.131 augmented crew Class 2 (17h) enforces <=3 flights', () => {
  const ok = evaluateMedevacDuty({ reportTime: '07:00', sectors: 2, augmentedClass: 'class2', restTravelMin: 0, postFlightMin: 15 });
  assert.equal(ok.effectiveMaxFdpHours, 17.0);
  assert.ok(ok.minRestHours >= 17.25);
  const tooMany = evaluateMedevacDuty({ reportTime: '07:00', sectors: 4, augmentedClass: 'class2', restTravelMin: 0 });
  assert.equal(tooMany.effectiveMaxFdpHours, 14.0);
});

test('Medevac CAR 700.133 UOC adds flat +3h max and extends rest', () => {
  const r = evaluateMedevacDuty({ reportTime: '07:00', uocExtensionHours: 3, restTravelMin: 0 });
  assert.equal(r.effectiveMaxFdpHours, 17.0);
  assert.equal(r.minRestHours, 13.0);
});

test('Medevac CAR 700.121 delayed report >3h shifts FDP start +3h', () => {
  const r = evaluateMedevacDuty({ reportTime: '07:00', delayHours: 4, restTravelMin: 0 });
  assert.equal(r.reportTime, '10:00');
});

test('Medevac CAR 700.132 >4 TZ exempts Northern Domestic Airspace', () => {
  const nda = evaluateMedevacDuty({ reportTime: '07:00', timeZonesCrossed: 5, isNorthernDomesticAirspace: true, restTravelMin: 0 });
  assert.equal(nda.minRestHours, 10.0);
  const nonNda = evaluateMedevacDuty({ reportTime: '07:00', timeZonesCrossed: 5, isNorthernDomesticAirspace: false, restTravelMin: 0 });
  assert.equal(nonNda.minRestHours, 14.0);
});

test('Medevac CAR 700.103 rolling limits (40h/60h 7d, 100h on-call 30d) & 700.120 >12h streak', () => {
  const entries = [
    { date: '2026-12-20', subpart: 'medevac', flightHours: 8, dutyHours: 13.5 },
    { date: '2026-12-21', subpart: 'medevac', flightHours: 8, dutyHours: 13.0 },
    { date: '2026-12-22', subpart: '704', flightHours: 6, dutyHours: 12.5 },
  ];
  const r = evaluateMedevacRolling(entries, '2026-12-22', { aircraftCategory: '704_705_aeroplane', onCall: true });
  assert.equal(r.flightLimits[0].max, 40);
  assert.equal(r.flightLimits[0].used, 22);
  assert.equal(r.flightLimits[1].max, 100);
  assert.equal(r.consecLongFdp, 3);
  assert.ok(r.longFdpAlert && r.longFdpAlert.message.includes('700.120'));
  assert.equal(r.mixedRegime, true);
});

// --- V2 TESTS: Offline Airport DB & Route Intelligence ---
test('Route CYHZ-CYVR detects 4h TZ crossing (CAR 700.42(1)) and CA TL2 rate', () => {
  const r = analyzeRoute('CYHZ-CYVR');
  assert.equal(r.maxTzDiff, 4);
  assert.equal(r.tl2Region, 'CA');
  assert.ok(r.totalNm > 2000);
  assert.ok(r.tzRuleNote.includes('700.42(1)'));
});

test('Route CYUL-CYYZ-KORD detects US transborder TL2 rate', () => {
  const r = analyzeRoute('CYUL-CYYZ-KORD');
  assert.equal(r.sectors, 2);
  assert.equal(r.hasUsStop, true);
  assert.equal(r.tl2Region, 'US');
});

test('Route CYEG-CYZF flags Northern Domestic Airspace (NDA)', () => {
  const r = analyzeRoute('CYEG-CYZF');
  assert.equal(r.touchesNda, true);
  assert.ok(lookupAirport('YZF').nda === true);
});

// --- V2 TESTS: Importers v2 (Dedupe, ForeFlight/LogTen Presets, VALARM ICS) & Prefs ---
test('dedupeEntries overwrites matching key instead of duplicating rolling hours', () => {
  const existing = [{ date: '2026-12-20', type: 'flight', operator: 'OpA', summary: 'P100', flightHours: 4 }];
  const incoming = [
    { date: '2026-12-20', type: 'flight', operator: 'OpA', summary: 'P100', flightHours: 4.5 },
    { date: '2026-12-21', type: 'flight', operator: 'OpA', summary: 'P101', flightHours: 5.0 },
  ];
  const res = dedupeEntries(existing, incoming);
  assert.equal(res.entries.length, 2);
  assert.equal(res.added, 1);
  assert.equal(res.updated, 1);
  assert.equal(res.entries[0].flightHours, 4.5);
});

test('parsePresetCsv skips ForeFlight Flights Table preamble cleanly', () => {
  const ffCsv = [
    'ForeFlight Logbook Import',
    'Aircraft Table',
    'AircraftID,TypeCode',
    'C-FTST,CRJ9',
    'Flights Table',
    'Date,From,To,TotalTime,Remarks',
    '2026-12-20,CYUL,KORD,2.4,Transborder leg',
  ].join('\n');
  const res = parsePresetCsv(ffCsv, 'auto');
  assert.equal(res.detectedPreset, 'foreflight');
  assert.equal(res.count, 1);
  assert.equal(res.entries[0].flightHours, 2.4);
  assert.equal(res.entries[0].region, 'US');
});

test('generateAlertIcs produces valid VCALENDAR with VALARM triggers', () => {
  const ics = generateAlertIcs({
    title: 'DutyReady: Max CARs FDP',
    description: 'Hard end 20:00',
    targetEpochMs: Date.UTC(2026, 11, 28, 20, 0, 0),
    alarmMinutes: [60, 30],
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('TRIGGER:-PT60M'));
  assert.ok(ics.includes('TRIGGER:-PT30M'));
});

test('sanitizePrefs & formatDurationPref handle themes and decimal format', () => {
  const p = sanitizePrefs({ theme: 'oled-red', durationFormat: 'decimal', province: 'qc' });
  assert.equal(p.theme, 'oled-red');
  assert.equal(p.province, 'QC');
  assert.equal(formatDurationPref(12.5, 'decimal'), '12.50h');
  assert.equal(formatDurationPref(12.5, 'hhmm'), '12h 30m');
});

if (!process.exitCode) {
  console.log(`ALL ${passed} TESTS PASSED`);
}
