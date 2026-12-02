import type { Attraction as CoreAttraction } from '@weathertrip/core';
import type { Attraction, Interest } from '../types';

const INTEREST: Record<string, Interest> = {
  'Water & Beaches': 'beach',
  Shopping: 'shopping',
  'Food & Dining': 'shopping',
  Entertainment: 'shopping',
  'Culture & Heritage': 'culture',
  'Religious Sites': 'culture',
  Nature: 'nature',
  'Adventure & Outdoor': 'nature',
  'Wildlife & Animals': 'nature',
  'Relaxation & Wellness': 'nature',
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const hhmm = (t: string | null, fallback: string) => (t ? t.slice(0, 5) : fallback);

export function toMobileAttraction(a: CoreAttraction): Attraction {
  // Today's weekday in Kuala Lumpur, not the device's
  const today = DAYS[new Date(Date.now() + 8 * 3600 * 1000).getUTCDay()];
  const hours = a.operatingHours.find((h) => h.days.includes(today as never));
  const extra = a as unknown as { description?: string | null; address?: string | null };

  return {
    id: a.id,
    name: a.name,
    interest: INTEREST[a.categories[0]] ?? 'nature',
    setting: a.environment === 'indoor' ? 'indoor' : 'outdoor', // mixed -> outdoor
    latitude: a.latitude,
    longitude: a.longitude,
    priceMYR: a.entranceFee ?? 0,
    opensAt: hours && !hours.isClosed ? hhmm(hours.openTime, '00:00') : '00:00',
    closesAt: hours && !hours.isClosed ? hhmm(hours.closeTime, '23:59') : '23:59',
    timezone: 'Asia/Kuala_Lumpur',
    description: extra.description ?? undefined,
    address: extra.address ?? undefined,
    categoryLabel: a.categories[0],
  };
}