/**
 * DutyReady CA — Offline North American Airport DB & Route Intelligence
 * Powers:
 *  - CAR 700.42 automatic timezone-crossing calculation
 *  - CAR 700.132 Northern Domestic Airspace (NDA) exemption detection
 *  - CRA Form TL2 automatic US$23 vs CA$23 meal-rate tagging
 *  - Great-circle distance (NM) & offline SVG route map coordinates
 */

export const AIRPORTS = [
  // Major Canadian Hubs & Regionals
  { icao: 'CYYZ', iata: 'YYZ', name: 'Toronto Pearson', lat: 43.6777, lon: -79.6248, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYTZ', iata: 'YTZ', name: 'Toronto Billy Bishop', lat: 43.6275, lon: -79.3962, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYUL', iata: 'YUL', name: 'Montreal Trudeau', lat: 45.4706, lon: -73.7408, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYVR', iata: 'YVR', name: 'Vancouver Intl', lat: 49.1967, lon: -123.1815, tz: 'America/Vancouver', utcStd: -8, country: 'CA', nda: false },
  { icao: 'CYYC', iata: 'YYC', name: 'Calgary Intl', lat: 51.1215, lon: -114.0076, tz: 'America/Edmonton', utcStd: -7, country: 'CA', nda: false },
  { icao: 'CYEG', iata: 'YEG', name: 'Edmonton Intl', lat: 53.3097, lon: -113.5797, tz: 'America/Edmonton', utcStd: -7, country: 'CA', nda: false },
  { icao: 'CYWG', iata: 'YWG', name: 'Winnipeg Richardson', lat: 49.9100, lon: -97.2399, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYOW', iata: 'YOW', name: 'Ottawa Macdonald-Cartier', lat: 45.3225, lon: -75.6692, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYHZ', iata: 'YHZ', name: 'Halifax Stanfield', lat: 44.8808, lon: -63.5086, tz: 'America/Halifax', utcStd: -4, country: 'CA', nda: false },
  { icao: 'CYYT', iata: 'YYT', name: "St. John's Intl", lat: 47.6186, lon: -52.7519, tz: 'America/St_Johns', utcStd: -3.5, country: 'CA', nda: false },
  { icao: 'CYQB', iata: 'YQB', name: 'Quebec City Jean Lesage', lat: 46.7911, lon: -71.3933, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYXU', iata: 'YXU', name: 'London ON', lat: 43.0356, lon: -81.1539, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYHM', iata: 'YHM', name: 'Hamilton Munro', lat: 43.1736, lon: -79.9350, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYKF', iata: 'YKF', name: 'Waterloo Region', lat: 43.4608, lon: -80.3786, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYQG', iata: 'YQG', name: 'Windsor ON', lat: 42.2756, lon: -82.9556, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYQM', iata: 'YQM', name: 'Moncton Roméo LeBlanc', lat: 46.1122, lon: -64.6786, tz: 'America/Halifax', utcStd: -4, country: 'CA', nda: false },
  { icao: 'CYFC', iata: 'YFC', name: 'Fredericton Intl', lat: 45.8689, lon: -66.5372, tz: 'America/Halifax', utcStd: -4, country: 'CA', nda: false },
  { icao: 'CYSJ', iata: 'YSJ', name: 'Saint John NB', lat: 45.3161, lon: -65.8903, tz: 'America/Halifax', utcStd: -4, country: 'CA', nda: false },
  { icao: 'CYYG', iata: 'YYG', name: 'Charlottetown PEI', lat: 46.2900, lon: -63.1211, tz: 'America/Halifax', utcStd: -4, country: 'CA', nda: false },
  { icao: 'CYQX', iata: 'YQX', name: 'Gander Intl', lat: 48.9369, lon: -54.5681, tz: 'America/St_Johns', utcStd: -3.5, country: 'CA', nda: false },
  { icao: 'CYYR', iata: 'YYR', name: 'Goose Bay', lat: 53.3192, lon: -60.4258, tz: 'America/Halifax', utcStd: -4, country: 'CA', nda: false },
  { icao: 'CYDF', iata: 'YDF', name: 'Deer Lake', lat: 49.2108, lon: -57.3914, tz: 'America/St_Johns', utcStd: -3.5, country: 'CA', nda: false },
  { icao: 'CYXE', iata: 'YXE', name: 'Saskatoon', lat: 52.1708, lon: -106.6997, tz: 'America/Regina', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYQR', iata: 'YQR', name: 'Regina', lat: 50.4319, lon: -104.6658, tz: 'America/Regina', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYLW', iata: 'YLW', name: 'Kelowna', lat: 49.9561, lon: -119.3778, tz: 'America/Vancouver', utcStd: -8, country: 'CA', nda: false },
  { icao: 'CYYJ', iata: 'YYJ', name: 'Victoria Intl', lat: 48.6469, lon: -123.4258, tz: 'America/Vancouver', utcStd: -8, country: 'CA', nda: false },
  { icao: 'CYXS', iata: 'YXS', name: 'Prince George', lat: 53.8894, lon: -122.6789, tz: 'America/Vancouver', utcStd: -8, country: 'CA', nda: false },
  { icao: 'CYMM', iata: 'YMM', name: 'Fort McMurray', lat: 56.6533, lon: -111.2219, tz: 'America/Edmonton', utcStd: -7, country: 'CA', nda: false },
  { icao: 'CYQU', iata: 'YQU', name: 'Grande Prairie', lat: 55.1797, lon: -118.8850, tz: 'America/Edmonton', utcStd: -7, country: 'CA', nda: false },
  { icao: 'CYKA', iata: 'YKA', name: 'Kamloops', lat: 50.7022, lon: -120.4444, tz: 'America/Vancouver', utcStd: -8, country: 'CA', nda: false },
  { icao: 'CYQQ', iata: 'YQQ', name: 'Comox', lat: 49.7108, lon: -124.8867, tz: 'America/Vancouver', utcStd: -8, country: 'CA', nda: false },

  // Northern, Bush & Medevac Bases (Ontario, Quebec, MB, SK, Territories — NDA flagged)
  { icao: 'CYQT', iata: 'YQT', name: 'Thunder Bay', lat: 48.3719, lon: -89.3239, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYXL', iata: 'YXL', name: 'Sioux Lookout', lat: 50.1139, lon: -91.9053, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYRL', iata: 'YRL', name: 'Red Lake', lat: 51.0669, lon: -93.7931, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYPL', iata: 'YPL', name: 'Pickle Lake', lat: 51.4464, lon: -90.2142, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYQK', iata: 'YQK', name: 'Kenora', lat: 49.7883, lon: -94.3631, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYTS', iata: 'YTS', name: 'Timmins', lat: 48.5697, lon: -81.3767, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYSB', iata: 'YSB', name: 'Sudbury', lat: 46.6250, lon: -80.7989, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYYB', iata: 'YYB', name: 'North Bay', lat: 46.3636, lon: -79.4228, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYAM', iata: 'YAM', name: 'Sault Ste. Marie', lat: 46.4850, lon: -84.5094, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYMO', iata: 'YMO', name: 'Moosonee', lat: 51.2911, lon: -80.6078, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYTH', iata: 'YTH', name: 'Thompson MB', lat: 55.8011, lon: -97.8642, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYYQ', iata: 'YYQ', name: 'Churchill MB', lat: 58.7392, lon: -94.0650, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: true },
  { icao: 'CYVC', iata: 'YVC', name: 'La Ronge SK', lat: 55.1514, lon: -105.2619, tz: 'America/Regina', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYPA', iata: 'YPA', name: 'Prince Albert SK', lat: 53.2142, lon: -105.6728, tz: 'America/Regina', utcStd: -6, country: 'CA', nda: false },
  { icao: 'CYVP', iata: 'YVP', name: 'Kuujjuaq QC', lat: 58.0961, lon: -68.4269, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: true },
  { icao: 'CYGW', iata: 'YGW', name: 'Kuujjuarapik QC', lat: 55.2819, lon: -77.7653, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: true },
  { icao: 'CYGL', iata: 'YGL', name: 'La Grande Rivière QC', lat: 53.6253, lon: -77.7042, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYVO', iata: 'YVO', name: "Val-d'Or QC", lat: 48.0533, lon: -77.7828, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: false },
  { icao: 'CYZF', iata: 'YZF', name: 'Yellowknife NT', lat: 62.4628, lon: -114.4403, tz: 'America/Edmonton', utcStd: -7, country: 'CA', nda: true },
  { icao: 'CYXY', iata: 'YXY', name: 'Whitehorse YT', lat: 60.7096, lon: -135.0673, tz: 'America/Whitehorse', utcStd: -7, country: 'CA', nda: true },
  { icao: 'CYFB', iata: 'YFB', name: 'Iqaluit NU', lat: 63.7564, lon: -68.5558, tz: 'America/Toronto', utcStd: -5, country: 'CA', nda: true },
  { icao: 'CYRT', iata: 'YRT', name: 'Rankin Inlet NU', lat: 62.8114, lon: -92.1158, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: true },
  { icao: 'CYEV', iata: 'YEV', name: 'Inuvik NT', lat: 68.3042, lon: -133.4828, tz: 'America/Edmonton', utcStd: -7, country: 'CA', nda: true },
  { icao: 'CYCB', iata: 'YCB', name: 'Cambridge Bay NU', lat: 69.1081, lon: -105.1383, tz: 'America/Edmonton', utcStd: -7, country: 'CA', nda: true },
  { icao: 'CYVQ', iata: 'YVQ', name: 'Norman Wells NT', lat: 65.2816, lon: -126.7982, tz: 'America/Edmonton', utcStd: -7, country: 'CA', nda: true },
  { icao: 'CYRB', iata: 'YRB', name: 'Resolute Bay NU', lat: 74.7169, lon: -94.9694, tz: 'America/Winnipeg', utcStd: -6, country: 'CA', nda: true },

  // Major U.S. Transborder & Hub Airports (auto-triggers US$23 CRA TL2 rate!)
  { icao: 'KORD', iata: 'ORD', name: "Chicago O'Hare", lat: 41.9742, lon: -87.9073, tz: 'America/Chicago', utcStd: -6, country: 'US', nda: false },
  { icao: 'KJFK', iata: 'JFK', name: 'New York JFK', lat: 40.6413, lon: -73.7781, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KLGA', iata: 'LGA', name: 'New York LaGuardia', lat: 40.7769, lon: -73.8740, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KEWR', iata: 'EWR', name: 'Newark Liberty', lat: 40.6895, lon: -74.1745, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KBOS', iata: 'BOS', name: 'Boston Logan', lat: 42.3656, lon: -71.0096, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KDCA', iata: 'DCA', name: 'Washington Reagan', lat: 38.8512, lon: -77.0402, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KIAD', iata: 'IAD', name: 'Washington Dulles', lat: 38.9531, lon: -77.4565, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KATL', iata: 'ATL', name: 'Atlanta Hartsfield', lat: 33.6407, lon: -84.4277, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KMIA', iata: 'MIA', name: 'Miami Intl', lat: 25.7959, lon: -80.2870, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KFLL', iata: 'FLL', name: 'Fort Lauderdale', lat: 26.0742, lon: -80.1506, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KMCO', iata: 'MCO', name: 'Orlando Intl', lat: 28.4312, lon: -81.3081, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KDFW', iata: 'DFW', name: 'Dallas/Fort Worth', lat: 32.8998, lon: -97.0403, tz: 'America/Chicago', utcStd: -6, country: 'US', nda: false },
  { icao: 'KIAH', iata: 'IAH', name: 'Houston Bush', lat: 29.9902, lon: -95.3368, tz: 'America/Chicago', utcStd: -6, country: 'US', nda: false },
  { icao: 'KDEN', iata: 'DEN', name: 'Denver Intl', lat: 39.8561, lon: -104.6737, tz: 'America/Denver', utcStd: -7, country: 'US', nda: false },
  { icao: 'KPHX', iata: 'PHX', name: 'Phoenix Sky Harbor', lat: 33.4342, lon: -112.0116, tz: 'America/Phoenix', utcStd: -7, country: 'US', nda: false },
  { icao: 'KLAS', iata: 'LAS', name: 'Las Vegas Reid', lat: 36.0840, lon: -115.1537, tz: 'America/Los_Angeles', utcStd: -8, country: 'US', nda: false },
  { icao: 'KLAX', iata: 'LAX', name: 'Los Angeles Intl', lat: 33.9416, lon: -118.4085, tz: 'America/Los_Angeles', utcStd: -8, country: 'US', nda: false },
  { icao: 'KSFO', iata: 'SFO', name: 'San Francisco Intl', lat: 37.6213, lon: -122.3790, tz: 'America/Los_Angeles', utcStd: -8, country: 'US', nda: false },
  { icao: 'KSEA', iata: 'SEA', name: 'Seattle-Tacoma', lat: 47.4502, lon: -122.3088, tz: 'America/Los_Angeles', utcStd: -8, country: 'US', nda: false },
  { icao: 'KMSP', iata: 'MSP', name: 'Minneapolis-St. Paul', lat: 44.8848, lon: -93.2223, tz: 'America/Chicago', utcStd: -6, country: 'US', nda: false },
  { icao: 'KDTW', iata: 'DTW', name: 'Detroit Metro', lat: 42.2162, lon: -83.3554, tz: 'America/Detroit', utcStd: -5, country: 'US', nda: false },
  { icao: 'KCLT', iata: 'CLT', name: 'Charlotte Douglas', lat: 35.2140, lon: -80.9431, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KPHL', iata: 'PHL', name: 'Philadelphia Intl', lat: 39.8729, lon: -75.2437, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KBWI', iata: 'BWI', name: 'Baltimore/Washington', lat: 39.1774, lon: -76.6684, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KCVG', iata: 'CVG', name: 'Cincinnati/Northern KY', lat: 39.0488, lon: -84.6678, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KCLE', iata: 'CLE', name: 'Cleveland Hopkins', lat: 41.4117, lon: -81.8498, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KPIT', iata: 'PIT', name: 'Pittsburgh Intl', lat: 40.4915, lon: -80.2329, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KBUF', iata: 'BUF', name: 'Buffalo Niagara', lat: 42.9405, lon: -78.7322, tz: 'America/New_York', utcStd: -5, country: 'US', nda: false },
  { icao: 'KSLC', iata: 'SLC', name: 'Salt Lake City', lat: 40.7899, lon: -111.9791, tz: 'America/Denver', utcStd: -7, country: 'US', nda: false },
  { icao: 'KPDX', iata: 'PDX', name: 'Portland OR', lat: 45.5898, lon: -122.5951, tz: 'America/Los_Angeles', utcStd: -8, country: 'US', nda: false },
  { icao: 'KBNA', iata: 'BNA', name: 'Nashville Intl', lat: 36.1263, lon: -86.6774, tz: 'America/Chicago', utcStd: -6, country: 'US', nda: false },
  { icao: 'KAUS', iata: 'AUS', name: 'Austin-Bergstrom', lat: 30.1975, lon: -97.6664, tz: 'America/Chicago', utcStd: -6, country: 'US', nda: false },
  { icao: 'PANC', iata: 'ANC', name: 'Anchorage Intl', lat: 61.1743, lon: -149.9962, tz: 'America/Anchorage', utcStd: -9, country: 'US', nda: false },
  { icao: 'MMUN', iata: 'CUN', name: 'Cancun Intl', lat: 21.0365, lon: -86.8771, tz: 'America/Cancun', utcStd: -5, country: 'INTL', nda: false },
];

const BY_CODE = new Map();
for (const a of AIRPORTS) {
  BY_CODE.set(a.icao, a);
  BY_CODE.set(a.iata, a);
}

export function lookupAirport(code) {
  if (!code) return null;
  const clean = String(code).trim().toUpperCase();
  return BY_CODE.get(clean) || null;
}

/**
 * Great-circle distance in nautical miles (Haversine).
 */
export function distanceNm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 3440.065; // Earth radius in NM
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)));
}

/**
 * Parse a route string like "CYUL-CYYZ-KORD-CYUL" or "YYZ YVR" and compute:
 *  - resolved airport sequence
 *  - total NM
 *  - max timezone difference from origin (for CAR 700.42)
 *  - whether any leg touches Northern Domestic Airspace (CAR 700.132)
 *  - CRA Form TL2 meal region ('US' if any US stop, else 'CA')
 */
export function analyzeRoute(routeStr) {
  const tokens = String(routeStr || '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);

  const stops = [];
  const unknown = [];
  for (const t of tokens) {
    const ap = lookupAirport(t);
    if (ap) stops.push(ap);
    else unknown.push(t);
  }

  const legs = [];
  let totalNm = 0;
  let maxTzDiff = 0;
  const originTz = stops[0]?.utcStd ?? -5;

  for (let i = 0; i < stops.length; i++) {
    const tzDiff = Math.abs(stops[i].utcStd - originTz);
    if (tzDiff > maxTzDiff) maxTzDiff = tzDiff;
    if (i > 0) {
      const nm = distanceNm(stops[i - 1], stops[i]);
      totalNm += nm;
      legs.push({
        from: stops[i - 1],
        to: stops[i],
        nm,
        tzDelta: Number((stops[i].utcStd - stops[i - 1].utcStd).toFixed(1)),
      });
    }
  }

  const hasUsStop = stops.some((s) => s.country === 'US');
  const touchesNda = stops.some((s) => s.nda);
  const tl2Region = hasUsStop ? 'US' : 'CA';

  let tzRuleNote = 'No timezone rest penalty (<4h difference)';
  if (maxTzDiff > 4) {
    tzRuleNote = touchesNda
      ? `>${maxTzDiff}h TZ diff — inside Northern Domestic Airspace (CAR 700.132 Medevac exempt; verify CAR 700.42 for 705)`
      : `CAR 700.42(2): >4h TZ difference (${maxTzDiff}h) → 14h away rest + home recovery local nights`;
  } else if (maxTzDiff === 4) {
    tzRuleNote = 'CAR 700.42(1): 4h TZ difference → 11h minimum away rest';
  }

  return {
    stops,
    legs,
    unknown,
    sectors: legs.length,
    totalNm,
    maxTzDiff,
    hasUsStop,
    touchesNda,
    tl2Region,
    tl2RateLabel: hasUsStop ? 'US$23/meal (US$69/24h)' : 'CA$23/meal (CA$69/24h)',
    tzRuleNote,
  };
}
