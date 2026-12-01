import type { Attraction, Interest, PlanItem } from '../types';
import { distanceKm } from './geo';
import { RAIN_LIKELY } from './picks';
import { formatHour, isOpenAt, rainAt } from './plan';

export interface Preference {
  setting?: 'indoor' | 'outdoor';
  interest?: Interest;
  free?: boolean;
  cheaper?: boolean;
  near?: boolean;
}

export interface Issue {
  kind: 'conflict' | 'closed' | 'rain' | 'far';
  attractionId: string;
  message: string;
}

const FAR_KM = 30;

export function parsePreference(text: string): Preference {
  const t = text.toLowerCase();
  const p: Preference = {};
  if (/(indoor|inside|air.?con|shelter)/.test(t)) p.setting = 'indoor';
  if (/(outdoor|outside|open air)/.test(t)) p.setting = 'outdoor';
  if (/\bfree\b/.test(t)) p.free = true;
  if (/(cheap|budget|less money)/.test(t)) p.cheaper = true;
  if (/(near|close|nearby)/.test(t)) p.near = true;
  if (/(beach|sea)/.test(t)) p.interest = 'beach';
  else if (/(shop|mall)/.test(t)) p.interest = 'shopping';
  else if (/(culture|museum|heritage|temple)/.test(t)) p.interest = 'culture';
  else if (/(nature|park|farm|forest|waterfall)/.test(t)) p.interest = 'nature';
  return p;
}

export function describePreference(p: Preference): string {
  const parts = [
    p.setting,
    p.interest,
    p.free ? 'free' : null,
    p.cheaper ? 'cheaper' : null,
    p.near ? 'nearby' : null,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'no preference';
}

export function analyze(items: PlanItem[], all: Attraction[]): Issue[] {
  const issues: Issue[] = [];
  const byId = new Map(all.map((a) => [a.id, a]));
  const sorted = [...items].sort((x, y) => x.hour - y.hour);
  const seen = new Map<number, string>();

  sorted.forEach((it, idx) => {
    const a = byId.get(it.attractionId);
    if (!a) return;
    const when = formatHour(it.hour);

    if (!isOpenAt(a, it.hour)) {
      issues.push({ kind: 'closed', attractionId: a.id, message: `${a.name} is closed at ${when}.` });
    }
    if (a.setting === 'outdoor' && rainAt(it.hour) >= RAIN_LIKELY) {
      issues.push({
        kind: 'rain',
        attractionId: a.id,
        message: `${a.name} is outdoors with ${rainAt(it.hour)}% rain at ${when}.`,
      });
    }
    if (seen.has(it.hour)) {
      issues.push({
        kind: 'conflict',
        attractionId: a.id,
        message: `${a.name} overlaps another stop at ${when}.`,
      });
    }
    seen.set(it.hour, a.id);

    const prev = idx > 0 ? byId.get(sorted[idx - 1].attractionId) : null;
    if (prev && it.hour - sorted[idx - 1].hour <= 1 && distanceKm(prev, a) > FAR_KM) {
      issues.push({
        kind: 'far',
        attractionId: a.id,
        message: `${prev.name} to ${a.name} is about ${Math.round(distanceKm(prev, a))} km in under an hour.`,
      });
    }
  });
  return issues;
}

// Best free, open hour for a place. Outdoor avoids rain; everything prefers staying close to `near`.
function bestHour(a: Attraction, taken: Set<number>, near: number): number | null {
  let best: number | null = null;
  let bestScore = Infinity;
  for (let h = 8; h <= 21; h++) {
    if (taken.has(h) || !isOpenAt(a, h)) continue;
    const score = (a.setting === 'outdoor' ? rainAt(h) : 0) + Math.abs(h - near) * 3;
    if (score < bestScore) {
      bestScore = score;
      best = h;
    }
  }
  return best;
}

// Replacement for `from`, open at `hour`, ranked by fit to the preference.
export function findReplacement(
  from: Attraction,
  hour: number,
  all: Attraction[],
  usedIds: Set<string>,
  pref: Preference = {},
  wetHour = false
): Attraction | null {
  const wantSetting = pref.setting ?? (wetHour ? 'indoor' : undefined);
  const cands = all.filter((a) => a.id !== from.id && !usedIds.has(a.id) && isOpenAt(a, hour));
  if (cands.length === 0) return null;

  const scored = cands.map((a) => {
    let s = distanceKm(from, a) * (pref.near ? 3 : 1);
    if (wantSetting && a.setting !== wantSetting) s += 200;
    if (pref.interest && a.interest !== pref.interest) s += 150;
    else if (!pref.interest && a.interest !== from.interest) s += 10;
    if (pref.free && a.priceMYR > 0) s += 120;
    if (pref.cheaper && a.priceMYR >= from.priceMYR) s += 60;
    if (a.setting === 'outdoor' && rainAt(hour) >= RAIN_LIKELY) s += 200;
    return { a, s };
  });
  scored.sort((x, y) => x.s - y.s);
  return scored[0].a;
}

export function repair(
  items: PlanItem[],
  all: Attraction[]
): { items: PlanItem[]; changes: string[] } {
  const byId = new Map(all.map((a) => [a.id, a]));
  const out = [...items].sort((x, y) => x.hour - y.hour).map((i) => ({ ...i }));
  const changes: string[] = [];

  for (let i = 0; i < out.length; i++) {
    const a = byId.get(out[i].attractionId);
    if (!a) continue;
    const hour = out[i].hour;
    const others = out.filter((_, j) => j !== i);
    const taken = new Set(others.map((o) => o.hour));

    const closed = !isOpenAt(a, hour);
    const clash = taken.has(hour);
    const wet = a.setting === 'outdoor' && rainAt(hour) >= RAIN_LIKELY;
    if (!closed && !clash && !wet) continue;

    // 1. Try moving the same place
    const h = bestHour(a, taken, hour);
    const fixes =
      h !== null && isOpenAt(a, h) && (!wet || rainAt(h) < RAIN_LIKELY || rainAt(h) < rainAt(hour));
    if (h !== null && fixes) {
      out[i].hour = h;
      changes.push(`Moved ${a.name} from ${formatHour(hour)} to ${formatHour(h)}.`);
      continue;
    }

    // 2. Otherwise swap the place
    const used = new Set(out.map((o) => o.attractionId));
    let target = hour;
    if (taken.has(target)) {
      for (let k = 8; k <= 21; k++) if (!taken.has(k)) { target = k; break; }
    }
    const rep = findReplacement(a, target, all, used, {}, wet || rainAt(target) >= RAIN_LIKELY);
    if (rep) {
      out[i] = { attractionId: rep.id, hour: target };
      changes.push(`Swapped ${a.name} for ${rep.name} at ${formatHour(target)}.`);
    } else {
      changes.push(`Could not fix ${a.name} at ${formatHour(hour)}.`);
    }
  }
  return { items: out, changes };
}