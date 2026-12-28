// DutyReady CA — Deterministic CRA Form TL2 Part 2 Meal & Lodging Worksheet Engine
// Uses verified Canada.ca Simplified Method rates (CA$23/meal Canada, US$23/meal US,
// 1 meal per 4 hrs away from home base, max 3 meals/24h, minus tax-free per diem, x 50% deduction).
// Worksheet aid only — NOT tax advice. Employer MUST sign Part 3 of CRA Form TL2.

export const DEFAULT_TL2_RATES = {
  version: '2026-12-21',
  taxYear: 2026,
  mealRates: {
    CA: { currency: 'CAD', perMeal: 23.00, maxMealsPer24h: 3, maxDaily: 69.00 },
    US: { currency: 'USD', perMeal: 23.00, maxMealsPer24h: 3, maxDaily: 69.00 },
  },
  hoursPerMeal: 4,
  deductionRate: 0.50,
  defaultUsdToCadRate: 1.40,
};

/**
 * Compute CRA simplified meal count for a single continuous trip away from home base.
 * Rule: 1 meal per 4 hours away, capped at 3 meals per 24-hour period.
 */
export function computeSimplifiedMeals(awayHours, hoursPerMeal = 4, maxMealsPer24h = 3) {
  const h = Math.max(0, Number(awayHours) || 0);
  if (h < hoursPerMeal) return 0;
  const fullDays = Math.floor(h / 24);
  const remHours = h - fullDays * 24;
  const remMeals = Math.min(maxMealsPer24h, Math.floor(remHours / hoursPerMeal));
  return fullDays * maxMealsPer24h + remMeals;
}

/**
 * Compute a complete CRA Form TL2 Part 2 Meal Summary across imported trips.
 * Separates Canada vs. U.S. trips and flags when tax-free per diems wipe out domestic claims.
 */
export function calculateTl2Summary(entries = [], options = {}) {
  const rates = options.rates || DEFAULT_TL2_RATES;
  const usdToCad = Number(options.usdToCadRate) || rates.defaultUsdToCadRate || 1.40;
  const defaultHourlyPerDiemCad = Math.max(0, Number(options.defaultHourlyPerDiemCad) || 0);
  const defaultHourlyPerDiemUsd = Math.max(0, Number(options.defaultHourlyPerDiemUsd) || 0);
  const taxYear = Number(options.taxYear) || rates.taxYear || 2026;

  const trips = [];
  let caMeals = 0;
  let usMeals = 0;
  let caGrossCad = 0;
  let usGrossUsd = 0;
  let usGrossCad = 0;
  let caPerDiemCad = 0;
  let usPerDiemCad = 0;

  for (const e of entries) {
    if (!e || !e.date) continue;
    if (options.filterByTaxYear && !String(e.date).startsWith(String(taxYear))) continue;
    const away = Math.max(0, Number(e.awayHours) || 0);
    if (away < rates.hoursPerMeal) continue;

    const region = e.region === 'US' ? 'US' : 'CA';
    const meals = computeSimplifiedMeals(away, rates.hoursPerMeal, rates.mealRates[region].maxMealsPer24h);
    const rate = rates.mealRates[region].perMeal;

    const grossNative = +(meals * rate).toFixed(2);
    const grossCad = region === 'US' ? +(grossNative * usdToCad).toFixed(2) : grossNative;

    let perDiemCad = Math.max(0, Number(e.perDiemReceivedCad) || 0);
    if (perDiemCad === 0) {
      if (region === 'US' && defaultHourlyPerDiemUsd > 0) {
        perDiemCad = +(away * defaultHourlyPerDiemUsd * usdToCad).toFixed(2);
      } else if (defaultHourlyPerDiemCad > 0) {
        perDiemCad = +(away * defaultHourlyPerDiemCad).toFixed(2);
      }
    }

    const netBefore50Cad = +Math.max(0, grossCad - perDiemCad).toFixed(2);

    if (region === 'US') {
      usMeals += meals;
      usGrossUsd += grossNative;
      usGrossCad += grossCad;
      usPerDiemCad += perDiemCad;
    } else {
      caMeals += meals;
      caGrossCad += grossCad;
      caPerDiemCad += perDiemCad;
    }

    trips.push({
      date: e.date,
      summary: e.summary || 'Trip',
      region,
      awayHours: away,
      meals,
      grossNative,
      currency: rates.mealRates[region].currency,
      grossCad,
      perDiemCad,
      netBefore50Cad,
    });
  }

  const totalGrossCad = +(caGrossCad + usGrossCad).toFixed(2);
  const totalPerDiemCad = +(caPerDiemCad + usPerDiemCad).toFixed(2);
  const netClaimableBefore50Cad = +Math.max(0, totalGrossCad - totalPerDiemCad).toFixed(2);
  const line22900DeductionCad = +(netClaimableBefore50Cad * rates.deductionRate).toFixed(2);

  const caNetBefore50 = +Math.max(0, caGrossCad - caPerDiemCad).toFixed(2);
  const usNetBefore50 = +Math.max(0, usGrossCad - usPerDiemCad).toFixed(2);

  const warnings = [];
  if (caMeals > 0 && caPerDiemCad >= caGrossCad) {
    warnings.push(
      `Domestic per-diem check: Your tax-free Canadian per diems (CA$${caPerDiemCad.toFixed(2)}) meet or exceed the CRA domestic simplified max (CA$${caGrossCad.toFixed(2)} at CA$23/meal), leaving CA$0.00 net domestic claim. U.S. transborder trips (US$23/meal ≈ CA$${(23 * usdToCad).toFixed(2)}/meal) are where most airline pilots see net TL2 deductions.`
    );
  }
  warnings.push(
    'Employer signature required: CRA rejects Form TL2 unless your employer completes and signs Part 3 (Quebec residents also need Revenu Québec Form TP-66-V).'
  );

  return {
    taxYear,
    ratesVersion: rates.version,
    usdToCadRate: usdToCad,
    tripCount: trips.length,
    ca: {
      meals: caMeals,
      grossCad: +caGrossCad.toFixed(2),
      perDiemCad: +caPerDiemCad.toFixed(2),
      netBefore50Cad: caNetBefore50,
    },
    us: {
      meals: usMeals,
      grossUsd: +usGrossUsd.toFixed(2),
      grossCad: +usGrossCad.toFixed(2),
      perDiemCad: +usPerDiemCad.toFixed(2),
      netBefore50Cad: usNetBefore50,
    },
    totalGrossCad,
    totalPerDiemCad,
    netClaimableBefore50Cad,
    deductionRate: rates.deductionRate,
    line22900DeductionCad,
    warnings,
    trips,
  };
}

/**
 * Generate a 1-click CRA TL2 audit-ready CSV string.
 */
export function exportTl2Csv(summary) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    ['Date', 'Trip / Pairing', 'Region', 'Hours Away', 'Meals Eligible', 'Gross (Native)', 'Currency', 'Gross (CAD)', 'Tax-Free Per Diem (CAD)', 'Net Before 50% (CAD)'].map(esc).join(','),
  ];
  for (const t of summary.trips) {
    lines.push([
      t.date,
      t.summary,
      t.region,
      t.awayHours.toFixed(2),
      t.meals,
      t.grossNative.toFixed(2),
      t.currency,
      t.grossCad.toFixed(2),
      t.perDiemCad.toFixed(2),
      t.netBefore50Cad.toFixed(2),
    ].map(esc).join(','));
  }
  lines.push('');
  lines.push(['TOTAL', '', '', '', summary.ca.meals + summary.us.meals, '', 'CAD', summary.totalGrossCad.toFixed(2), summary.totalPerDiemCad.toFixed(2), summary.netClaimableBefore50Cad.toFixed(2)].map(esc).join(','));
  lines.push(['ESTIMATED LINE 22900 DEDUCTION (50%)', '', '', '', '', '', 'CAD', '', '', summary.line22900DeductionCad.toFixed(2)].map(esc).join(','));
  lines.push(['DISCLAIMER', 'Worksheet aid only — NOT tax advice. Employer must sign CRA Form TL2 Part 3 (QC: TP-66-V).'].map(esc).join(','));
  return lines.join('\n');
}
