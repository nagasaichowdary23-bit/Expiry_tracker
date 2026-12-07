export type ExpiryStatus =
  | 'missing'
  | 'expired'
  | 'expiring_today'
  | 'expiring_very_soon'
  | 'expiring_soon'
  | 'safe';

export interface ExpiryClassification {
  status: ExpiryStatus;
  daysRemaining: number | null;
  label: string;
}

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getTodayInTimezone(timezone = 'UTC'): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'UTC';
  // en-CA yields YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function parseYmdToUtcMs(ymd: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

export function computeDaysRemaining(expiryDate: string | null | undefined, timezone = 'UTC'): number | null {
  if (!expiryDate) return null;
  const expMs = parseYmdToUtcMs(expiryDate);
  if (expMs === null) return null;
  const todayStr = getTodayInTimezone(timezone);
  const todayMs = parseYmdToUtcMs(todayStr);
  if (todayMs === null) return null;
  return Math.round((expMs - todayMs) / 86_400_000);
}

export function classifyExpiry(expiryDate: string | null | undefined, timezone = 'UTC'): ExpiryClassification {
  const daysRemaining = computeDaysRemaining(expiryDate, timezone);
  if (daysRemaining === null) {
    return { status: 'missing', daysRemaining: null, label: 'No expiry date' };
  }
  if (daysRemaining < 0) {
    const abs = Math.abs(daysRemaining);
    return {
      status: 'expired',
      daysRemaining,
      label: abs === 1 ? 'Expired 1 day ago' : `Expired ${abs} days ago`,
    };
  }
  if (daysRemaining === 0) {
    return { status: 'expiring_today', daysRemaining: 0, label: 'Expiring today' };
  }
  if (daysRemaining <= 3) {
    return {
      status: 'expiring_very_soon',
      daysRemaining,
      label: daysRemaining === 1 ? 'Expires tomorrow' : `Expires in ${daysRemaining} days`,
    };
  }
  if (daysRemaining <= 7) {
    return {
      status: 'expiring_soon',
      daysRemaining,
      label: `Expires in ${daysRemaining} days`,
    };
  }
  return {
    status: 'safe',
    daysRemaining,
    label: `Safe · ${daysRemaining} days left`,
  };
}
