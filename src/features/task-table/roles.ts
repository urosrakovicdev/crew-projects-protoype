export interface Role {
  name: string
  /** EUR per hour. `null` for external parties that aren't billed hourly. */
  rate: number | null
}

/**
 * Role catalog. Rates are stored with more precision than shown (EUR/h is displayed with
 * 2 decimals) — these values reproduce every price in the design to the cent.
 */
export const ROLES: Role[] = [
  { name: 'Account Director', rate: 37.46 },
  { name: 'Account Manager', rate: 26.87 },
  { name: 'Account Executive', rate: 23.34 },
  { name: 'Account Trainee', rate: 10 },
  { name: 'Creative Director', rate: 35.31 },
  { name: 'Art Director', rate: 33.2932 },
  { name: 'Strategic Planner', rate: 33.293 },
  { name: 'Copywriter', rate: 29.391 },
  { name: 'Senior Designer', rate: 28.7557 },
  { name: 'Graphic Designer', rate: 24.8547 },
  { name: 'DTP', rate: 25.36 },
  { name: '3D dizajner', rate: null },
  { name: 'Dobavljač', rate: null },
  { name: 'Dobavljač / spoljni trošak', rate: null },
  { name: 'Kurir / spoljni trošak', rate: null },
  { name: 'Klijent', rate: null },
]

const RATE_BY_ROLE = new Map(ROLES.map((r) => [r.name, r.rate]))

export function rateFor(role: string): number | null {
  return RATE_BY_ROLE.get(role) ?? null
}

/** Price in EUR, rounded to cents. `null` when there's no estimate or the role has no rate. */
export function priceFor(role: string, estimateMinutes: number | null): number | null {
  const rate = rateFor(role)
  if (rate === null || estimateMinutes === null) return null
  return Math.round((estimateMinutes / 60) * rate * 100) / 100
}
