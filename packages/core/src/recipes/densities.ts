// Typical densities in grams per millilitre, for converting an ingredient between weight and volume. They
// are kitchen averages (flour alone varies by a fifth with how the cup is filled), so every result that
// uses one is shown as approximate. Extension: schema.org has no term for a conversion factor.
export const DENSITIES = {
  water: 1,
  milk: 1.03,
  oil: 0.92,
  butter: 0.96,
  honey: 1.42,
  plainFlour: 0.53,
  granulatedSugar: 0.85,
  brownSugar: 0.93,
  icingSugar: 0.51,
  rice: 0.78,
  oats: 0.38,
  cocoa: 0.42,
  salt: 1.2,
} as const;

export type DensityIngredient = keyof typeof DENSITIES;
