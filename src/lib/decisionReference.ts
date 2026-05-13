/**
 * Reference subclasses for UI copy (safe water uses vs water-damage / leakage classes).
 * Aligned with project analysis fields: leak_pred, safe_pred, chemistry, flow, ML/rule classes.
 */

import { THRESHOLDS, classifySensorReading, type SensorReading } from '@/lib/sensorData';

export type SafeWaterSubclass = {
  waterClass: string;
  waterType: string;
  description: string;
  safeUsageApplications: string;
  safetyNotes: string;
};

export type LeakageSubclass = {
  waterDamageClass: string;
  waterType: string;
  sourceOfLeakage: string;
  whenLeakageUsuallyOccurs: string;
  canTheWaterBeUsed: string;
  recommendedUsage: string;
  safetyLevel: string;
};

const SAFE_TABLE: SafeWaterSubclass[] = [
  {
    waterClass: 'Safe Drinking Water',
    waterType: 'Potable Water',
    description: 'Water treated and safe for human consumption.',
    safeUsageApplications: 'Drinking, cooking, food preparation, brushing teeth, personal hygiene.',
    safetyNotes: 'Safest option for daily use.',
  },
  {
    waterClass: 'Safe Drinking Water',
    waterType: 'Mineral Water',
    description: 'Natural spring water containing minerals.',
    safeUsageApplications: 'Drinking and hydration.',
    safetyNotes: 'Safe in moderation; mineral levels may vary.',
  },
  {
    waterClass: 'Safe Drinking Water',
    waterType: 'Alkaline Water',
    description: 'Water with higher pH (typically 8–9).',
    safeUsageApplications: 'Hydration and drinking.',
    safetyNotes: 'Excessive use may affect stomach acidity.',
  },
  {
    waterClass: 'Conditionally Safe Water',
    waterType: 'Well Water',
    description: 'Groundwater collected from private wells.',
    safeUsageApplications: 'Drinking, cooking, irrigation, household use (after verification).',
    safetyNotes: 'Must be tested regularly for bacteria, chemicals, and contaminants.',
  },
  {
    waterClass: 'Domestic Safe Water Use',
    waterType: 'Potable Water',
    description: 'Treated water for household needs.',
    safeUsageApplications: 'Bathing, laundry, cleaning, sanitation.',
    safetyNotes: 'Commonly used in homes.',
  },
  {
    waterClass: 'Agricultural Safe Water Use',
    waterType: 'Well Water / Treated Water',
    description: 'Water used for farming and gardens.',
    safeUsageApplications: 'Irrigation, livestock watering, gardening.',
    safetyNotes: 'Should be free from harmful chemicals.',
  },
  {
    waterClass: 'Industrial & Household Use',
    waterType: 'Treated Water',
    description: 'Water processed for non-drinking purposes.',
    safeUsageApplications: 'Cleaning, manufacturing, flushing toilets.',
    safetyNotes: 'Quality depends on treatment level.',
  },
];

const LEAK_TABLE: LeakageSubclass[] = [
  {
    waterDamageClass: 'Category 1',
    waterType: 'Clean Water (White Water)',
    sourceOfLeakage: 'Broken pipe, sink supply line, broken water heater',
    whenLeakageUsuallyOccurs: 'Pipe cracks, plumbing failure, loose connections, appliance malfunction',
    canTheWaterBeUsed: 'Yes, if collected immediately before contamination',
    recommendedUsage: 'Cleaning floors, flushing toilets, limited household cleaning',
    safetyLevel: 'Low contamination risk',
  },
  {
    waterDamageClass: 'Category 1',
    waterType: 'Clean Water (White Water)',
    sourceOfLeakage: 'Rainwater from clean roof systems',
    whenLeakageUsuallyOccurs: 'Heavy rain or drainage overflow',
    canTheWaterBeUsed: 'Yes, after basic filtration',
    recommendedUsage: 'Irrigation, washing vehicles, cleaning',
    safetyLevel: 'Generally safe for non-drinking purposes',
  },
  {
    waterDamageClass: 'Category 2',
    waterType: 'Greywater',
    sourceOfLeakage: 'Washing machine overflow',
    whenLeakageUsuallyOccurs: 'Drain blockage, hose damage, machine overload',
    canTheWaterBeUsed: 'Limited use only',
    recommendedUsage: 'Irrigation (non-food plants), toilet flushing',
    safetyLevel: 'Moderate contamination risk',
  },
  {
    waterDamageClass: 'Category 2',
    waterType: 'Greywater',
    sourceOfLeakage: 'Dishwasher overflow',
    whenLeakageUsuallyOccurs: 'Clogged drainage, pump failure',
    canTheWaterBeUsed: 'Limited use only',
    recommendedUsage: 'Cleaning outdoor surfaces or flushing toilets',
    safetyLevel: 'Contains detergents and bacteria',
  },
  {
    waterDamageClass: 'Category 2',
    waterType: 'Greywater',
    sourceOfLeakage: 'Toilet overflow containing urine only',
    whenLeakageUsuallyOccurs: 'Plumbing blockage or excessive flushing',
    canTheWaterBeUsed: 'Not recommended for direct human contact',
    recommendedUsage: 'Possible sanitation use after treatment',
    safetyLevel: 'Bacterial contamination possible',
  },
  {
    waterDamageClass: 'Category 3',
    waterType: 'Blackwater',
    sourceOfLeakage: 'Sewage backup',
    whenLeakageUsuallyOccurs: 'Sewer blockage, septic tank overflow',
    canTheWaterBeUsed: 'No',
    recommendedUsage: 'Should not be reused',
    safetyLevel: 'Extremely hazardous',
  },
  {
    waterDamageClass: 'Category 3',
    waterType: 'Blackwater',
    sourceOfLeakage: 'River floodwater',
    whenLeakageUsuallyOccurs: 'Flooding, storms, drainage failure',
    canTheWaterBeUsed: 'No',
    recommendedUsage: 'No safe domestic use',
    safetyLevel: 'Contains pathogens and chemicals',
  },
  {
    waterDamageClass: 'Category 3',
    waterType: 'Blackwater',
    sourceOfLeakage: 'Seawater intrusion',
    whenLeakageUsuallyOccurs: 'Coastal flooding, storms, tsunamis',
    canTheWaterBeUsed: 'No for household use',
    recommendedUsage: 'Only industrial desalination after treatment',
    safetyLevel: 'High salt and contamination levels',
  },
];

export type ReadingLike = {
  ph_value: number;
  turbidity_ntu: number;
  tds_ppm: number;
  flow_l_s: number;
  leak_pred?: boolean;
  safe_pred?: boolean;
  leak_prob?: number;
  safe_prob?: number;
  ml_classification?: string;
  rule_classification?: string;
  quality_use?: { use: string; label: string; why: string[] };
};

function isCritical(rec: ReadingLike): boolean {
  const m = String(rec.ml_classification ?? '');
  const r = String(rec.rule_classification ?? '');
  return m.includes('CRITICAL') || r.includes('CRITICAL');
}

function chemistryBad(rec: ReadingLike): boolean {
  const ph = rec.ph_value;
  const tu = rec.turbidity_ntu;
  const tds = rec.tds_ppm;
  return ph < 6.5 || ph > 8.5 || tu > 5 || tds > 500;
}

function chemistryModerate(rec: ReadingLike): boolean {
  const ph = rec.ph_value;
  const tu = rec.turbidity_ntu;
  return (ph < 6.5 || ph > 8.5 || tu > 3.5 || rec.tds_ppm > 300) && !chemistryBad(rec);
}

/** Caution / non-potable profile from chemistry alone (no fixed “well water” default). */
export function resolveCautionSafeProfile(rec: ReadingLike): SafeWaterSubclass {
  if (rec.turbidity_ntu > 40 || rec.tds_ppm > 900) {
    return SAFE_TABLE[6];
  }
  if (rec.turbidity_ntu > 15 || rec.tds_ppm > 650) {
    return SAFE_TABLE[5];
  }
  if (rec.ph_value >= 8.0 && rec.ph_value <= 9.2 && rec.turbidity_ntu <= 4) {
    return SAFE_TABLE[2];
  }
  if (rec.tds_ppm >= 200 && rec.tds_ppm <= 550 && rec.ph_value >= 6.5 && rec.ph_value <= 8.5 && rec.turbidity_ntu <= 4) {
    return SAFE_TABLE[1];
  }
  if (rec.turbidity_ntu > 5 && rec.turbidity_ntu <= 15) {
    return SAFE_TABLE[5];
  }
  if (rec.ph_value < 6.5 || rec.ph_value > 8.5) {
    return SAFE_TABLE[3];
  }
  return SAFE_TABLE[4];
}

function buildLiveQualityWhy(reading: SensorReading, cls: string): ReadingLike['quality_use'] {
  const why: string[] = [];
  if (reading.pH < THRESHOLDS.pH.min || reading.pH > THRESHOLDS.pH.max) {
    why.push(`pH ${reading.pH.toFixed(2)} outside safe band (${THRESHOLDS.pH.min}–${THRESHOLDS.pH.max})`);
  }
  if (reading.turbidityNTU > THRESHOLDS.turbidityNTU.safeMax) {
    why.push(`Turbidity ${reading.turbidityNTU.toFixed(1)} NTU above safe max (${THRESHOLDS.turbidityNTU.safeMax})`);
  }
  if (reading.tdsPPM > THRESHOLDS.tdsPPM.safeMax) {
    why.push(`TDS ${Math.round(reading.tdsPPM)} ppm above safe max (${THRESHOLDS.tdsPPM.safeMax})`);
  }
  if (reading.leakDetected || reading.flowLS > THRESHOLDS.flowLS.leakThreshold) {
    why.push(`Flow ${reading.flowLS.toFixed(3)} L/s suggests possible leak (threshold ${THRESHOLDS.flowLS.leakThreshold} L/s)`);
  }
  if (why.length === 0 && cls !== 'SAFE_WATER') {
    why.push(`Firmware class ${cls.replace(/_/g, ' ')} — see live thresholds in project notes.`);
  }
  let label = 'Review before use';
  if (reading.waterStatus === 'warning') label = 'Quality warning';
  if (reading.waterStatus === 'danger') label = 'Not safe to drink';
  const use = cls === 'SAFE_WATER' ? 'POTABLE' : 'CONDITIONAL';
  return { use, label, why: why.length ? why : ['Current sensor mix does not meet strict drinking-water limits.'] };
}

/** Map live firmware reading → same shape as Python report row for shared resolvers / UI. */
export function sensorReadingToReadingLike(reading: SensorReading): ReadingLike {
  const cls = classifySensorReading(reading);
  const leak_pred = cls === 'LEAK_DETECTED' || cls === 'CRITICAL_CONDITION';
  const safe_pred = cls === 'SAFE_WATER';
  return {
    ph_value: reading.pH,
    turbidity_ntu: reading.turbidityNTU,
    tds_ppm: reading.tdsPPM,
    flow_l_s: reading.flowLS,
    leak_pred,
    safe_pred,
    leak_prob: leak_pred ? 0.85 : reading.leakDetected ? 0.6 : 0.05,
    safe_prob: safe_pred ? 0.85 : 0.1,
    ml_classification: cls,
    rule_classification: cls,
    quality_use: buildLiveQualityWhy(reading, cls),
  };
}

/** Pick safe-water subclass from sensor + quality hints. */
export function resolveSafeWaterSubclass(rec: ReadingLike): SafeWaterSubclass {
  const use = String(rec.quality_use?.use ?? '').toUpperCase();
  const label = String(rec.quality_use?.label ?? '');

  if (rec.ph_value >= 8 && rec.ph_value <= 9.2 && rec.turbidity_ntu <= 2.5) {
    return SAFE_TABLE[2];
  }
  if (rec.tds_ppm >= 180 && rec.tds_ppm <= 500 && rec.ph_value >= 6.5 && rec.ph_value <= 8.5 && rec.turbidity_ntu <= 3) {
    return SAFE_TABLE[1];
  }
  if (use.includes('NON_POTABLE') || label.toLowerCase().includes('non-drinking') || label.toLowerCase().includes('household')) {
    return SAFE_TABLE[6];
  }
  if (use.includes('IRRIGATION') || label.toLowerCase().includes('irrigation')) {
    return SAFE_TABLE[5];
  }
  if (use.includes('CONDITIONAL') || label.toLowerCase().includes('well')) {
    return SAFE_TABLE[3];
  }
  if (use.includes('BATHING') || label.toLowerCase().includes('domestic')) {
    return SAFE_TABLE[4];
  }
  return SAFE_TABLE[0];
}

/** Pick water-damage / leakage subclass from severity signals. */
export function resolveLeakageSubclass(rec: ReadingLike): LeakageSubclass {
  const leakP = typeof rec.leak_prob === 'number' && Number.isFinite(rec.leak_prob) ? rec.leak_prob : 0;
  const strong = leakP >= 0.75 || isCritical(rec);

  if (isCritical(rec) && chemistryBad(rec)) {
    return LEAK_TABLE[5];
  }
  if (strong && (rec.turbidity_ntu > 4.5 || rec.tds_ppm > 400)) {
    return LEAK_TABLE[6];
  }
  if (strong && (rec.tds_ppm > 350 || rec.ph_value > 8.6)) {
    return LEAK_TABLE[7];
  }
  if (chemistryModerate(rec) || (rec.flow_l_s > 0.15 && rec.turbidity_ntu > 2.8)) {
    if (rec.turbidity_ntu > rec.flow_l_s * 2) {
      return LEAK_TABLE[3];
    }
    return LEAK_TABLE[2];
  }
  if (rec.turbidity_ntu > 3 && rec.flow_l_s < 0.2) {
    return LEAK_TABLE[4];
  }
  return LEAK_TABLE[0];
}

export type DecisionBranch = 'safe' | 'leak' | 'caution';

export function decisionBranch(rec: ReadingLike): DecisionBranch {
  const rule = String(rec.rule_classification ?? '');
  if (rec.leak_pred || rule.includes('LEAK_DETECT')) return 'leak';
  if (rec.safe_pred) return 'safe';
  return 'caution';
}

export function resolveDecisionPresentation(rec: ReadingLike): {
  branch: DecisionBranch;
  safe?: SafeWaterSubclass;
  leak?: LeakageSubclass;
  cautionTitle: string;
  cautionDetail: string;
} {
  const branch = decisionBranch(rec);
  if (branch === 'leak') {
    return { branch, leak: resolveLeakageSubclass(rec), cautionTitle: '', cautionDetail: '' };
  }
  if (branch === 'safe') {
    return { branch, safe: resolveSafeWaterSubclass(rec), cautionTitle: '', cautionDetail: '' };
  }
  const why = Array.isArray(rec.quality_use?.why) ? rec.quality_use!.why.join(' ') : '';
  const profile = resolveCautionSafeProfile(rec);
  return {
    branch,
    safe: profile,
    cautionTitle: 'Quality concern — conditional use',
    cautionDetail:
      why ||
      'Chemistry or flow does not meet strict drinking-water criteria. Treat as conditionally safe until retested or remediated.',
  };
}

/** Full safe-water taxonomy for reference tables (UI). */
export const SAFE_WATER_REFERENCE_ROWS: readonly SafeWaterSubclass[] = SAFE_TABLE;

/** Full leakage / water-damage taxonomy for reference tables (UI). */
export const LEAKAGE_REFERENCE_ROWS: readonly LeakageSubclass[] = LEAK_TABLE;

export function humanizeModelName(key: string | undefined | null): string {
  if (!key) return '—';
  if (key === 'random_forest') return 'Random Forest classifier';
  if (key === 'logistic_regression') return 'Logistic Regression classifier';
  return key.replace(/_/g, ' ');
}
