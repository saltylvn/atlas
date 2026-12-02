// The one pay rule (owner's decision, 30 Nov 2026). Before this, some places said a job reached
// your target when the middle of its range did and others when the top did.
//   topReaches      a range reaches your target when its TOP does
//   paysAboveLevel  a range pays above your level when its BOTTOM is 1.5 times your target
// Median pay figures stay midpoints: they are statistics, not this rule. Pure.

/** A posting whose lowest posted pay is this many times your target is almost always a senior role. */
export const SENIOR_PAY_FACTOR = 1.5;

/** True when the top of the stated pay reaches the target. No target (0) or no pay never reaches. */
export function topReaches(payMax: number | null | undefined, target: number): boolean {
  return target > 0 && payMax != null && payMax >= target;
}

/** True when the bottom of the stated pay is far above the target (SENIOR_PAY_FACTOR times it). */
export function paysAboveLevel(payMin: number | null | undefined, target: number): boolean {
  return target > 0 && payMin != null && payMin >= target * SENIOR_PAY_FACTOR;
}
