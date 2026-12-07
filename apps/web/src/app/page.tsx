"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

interface AttractionRow {
  id: string;
  poi_code?: string;
  name: string;
  description?: string;
  state_or_territory?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  categories?: string | string[];
  environment?: string;
  weather_considerations?: string | string[];
  entrance_fee?: number;
  spending_min?: number;
  spending_max?: number;
}

interface PlanStop {
  hour: number;
  attractionId: string;
}

interface DayWeather {
  date: string;
  maxTemp: number;
  minTemp: number;
  condition: string;
  rainChance: number;
  summary?: string;
  noForecast?: boolean;
}

interface HourlyPoint {
  hour: number;
  temperature: number | null;
  rainProbability: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  thunderstorm: boolean;
}

interface ItineraryDay {
  stops: PlanStop[];
  weather?: DayWeather;
}

interface StayInfo {
  id: string;
  name: string;
  type: string;
}

interface ItineraryPlanShape {
  days?: ItineraryDay[];
  items?: PlanStop[];
  stay?: StayInfo;
}

interface AccommodationRow {
  id: string;
  name?: string | null;
  accommodation_type?: string | null;
  latitude?: number;
  longitude?: number;
  district?: string | null;
  state?: string | null;
  address?: string | null;
  check_in_time?: string | null;
  check_out_time?: string | null;
}

interface ItineraryRow {
  id: string;
  user_id: string;
  title: string;
  start_date?: string | null;
  end_date?: string | null;
  plan: ItineraryPlanShape | string;
  created_at?: string;
}

interface PackingState {
  checked: Record<string, boolean>;
  custom: string[];
  hidden: string[];
  ai: string[];
}

interface BackendStatus {
  clientReady: boolean;
  attractionsCount: number;
  forecastMode: "idle" | "edge" | "table" | "fallback" | "error";
  forecastDetail: string;
  explainMode: "idle" | "edge" | "fallback" | "error";
  explainDetail: string;
}

const PACKING_STORAGE_KEY = "@climatrip/packing";
const USD_RATE = 0.22;
const RAIN_LIKELY = 70;
const CANDIDATE_HOURS = [9, 11, 13, 15, 17];
type PlanMode = "saved" | "ai" | "mix";
interface FixNote {
  tone: "ok" | "warn" | "info";
  text: string;
}
interface FixChange {
  id: string;
  withId?: string;
  day?: number;
  hour?: number;
  mine: boolean;
  reason: string;
}
interface FixProposal {
  sig: string;
  changes: FixChange[];
}
const VISIT_MIN = 60; // minutes spent at each stop
const TRAVEL_MIN_PER_KM = 2; // ~30 km/h door to door, including road detours

type PlaceStatus = "will_go" | "in_progress" | "visited" | "blacklist";

const PLACE_STATUS_OPTIONS: { id: PlaceStatus; label: string; style: string }[] = [
  { id: "will_go", label: "Will go", style: "bg-sky-100 text-sky-800 ring-sky-300" },
  { id: "in_progress", label: "In progress", style: "bg-amber-100 text-amber-900 ring-amber-300" },
  { id: "visited", label: "Visited", style: "bg-emerald-100 text-emerald-800 ring-emerald-300" },
  { id: "blacklist", label: "Blacklist", style: "bg-red-100 text-red-700 ring-red-300" },
];
const PLACE_STATUS_STORAGE_PREFIX = "@climatrip/place-status/";

const INTRO_TABS = [
  {
    id: "calendar",
    badge: "Calendar Range",
    title: "Drag or Pick Dates (Day 1 to Day N)",
    subtitle:
      "Choose your departure date and drag across calendar days to set your exact trip window.",
    sampleMetric: "Day 1 → Day 3 • Auto Sync",
    sampleDetail:
      "See both start and end dates clearly, and adjust trip length in one click or drag.",
    accent: "from-sky-600 to-cyan-500",
  },
  {
    id: "shield",
    badge: "Weather Shield",
    title: "Dodge Rainy Hours Automatically",
    subtitle:
      "Outdoor stops during heavy rain windows can be shifted to drier hours.",
    sampleMetric: "Rain-Smart Timing",
    sampleDetail:
      "Balances indoor, mixed, and outdoor stops so afternoon showers don't slow you down.",
    accent: "from-emerald-600 to-teal-500",
  },
  {
    id: "packing",
    badge: "Trip Toolkit",
    title: "Packing List, Fees & Saved Trips",
    subtitle:
      "Get weather-aware packing items, toggle MYR/USD fees, and save plans to your account.",
    sampleMetric: "MYR / USD + Cloud Sync",
    sampleDetail:
      "Keep custom packing items and revisit saved itineraries anytime.",
    accent: "from-amber-600 to-orange-500",
  },
] as const;

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function addDaysIso(startIso: string, addDays: number): string {
  if (!isValidIsoDate(startIso)) return startIso;
  const base = new Date(`${startIso}T00:00:00`);
  base.setDate(base.getDate() + addDays);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getInclusiveTripDays(startIso: string, endIso: string): number | null {
  if (!isValidIsoDate(startIso) || !isValidIsoDate(endIso)) return null;
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  const msPerDay = 86_400_000;
  return Math.round((end.getTime() - start.getTime()) / msPerDay) + 1;
}

function formatShortDay(isoDate: string): { weekday: string; dayNum: string } {
  if (!isValidIsoDate(isoDate)) return { weekday: "Day", dayNum: isoDate };
  const dt = new Date(`${isoDate}T00:00:00`);
  return {
    weekday: dt.toLocaleDateString("en-US", { weekday: "short" }),
    dayNum: dt.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  };
}

function parseStringArray(val?: string | string[]): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String);
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed.map(String) : [val];
  } catch {
    return [val];
  }
}

function normalizePacking(p?: Partial<PackingState> | null): PackingState {
  return {
    checked: p?.checked ?? {},
    custom: Array.isArray(p?.custom) ? (p!.custom as string[]) : [],
    hidden: Array.isArray(p?.hidden) ? (p!.hidden as string[]) : [],
    ai: Array.isArray(p?.ai) ? (p!.ai as string[]) : [],
  };
}

function parsePlanDays(plan: ItineraryRow["plan"]): ItineraryDay[] {
  let p: ItineraryPlanShape | null = null;
  if (typeof plan === "string") {
    try {
      p = JSON.parse(plan) as ItineraryPlanShape;
    } catch {
      p = null;
    }
  } else {
    p = plan;
  }
  if (!p) return [];
  if (Array.isArray(p.days)) return p.days;
  if (Array.isArray(p.items)) return [{ stops: p.items }];
  return [];
}

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
}

const FORECAST_DAY_START = 7;
const FORECAST_DAY_END = 20;

// One day's summary from its hourly forecast. The day's rain chance is the
// highest hourly chance between 7 AM and 8 PM, when people are out.
function summarizeDay(
  date: string,
  hours?: Record<number, HourlyPoint>
): DayWeather {
  const all = hours ? Object.values(hours) : [];
  const daytime = all.filter(
    (p) => p.hour >= FORECAST_DAY_START && p.hour <= FORECAST_DAY_END
  );
  const withRain = daytime.filter((p) => p.rainProbability !== null);

  if (withRain.length === 0) {
    return {
      date,
      maxTemp: 0,
      minTemp: 0,
      condition: "No forecast yet",
      rainChance: 0,
      summary: "The forecast does not reach this day yet.",
      noForecast: true,
    };
  }

  let peak = withRain[0];
  for (const p of withRain) {
    if ((p.rainProbability ?? 0) > (peak.rainProbability ?? 0)) peak = p;
  }
  const rainChance = Math.round(peak.rainProbability ?? 0);
  const temps = all
    .map((p) => p.temperature)
    .filter((t): t is number => t !== null);
  const thunder = daytime.some((p) => p.thunderstorm);

  const condition = thunder
    ? "Thunderstorms"
    : rainChance >= 70
    ? "Rainy"
    : rainChance >= 50
    ? "Showers likely"
    : rainChance >= 30
    ? "Chance of showers"
    : "Mostly dry";

  return {
    date,
    maxTemp: temps.length ? Math.round(Math.max(...temps)) : 0,
    minTemp: temps.length ? Math.round(Math.min(...temps)) : 0,
    condition,
    rainChance,
    summary:
      rainChance >= 30
        ? `Highest rain risk around ${formatHour(peak.hour)} (${rainChance}%).`
        : "Low rain risk through the day.",
  };
}

function envBadgeStyle(env?: string): string {
  switch ((env || "").toLowerCase()) {
    case "indoor":
      return "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200";
    case "outdoor":
      return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
    case "mixed":
      return "bg-amber-50 text-amber-800 ring-1 ring-amber-200";
    default:
      return "bg-slate-100 text-slate-700 ring-1 ring-slate-200";
  }
}

function rainAdvice(rainChance: number): string {
  if (rainChance >= 75) return "High rain risk — favor indoor/covered slots or early morning.";
  if (rainChance >= 50) return "Moderate chance of showers — keep an umbrella handy.";
  return "Lower rain risk — good window for outdoor & sightseeing stops.";
}

function getDistanceKm(
  from: { lat: number; lon: number },
  place: { latitude?: number; longitude?: number }
): number | null {
  if (place.latitude == null || place.longitude == null) return null;
  const lat = Number(place.latitude);
  const lon = Number(place.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat - from.lat);
  const dLon = toRad(lon - from.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

function accomTypeLabel(t?: string | null): string {
  const s = (t ?? "").replace(/_/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Stay";
}

function accomName(a: AccommodationRow): string {
  const n = (a.name ?? "").trim();
  return n || `Unnamed ${accomTypeLabel(a.accommodation_type).toLowerCase()}`;
}

function PlaceMapThumb({
  latitude,
  longitude,
  name,
}: {
  latitude?: number;
  longitude?: number;
  name: string;
}) {
  const [failed, setFailed] = useState(false);
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (
    latitude == null ||
    longitude == null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    failed
  )
    return null;

  const z = 15;
  const n = 2 ** z;
  const latRad = (lat * Math.PI) / 180;
  const xf = ((lon + 180) / 360) * n;
  const yf =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const tx = Math.floor(xf);
  const ty = Math.floor(yf);
  const px = (xf - tx) * 100;
  const py = (yf - ty) * 100;
  // keep the pin roughly centred without exposing blank space
  const shift = Math.min(60, Math.max(0, py - 16));

  return (
    <div className="relative mb-3 h-28 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div
        className="absolute left-0 top-0 aspect-square w-full"
        style={{ transform: `translateY(-${shift}%)` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`}
          alt={`Map of ${name}`}
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          aria-hidden="true"
          className="absolute -translate-x-1/2 -translate-y-full text-sky-600 drop-shadow"
          style={{ left: `${px}%`, top: `${py}%` }}
          fill="currentColor"
          stroke="white"
          strokeWidth="1.5"
        >
          <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" />
          <circle cx="12" cy="10" r="2.5" fill="white" stroke="none" />
        </svg>
      </div>
      <span className="absolute bottom-0.5 right-1 rounded bg-white/80 px-1 text-[8px] text-slate-600">
        © OpenStreetMap
      </span>
    </div>
  );
}

function SettingsMenu({
  status,
  fetchingWeather,
  checkingAuth,
  user,
  displayName,
  onProfile,
  onSignOut,
  onOpenSettings,
}: {
  status: BackendStatus;
  fetchingWeather: boolean;
  checkingAuth: boolean;
  user: User | null;
  displayName: string;
  onProfile: () => void;
  onSignOut: () => void;
  onOpenSettings: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Settings"
        title="Settings"
        className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/60 bg-white/85 text-slate-800 shadow-sm backdrop-blur-md transition hover:bg-white"
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
        <span
          className={`absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
            status.clientReady ? "bg-emerald-500" : "bg-red-500"
          } ${fetchingWeather ? "animate-pulse" : ""}`}
        />
      </button>

      <div
        data-open={open}
        aria-hidden={!open}
        className="ct-pop absolute right-0 top-full z-20 mt-2 w-72 max-w-[90vw] origin-top-right rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-800 shadow-xl"
      >
        {/* Account */}
        <div className="mb-2 border-b border-slate-100 pb-2">
          {checkingAuth ? (
            <span className="text-slate-500">Checking session...</span>
          ) : user ? (
            <span className="block truncate rounded-full bg-emerald-50 px-3 py-1 text-center font-semibold text-emerald-700 ring-1 ring-emerald-200">
              {displayName || user.email}
            </span>
          ) : (
            <span className="block rounded-full bg-amber-50 px-3 py-1 text-center font-semibold text-amber-700 ring-1 ring-amber-200">
              Signed out
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            setOpen(false);
          }}
          className="mb-2 w-full rounded-xl bg-slate-900 px-3 py-2 text-left font-semibold text-white transition hover:bg-slate-800"
        >
          Settings
        </button>

        {user && (
          <button
            type="button"
            onClick={() => {
              onProfile();
              setOpen(false);
            }}
            className="mb-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Profile & Alerts
          </button>
        )}

        {user && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-left font-semibold text-red-700 transition hover:bg-red-50"
          >
            Sign Out
          </button>
        )}
      </div>
    </div>
  );
}

type DbRow = Record<string, unknown>;

interface HoursLine {
  days: number[]; // 0 = Sunday ... 6 = Saturday
  open: string;
  close: string;
  openMin: number | null;
  closeMin: number | null;
  closed: boolean;
  note?: string;
}

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function pickField(row: DbRow | null | undefined, keys: string[]): unknown {
  if (!row) return undefined;
  for (const k of keys) {
    const v = row[k];
    if (v !== null && v !== undefined && v !== "") return v;
  }
  return undefined;
}

function trimTime(val: unknown): string {
  const s = String(val ?? "");
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : s;
}

function toMinutes(val: unknown): number | null {
  const m = String(val ?? "").match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function dayIndexOf(val: unknown): number {
  if (val === undefined || val === null) return -1;
  if (typeof val === "number" || /^\d+$/.test(String(val))) {
    return Number(val) % 7;
  }
  const idx = DAY_NAMES.findIndex((d) =>
    d.toLowerCase().startsWith(String(val).trim().toLowerCase().slice(0, 3))
  );
  return idx;
}

function formatDayRanges(days: number[]): string {
  if (days.length === 0) return "—";
  if (days.length === 7) return "Daily";
  const order = [1, 2, 3, 4, 5, 6, 0]; // Monday first
  const pos = days
    .map((d) => order.indexOf(d))
    .filter((p) => p >= 0)
    .sort((a, b) => a - b);
  const short = (p: number) => DAY_NAMES[order[p]].slice(0, 3);
  const parts: string[] = [];
  let i = 0;
  while (i < pos.length) {
    let j = i;
    while (j + 1 < pos.length && pos[j + 1] === pos[j] + 1) j++;
    const run = j - i + 1;
    if (run >= 3) parts.push(`${short(pos[i])}–${short(pos[j])}`);
    else for (let k = i; k <= j; k++) parts.push(short(pos[k]));
    i = j + 1;
  }
  return parts.join(", ");
}

function buildHoursLines(rows: DbRow[]): HoursLine[] {
  const merged = new Map<string, HoursLine>();

  for (const r of rows) {
    const days = Array.from(
      new Set(
        parseStringArray(r.days as string | string[] | undefined)
          .map((d) => dayIndexOf(d))
          .filter((d) => d >= 0)
      )
    );
    const line: HoursLine = {
      days,
      open: trimTime(r.open_time),
      close: trimTime(r.close_time),
      openMin: toMinutes(r.open_time),
      closeMin: toMinutes(r.close_time),
      closed: r.is_closed === true,
      note: r.notes ? String(r.notes) : undefined,
    };

    const key = `${[...days].sort().join(",")}|${line.open}|${line.close}|${line.closed}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, line);
      continue;
    }
    if (line.note && !(existing.note ?? "").includes(line.note)) {
      existing.note = existing.note ? `${existing.note} ${line.note}` : line.note;
    }
  }

  const firstPos = (l: HoursLine) =>
    l.days.length ? Math.min(...l.days.map((d) => (d + 6) % 7)) : 99;
  return Array.from(merged.values()).sort((a, b) => firstPos(a) - firstPos(b));
}

function hoursText(l: HoursLine): string {
  if (l.closed) return "Closed";
  if (l.open && l.close) return `${l.open}–${l.close}`;
  return "—";
}

function getOpenStatus(lines: HoursLine[]): { open: boolean; label: string } | null {
  if (lines.length === 0) return null;
  const now = new Date();
  const today = now.getDay();
  const mins = now.getHours() * 60 + now.getMinutes();
  const todays = lines.filter((l) => l.days.includes(today));
  if (todays.length === 0) return { open: false, label: "Hours not listed today" };
  if (todays.every((l) => l.closed)) return { open: false, label: "Closed today" };

  for (const l of todays) {
    if (l.closed || l.openMin === null || l.closeMin === null) continue;
    const inside =
      l.closeMin > l.openMin
        ? mins >= l.openMin && mins < l.closeMin
        : mins >= l.openMin || mins < l.closeMin;
    if (inside) return { open: true, label: `Open now · closes ${l.close}` };
  }
  const next = todays.find(
    (l) => !l.closed && l.openMin !== null && l.openMin > mins
  );
  return {
    open: false,
    label: next ? `Closed · opens ${next.open}` : "Closed now",
  };
}

const DETAIL_SHOWN_KEYS = new Set([
  "id",
  "name",
  "description",
  "address",
  "district",
  "state_or_territory",
  "poi_code",
  "categories",
  "environment",
  "weather_considerations",
  "entrance_fee",
  "spending_min",
  "spending_max",
  "fee_notes",
  "fee_note",
  "latitude",
  "longitude",
  "created_at",
  "updated_at",
]);

function AttractionDetailModal({
  place,
  detail,
  hours,
  sources,
  loading,
  isSaved,
  isSelected,
  onClose,
  onToggleSave,
  onToggleSelect,
}: {
  place: AttractionRow;
  detail: DbRow | null;
  hours: DbRow[];
  sources: DbRow[];
  loading: boolean;
  isSaved: boolean;
  isSelected: boolean;
  onClose: () => void;
  onToggleSave: (e: React.MouseEvent) => void;
  onToggleSelect: () => void;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const merged: DbRow = { ...(place as unknown as DbRow), ...(detail ?? {}) };
  const cats = parseStringArray(merged.categories as string | string[] | undefined);
  const env = String(merged.environment ?? "mixed");
  const fee = Number(merged.entrance_fee) || 0;
  const spendMin = merged.spending_min as number | undefined;
  const spendMax = merged.spending_max as number | undefined;
  const feeNotes = pickField(merged, ["fee_notes", "fee_note"]);
  const district = pickField(merged, ["district"]);
  const districtName = district ? String(district) : "";
  const stateName = merged.state_or_territory ? String(merged.state_or_territory) : "";
  const address = merged.address ? String(merged.address) : "";
  const lat = Number(merged.latitude);
  const lon = Number(merged.longitude);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon) && merged.latitude != null;

  const priceTag =
    fee > 0
      ? `RM ${fee.toFixed(2)}`
      : spendMin || spendMax
      ? `RM ${spendMin ?? 0}–${spendMax ?? ""}`
      : "Free";

  const hoursLines = buildHoursLines(hours);
  const status = getOpenStatus(hoursLines);
  const today = new Date().getDay();

  const mapsUrl = hasCoords
    ? `https://www.google.com/maps/search/${encodeURIComponent(
        place.name
      )}/@${lat},${lon},17z`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        [place.name, address || "Johor, Malaysia"].join(", ")
      )}`;
  const pinUrl = hasCoords
    ? `https://www.google.com/maps?q=${lat},${lon}&z=17`
    : null;
  const embedUrl = hasCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${lon - 0.01}%2C${
        lat - 0.006
      }%2C${lon + 0.01}%2C${lat + 0.006}&layer=mapnik&marker=${lat}%2C${lon}`
    : null;

  const extras = Object.entries(merged).filter(
    ([k, v]) =>
      !DETAIL_SHOWN_KEYS.has(k) &&
      v !== null &&
      v !== undefined &&
      v !== "" &&
      typeof v !== "object"
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/60 p-4 backdrop-blur-sm sm:items-center"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={place.name}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl bg-white p-5 text-xs text-slate-700 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold leading-snug text-slate-900">
              {place.name}
            </h2>
            {(districtName || stateName) && (
              <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                {[districtName, stateName].filter(Boolean).join(", ")}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onToggleSave}
              aria-label={isSaved ? "Remove from saved" : "Save place"}
              aria-pressed={isSaved}
              className={`rounded-lg p-1.5 ${
                isSaved
                  ? "bg-amber-100 text-amber-700 ring-1 ring-amber-300"
                  : "border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill={isSaved ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Chips */}
        <div className="flex flex-wrap gap-1.5">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${envBadgeStyle(
              env
            )}`}
          >
            {env}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
            {priceTag}
          </span>
          {cats.map((c) => (
            <span
              key={c}
              className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
            >
              {c}
            </span>
          ))}
        </div>

        {/* Description */}
        {merged.description ? (
          <p className="text-[13px] leading-relaxed text-slate-700">
            {String(merged.description)}
          </p>
        ) : null}

        {/* Hours */}
        <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Opening hours
            </span>
            {status && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  status.open
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-700"
                }`}
              >
                {status.label}
              </span>
            )}
          </div>
          {loading ? (
            <p className="text-slate-500">Loading hours...</p>
          ) : hoursLines.length === 0 ? (
            <p className="text-slate-500">Opening hours not available.</p>
          ) : (
                        <ul className="space-y-2">
              {hoursLines.map((l, i) => (
                <li
                  key={i}
                  className={l.days.includes(today) ? "text-slate-900" : ""}
                >
                  <div
                    className={`flex justify-between gap-3 ${
                      l.days.includes(today) ? "font-bold" : ""
                    }`}
                  >
                    <span>{formatDayRanges(l.days)}</span>
                    <span className={`text-right ${l.closed ? "text-red-600" : ""}`}>
                      {hoursText(l)}
                    </span>
                  </div>
                  {l.note && (
                    <p className="mt-0.5 text-[10px] font-normal leading-snug text-slate-500">
                      {l.note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Key facts */}
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {address && (
            <div className="sm:col-span-2">
              <dt className="font-bold text-slate-500">Address</dt>
              <dd className="text-slate-800">{address}</dd>
            </div>
          )}
          <div>
            <dt className="font-bold text-slate-500">Entrance fee</dt>
            <dd className="text-slate-800">{fee > 0 ? `RM ${fee.toFixed(2)}` : "Free"}</dd>
          </div>
          {(spendMin || spendMax) && (
            <div>
              <dt className="font-bold text-slate-500">Typical spending</dt>
              <dd className="text-slate-800">
                RM {spendMin ?? 0}–{spendMax ?? ""}
              </dd>
            </div>
          )}
          {feeNotes ? (
            <div className="sm:col-span-2">
              <dt className="font-bold text-slate-500">Fee notes</dt>
              <dd className="text-slate-800">{String(feeNotes)}</dd>
            </div>
          ) : null}
        </dl>
        
        {/* Location */}
        {embedUrl && (
          <div>
            <p className="mb-1 font-bold text-slate-500">Location</p>
            <iframe
              title={`Map of ${place.name}`}
              src={embedUrl}
              loading="lazy"
              className="h-48 w-full rounded-2xl border border-slate-200"
            />
          </div>
        )}

        {/* Extra columns */}
        {extras.length > 0 && (
          <details className="rounded-2xl border border-slate-200 p-3">
            <summary className="cursor-pointer font-bold text-slate-600">
              More details
            </summary>
            <dl className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {extras.map(([k, v]) => (
                <div key={k}>
                  <dt className="font-bold capitalize text-slate-500">
                    {k.replace(/_/g, " ")}
                  </dt>
                  <dd className="break-words text-slate-800">{String(v)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}

        {/* Sources */}
        {sources.length > 0 && (
          <div>
            <p className="mb-1 font-bold text-slate-500">Sources</p>
            <ul className="space-y-1">
              {sources.map((s, i) => {
                const url = pickField(s, ["source_url", "url"]);
                const name = String(pickField(s, ["source_name", "name"]) ?? "Source");
                const verified = pickField(s, ["last_verified_at"]);
                return (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                    {url ? (
                      <a
                        href={String(url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-sky-700 underline hover:text-sky-900"
                      >
                        {name}
                      </a>
                    ) : (
                      <span>{name}</span>
                    )}
                    {verified ? (
                      <span className="text-[10px] text-slate-500">
                        Verified {String(verified)}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={onToggleSelect}
            className={`flex-1 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              isSelected
                ? "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                : "bg-slate-900 text-white hover:bg-slate-800"
            }`}
          >
            {isSelected ? "Remove from trip" : "Add to trip"}
          </button>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 px-4 py-2.5 text-center text-xs font-bold text-white hover:from-sky-700 hover:to-teal-700"
          >
            Open in Maps
          </a>
        </div>
      </div>
    </div>
  );
}
type GateResult = { ok: boolean; message: string; tone?: "error" | "info" };

const PIXEL_COLORS: Record<string, string> = {
  h: "#123C69", // ink (hat, eyes)
  f: "#F0C9A8", // skin
  c: "#36557C", // coat
  w: "#EEE2DC", // shirt
  r: "#AC3B61", // scarf, umbrella
  k: "#0E3052", // belt, shoes
  p: "#264A74", // trousers
  b: "#9A6B4F", // suitcase
  l: "#C9D2DE", // cloud light
  g: "#7C8AA0", // cloud shade
};

const TRAVELER_BODY = [
  "...hhhhhh...",
  "..hhhhhhhh..",
  "hhhhhhhhhhhh",
  "...ffffff...",
  "..ffffffff..",
  "..ffffffff..",
  "...rrrrrr...",
  "..cccwwccc..",
  ".ccccwwcccc.",
  ".cccccwcccc.",
  ".kkkkkkkkkk.",
  ".cccccccccc.",
  ".cccccccccc.",
  ".cccccccccc.",
  "..cccccccc..",
];
const TRAVELER_LEGS_A = [
  "...ppp.ppp..",
  "...ppp.ppp..",
  "..ppp...ppp.",
  ".kkkk...kkkk",
];
const TRAVELER_LEGS_B = [
  "...ppp.ppp..",
  "...ppp.ppp..",
  "...ppp.ppp..",
  "..kkkk.kkkk.",
];
const TRAVELER_CASE = [
  "..kk..",
  "bbbbbb",
  "bbrrbb",
  "bbbbbb",
  "kkkkkk",
];
const UMBRELLA = [
  "......rrrrrr......",
  "....rrrrrrrrrr....",
  "..rrrrrrrrrrrrrr..",
  ".rrrrrrrrrrrrrrrr.",
  "rrr.rrrrrrrrrr.rrr",
  "........kk........",
  "........kk........",
];
const PIXEL_CLOUD = [
  "....llll........",
  "..llllllll.lll..",
  ".llllllllllllll.",
  "gggggggggggggggg",
];

function PixelRows({
  rows,
  x = 0,
  y = 0,
  px,
}: {
  rows: string[];
  x?: number;
  y?: number;
  px: number;
}) {
  const rects: React.ReactNode[] = [];
  rows.forEach((row, ry) => {
    let start = 0;
    let ch = "";
    for (let cx = 0; cx <= row.length; cx++) {
      const c = row[cx] ?? ".";
      if (c !== ch) {
        if (ch && ch !== ".") {
          rects.push(
            <rect
              key={`${ry}-${start}`}
              x={(x + start) * px}
              y={(y + ry) * px}
              width={(cx - start) * px}
              height={px}
              fill={PIXEL_COLORS[ch]}
            />
          );
        }
        ch = c;
        start = cx;
      }
    }
  });
  return <>{rects}</>;
}

function Traveler({
  px = 5,
  walking = false,
  eyeDx = 0,
  eyeDy = 0,
  eyesShut = false,
  umbrella = false,
}: {
  px?: number;
  walking?: boolean;
  eyeDx?: number;
  eyeDy?: number;
  eyesShut?: boolean;
  umbrella?: boolean;
}) {
  const W = 18 * px;
  const H = 26 * px;
  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={walking ? "ct-bob" : ""}
    >
      {umbrella && (
        <g className="ct-umbrella">
          <PixelRows rows={UMBRELLA} px={px} />
        </g>
      )}
      <PixelRows rows={TRAVELER_BODY} x={3} y={7} px={px} />
      {!eyesShut && (
        <>
          <rect x={(7 + eyeDx) * px} y={(11 + eyeDy) * px} width={px} height={px} fill={PIXEL_COLORS.h} />
          <rect x={(10 + eyeDx) * px} y={(11 + eyeDy) * px} width={px} height={px} fill={PIXEL_COLORS.h} />
        </>
      )}
      {walking ? (
        <>
          <g className="ct-leg-a">
            <PixelRows rows={TRAVELER_LEGS_A} x={3} y={22} px={px} />
          </g>
          <g className="ct-leg-b">
            <PixelRows rows={TRAVELER_LEGS_B} x={3} y={22} px={px} />
          </g>
        </>
      ) : (
        <PixelRows rows={TRAVELER_LEGS_B} x={3} y={22} px={px} />
      )}
      <PixelRows rows={TRAVELER_CASE} x={12} y={20} px={px} />
    </svg>
  );
}

function LoadingScreen({ onDone }: { onDone: () => void }) {
  const [progress, setProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const finished = progress >= 100;
  const raining = progress >= 50;

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setInterval(() => {
      setProgress((p) => Math.min(100, p + (calm ? 20 : 0.8 + Math.random() * 2)));
    }, 45);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!finished) return;
    const wipe = window.setTimeout(() => setLeaving(true), 1000);
    const done = window.setTimeout(onDone, 1700);
    return () => {
      window.clearTimeout(wipe);
      window.clearTimeout(done);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const caption = finished
    ? "Stop press: all clear"
    : progress < 30
    ? "Checking the forecast…"
    : progress < 65
    ? "Setting the type…"
    : "Printing today's edition…";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading ClimaTrip"
      className={`ct-load ct-gate-bg fixed inset-0 z-[200] flex flex-col items-center justify-center ${
        leaving ? "ct-load-leave" : ""
      }`}
      style={{ color: "var(--ink)" }}
    >
      <p className="mb-10 text-[10px] font-semibold uppercase tracking-[0.3em]">
        The ClimaTrip · Johor Edition
      </p>

      <div style={{ width: "min(480px, 86vw)" }}>
        {/* Stage: traveler walks along the bar */}
        <div className="relative mx-[48px]" style={{ height: 176 }}>
          <div
            className="absolute bottom-0 flex flex-col items-center"
            style={{ left: `${progress}%`, width: 96, transform: "translateX(-50%)" }}
          >
            <div
              style={{
                opacity: raining ? 1 : 0,
                transform: raining ? "translateY(0)" : "translateY(-24px)",
                transition: "opacity 300ms linear, transform 300ms steps(6)",
              }}
            >
              <svg width={96} height={24} viewBox="0 0 96 24" shapeRendering="crispEdges" aria-hidden="true">
                <PixelRows rows={PIXEL_CLOUD} px={6} />
              </svg>
            </div>
            {raining && (
              <div className="pointer-events-none absolute left-0 top-6 h-[110px] w-full overflow-hidden" aria-hidden="true">
                {Array.from({ length: 14 }, (_, i) => (
                  <span
                    key={i}
                    className="ct-drop"
                    style={{
                      left: 6 + ((i * 29) % 84),
                      animationDelay: `-${(i * 113) % 700}ms`,
                      animationDuration: `${620 + (i % 3) * 90}ms`,
                    }}
                  />
                ))}
              </div>
            )}
            <Traveler px={5} walking={!finished} umbrella={finished} />
          </div>
        </div>

        {/* Progress bar: newspaper column rules */}
        <div className="mx-[48px] mt-3">
          <div
            style={{
              borderTop: "3px double var(--ink)",
              borderBottom: "3px double var(--ink)",
              height: 22,
              padding: 3,
            }}
          >
            <div
              style={{
                width: `${progress}%`,
                height: "100%",
                background:
                  "repeating-linear-gradient(90deg, var(--ink) 0 6px, transparent 6px 8px)",
              }}
            />
          </div>
        </div>

        <div className="mx-[48px] mt-3 flex items-baseline justify-between text-[11px] font-semibold uppercase tracking-[0.18em]">
          <span>{caption}</span>
          <span className="tabular-nums">{String(Math.floor(progress)).padStart(3, "0")}%</span>
        </div>
      </div>
    </div>
  );
}

function AuthScreen({
  onSubmit,
  onGuest,
  onEnter,
}: {
  onSubmit: (mode: "signin" | "signup", email: string, password: string) => Promise<GateResult>;
  onGuest: () => void;
  onEnter: () => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [mail, setMail] = useState("");
  const [pass, setPass] = useState("");
  const [focus, setFocus] = useState<"email" | "password" | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "info"; text: string } | null>(null);
  const [shrug, setShrug] = useState(false);
  const [leaving, setLeaving] = useState<"enter" | "guest" | null>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const travelerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!shrug) return;
    const t = window.setTimeout(() => setShrug(false), 1600);
    return () => window.clearTimeout(t);
  }, [shrug]);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => {
      if (leaving === "guest") onGuest();
      else onEnter();
    }, 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const mood = leaving
    ? "go"
    : shrug
    ? "error"
    : busy
    ? "busy"
    : focus ?? "idle";
  const bubble: Record<string, string> = {
    idle: "Where to today, traveller?",
    email: "Nice to meet you.",
    password: "I'm not looking!",
    busy: "Checking your papers…",
    error: "Hmm… that's not it.",
    go: "Off we go!",
  };

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = travelerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const x = dx > 60 ? 1 : dx < -60 ? -1 : 0;
    const y = e.clientY > r.top + r.height * 0.7 ? 1 : 0;
    setLook((p) => (p.x === x && p.y === y ? p : { x, y }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || leaving) return;
    setMsg(null);
    setBusy(true);
    const res = await onSubmit(mode, mail.trim(), pass);
    setBusy(false);
    if (res.ok) {
      setLeaving("enter");
      return;
    }
    const tone = res.tone ?? "error";
    setMsg({ tone, text: res.message });
    if (tone === "error") setShrug(true);
  }

  return (
    <div
      onMouseMove={handleMove}
      className="ct-gate-bg relative min-h-screen overflow-hidden"
      style={{ color: "var(--ink)" }}
    >
      {/* Pixel rain */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 26 }, (_, i) => (
          <span
            key={i}
            className="ct-drop-long"
            style={{
              left: `${(i * 37 + 11) % 100}%`,
              animationDelay: `-${(i * 173) % 1600}ms`,
              animationDuration: `${1300 + (i % 4) * 250}ms`,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 grid min-h-screen grid-cols-1 lg:grid-cols-2">
        {/* Left: headline + traveler */}
        <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em]">
            The ClimaTrip · Johor Edition
          </p>

          <div className="py-10">
            <h1 className="text-5xl font-extrabold leading-[0.95] tracking-tight sm:text-7xl">
              Plan around
              <br />
              the <span style={{ color: "var(--accent)" }}>weather.</span>
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed">
              Forecast-aware itineraries for Johor.
            </p>
          </div>

          <div>
            <div className="ct-bubble mb-3 w-fit" role="status">
              {bubble[mood]}
            </div>
            <div
              ref={travelerRef}
              className={`ml-2 w-fit ${shrug ? "ct-shrug" : ""} ${leaving ? "ct-walk-off" : ""}`}
            >
              <Traveler
                px={6}
                walking={Boolean(leaving)}
                eyesShut={mood === "password"}
                umbrella={mood === "password"}
                eyeDx={mood === "email" ? 1 : look.x}
                eyeDy={mood === "email" || mood === "busy" ? 1 : look.y}
              />
            </div>
            <div style={{ borderTop: "3px double var(--ink)" }} />
          </div>
        </div>

        {/* Right: classified-ad form */}
        <div className="flex items-center justify-center px-6 py-10 sm:px-12">
          <div
            className="w-full max-w-md p-6 sm:p-8"
            style={{ background: "var(--paper)", border: "1.5px solid var(--ink)" }}
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em]">
              Classifieds · Members
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              {mode === "signin" ? "Welcome back." : "Join the edition."}
            </h2>

            <div className="mt-5 grid grid-cols-2" style={{ border: "1.5px solid var(--ink)" }}>
              {(["signin", "signup"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m);
                    setMsg(null);
                  }}
                  className="px-3 py-2 text-xs font-bold"
                >
                  {m === "signin" ? "Sign in" : "Sign up"}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3">
              <label className="block text-xs font-semibold">
                Email
                <input
                  type="email"
                  required
                  value={mail}
                  onChange={(e) => setMail(e.target.value)}
                  onFocus={() => setFocus("email")}
                  onBlur={() => setFocus(null)}
                  autoComplete="email"
                  className="mt-1 w-full border bg-white px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-semibold">
                Password
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  onFocus={() => setFocus("password")}
                  onBlur={() => setFocus(null)}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  className="mt-1 w-full border bg-white px-3 py-2 text-sm font-normal"
                />
              </label>

              {msg && (
                <p
                  role="alert"
                  className="border px-3 py-2 text-xs font-medium"
                  style={{
                    borderColor: msg.tone === "error" ? "var(--accent)" : "var(--ink)",
                    color: msg.tone === "error" ? "var(--accent)" : "var(--ink)",
                  }}
                >
                  {msg.text}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || Boolean(leaving)}
                className="w-full border bg-slate-900 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {busy ? "Checking…" : mode === "signin" ? "Sign in" : "Create account"}
              </button>
            </form>

            <div className="mt-5 border-t pt-4 text-center text-xs">
              <button
                type="button"
                disabled={Boolean(leaving)}
                onClick={() => setLeaving("guest")}
                className="font-semibold underline"
              >
                Browse as guest →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const ASSISTANT_LINES = [
  "Rain check?",
  "Need a hand?",
  "Ask me about the weather!",
  "Umbrella or not?",
];

function AssistantButton({
  open,
  thinking,
  onClick,
}: {
  open: boolean;
  thinking: boolean;
  onClick: () => void;
}) {
  const [line, setLine] = useState(0);
  const [talking, setTalking] = useState(false);

  useEffect(() => {
    if (open) {
      setTalking(false);
      return;
    }
    let hide: number | undefined;
    const show = () => {
      setLine((n) => (n + 1) % ASSISTANT_LINES.length);
      setTalking(true);
      hide = window.setTimeout(() => setTalking(false), 2800);
    };
    const first = window.setTimeout(show, 1200);
    const loop = window.setInterval(show, 6000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(loop);
      window.clearTimeout(hide);
    };
  }, [open]);

  const showBubble = !open && (talking || thinking);
  const text = thinking ? "Checking the clouds…" : ASSISTANT_LINES[line];

  return (
    <div className="fixed bottom-28 right-6 z-40">
      {showBubble && (
        <div className="ct-bubble ct-chat-bubble" role="status">
          {text}
        </div>
      )}
      <button
        type="button"
        onClick={onClick}
        aria-label="Weather assistant"
        aria-expanded={open}
        title="Weather assistant"
        className={`ct-chat-btn ${open ? "ct-chat-open" : ""}`}
      >
        <span className="ct-chat-ground" aria-hidden="true" />
        <span className="ct-chat-hop">
          <span className="ct-chat-sticker">
            <Traveler px={3} walking={talking || thinking} umbrella={open || thinking} />
          </span>
        </span>
      </button>
    </div>
  );
}

const SUN_PIXELS = [
  "..ffff..",
  ".ffffff.",
  "ffffffff",
  "ffffffff",
  ".ffffff.",
  "..ffff..",
];
const RAIN_PIXELS = [
  "..p...p...p...p.",
  "p...p...p...p...",
];

function WeatherPixel({ rain }: { rain: number }) {
  const px = 3;
  return (
    <svg
      width={16 * px}
      height={6 * px}
      viewBox={`0 0 ${16 * px} ${6 * px}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      {rain < 40 ? (
        <PixelRows rows={SUN_PIXELS} x={4} px={px} />
      ) : (
        <>
          <PixelRows rows={PIXEL_CLOUD} px={px} />
          {rain >= RAIN_LIKELY && <PixelRows rows={RAIN_PIXELS} y={4} px={px} />}
        </>
      )}
    </svg>
  );
}

function AssistantGuide({
  text,
  walking,
  umbrella,
  px,
}: {
  text: string;
  walking: boolean;
  umbrella: boolean;
  px: number;
}) {
  const [look, setLook] = useState({ x: 0, y: 0 });
  const petRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onMove(e: MouseEvent) {
      const el = petRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const x = dx > 60 ? 1 : dx < -60 ? -1 : 0;
      const y = dy > 40 ? 1 : dy < -40 ? -1 : 0;
      setLook((p) => (p.x === x && p.y === y ? p : { x, y }));
    }
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  return (
    <div className="ct-guide">
      <div ref={petRef} className="ct-guide-pet">
        <Traveler
          px={px}
          walking={walking}
          umbrella={umbrella}
          eyeDx={look.x}
          eyeDy={look.y}
        />
      </div>
      <p key={text} className="ct-bubble ct-guide-bubble" role="status" aria-live="polite">
        {text}
      </p>
    </div>
  );
}

const SCRAP_COLORS = ["var(--paper)", "#F6EFEB", "var(--ink)", "var(--accent)"];
const PAPER_PLANE = [
  "..........hh",
  "........hhwh",
  "......hhwwwh",
  "....hhwwwhh.",
  "..hhrrrhh...",
  "hhhwwhh.....",
  ".hhhhh......",
];

interface ClickScrap {
  dx: number;
  dy: number;
  rot: number;
  w: number;
  h: number;
  color: string;
}
interface ClickBurst {
  id: number;
  x: number;
  y: number;
  scraps: ClickScrap[];
  plane: { dx: number; dy: number; ang: number; flip: number } | null;
}

function ClickFun() {
  const [bursts, setBursts] = useState<ClickBurst[]>([]);
  const nextId = useRef(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

    function onDown(e: PointerEvent) {
      if (calm.matches) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const id = nextId.current++;
      const scraps: ClickScrap[] = Array.from({ length: 9 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 9 + (Math.random() - 0.5) * 0.7;
        const dist = 28 + Math.random() * 40;
        return {
          dx: Math.cos(a) * dist,
          dy: Math.sin(a) * dist + 22,
          rot: (Math.random() - 0.5) * 540,
          w: 5 + Math.round(Math.random() * 5),
          h: 4 + Math.round(Math.random() * 4),
          color: SCRAP_COLORS[Math.floor(Math.random() * SCRAP_COLORS.length)],
        };
      });

      let plane: ClickBurst["plane"] = null;
      if (Math.random() < 1 / 8) {
        const theta = Math.random() * Math.PI * 2;
        const dist = 130 + Math.random() * 50;
        const right = Math.cos(theta) >= 0;
        const deg = (theta * 180) / Math.PI;
        plane = {
          dx: Math.cos(theta) * dist,
          dy: Math.sin(theta) * dist,
          ang: right ? deg : deg - 180,
          flip: right ? 1 : -1,
        };
      }

      setBursts((prev) =>
        [...prev, { id, x: e.clientX, y: e.clientY, scraps, plane }].slice(-12)
      );
      const t = window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 1000);
      timers.current.push(t);
    }

    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onDown);
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };
  }, []);

  return (
    <div className="ct-click-layer" aria-hidden="true">
      {bursts.map((b) => (
        <div key={b.id} className="absolute" style={{ left: b.x, top: b.y }}>
          {b.scraps.map((s, i) => (
            <span
              key={i}
              className="ct-scrap"
              style={
                {
                  "--dx": `${s.dx}px`,
                  "--dy": `${s.dy}px`,
                  "--rot": `${s.rot}deg`,
                  "--w": `${s.w}px`,
                  "--h": `${s.h}px`,
                  "--c": s.color,
                } as React.CSSProperties
              }
            />
          ))}
          {b.plane && (
            <span
              className="ct-plane"
              style={
                {
                  "--dx": `${b.plane.dx}px`,
                  "--dy": `${b.plane.dy}px`,
                  "--ang": `${b.plane.ang}deg`,
                  "--flip": b.plane.flip,
                } as React.CSSProperties
              }
            >
              <svg
                width={36}
                height={21}
                viewBox="0 0 36 21"
                shapeRendering="crispEdges"
              >
                <PixelRows rows={PAPER_PLANE} px={3} />
              </svg>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

type PlannerTab = "plan" | "attractions" | "packing" | "saved";

interface TabItem {
  id: PlannerTab;
  label: string;
  badge?: string;
}

function TabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: TabItem[];
  active: PlannerTab;
  onChange: (id: PlannerTab) => void;
}) {
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === active));

  return (
    <nav
      role="tablist"
      aria-label="Planner sections"
      aria-orientation="vertical"
      className="ct-track"
      style={
        {
          "--ct-count": tabs.length,
          "--ct-index": activeIndex,
        } as React.CSSProperties
      }
    >
      <span aria-hidden="true" className="ct-track-line" />
      <span aria-hidden="true" className="ct-track-ring" />
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={tab.label}
            onClick={() => onChange(tab.id)}
            className={`ct-step ${isActive ? "ct-step-active" : ""}`}
          >
            <span className="ct-step-node" />
            <span className="ct-step-pill">
              <span className="ct-step-text">{tab.label}</span>
              {tab.badge && <span className="ct-tab-badge">{tab.badge}</span>}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

type ThemeMode = "light" | "dark" | "system";
type SettingsSection =
  | "account"
  | "appearance"
  | "permissions"
  | "preferences"
  | "data"
  | "about";

interface AppSettings {
  theme: ThemeMode;
  tempUnit: "C" | "F";
  currency: "MYR" | "USD";
  envPref: "none" | "indoor" | "outdoor";
  prefWins: boolean;
  locationOn: boolean;
  notifyOn: boolean;
}

const SETTINGS_STORAGE_KEY = "@climatrip/settings";
const DEFAULT_SETTINGS: AppSettings = {
  theme: "light",
  tempUnit: "C",
  currency: "MYR",
  envPref: "none",
  prefWins: false,
  locationOn: true,
  notifyOn: true,
};
const APP_VERSION = "1.0.0";
const FEEDBACK_EMAIL = "meet.dimas@gmail.com";
const PRIVACY_URL = ""; // paste your privacy policy link here
const TERMS_URL = ""; // paste your terms link here

const SETTINGS_NAV: {
  id: SettingsSection;
  label: string;
  bg: string;
  fg: string;
  icon: string;
}[] = [
  {
    id: "account",
    label: "Account",
    bg: "#BFE8CB",
    fg: "#14532D",
    icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  },
  {
    id: "appearance",
    label: "Appearance",
    bg: "#D9C8F5",
    fg: "#3B1D78",
    icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  },
  {
    id: "permissions",
    label: "Permissions",
    bg: "#BDE3FA",
    fg: "#0C4A6E",
    icon: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  },
  {
    id: "preferences",
    label: "Preferences",
    bg: "#FBCFE8",
    fg: "#831843",
    icon: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  },
  {
    id: "data",
    label: "Data",
    bg: "#FFD3AE",
    fg: "#7C2D12",
    icon: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  },
  {
    id: "about",
    label: "About",
    bg: "#CBD5E1",
    fg: "#1E293B",
    icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01",
  },
];

function SettingsToggle({
  on,
  onChange,
  label,
  hint,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-900">{label}</p>
        {hint && <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          on ? "bg-sky-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            on ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

function SettingsPanel({
  user,
  displayName,
  status,
  settings,
  onChange,
  onClearLocal,
  onClose,
}: {
  user: User | null;
  displayName: string;
  status: BackendStatus;
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>) => void;
  onClearLocal: () => void;
  onClose: () => void;
}) {
  const [section, setSection] = useState<SettingsSection>(
    user ? "account" : "appearance"
  );
  const [locState, setLocState] = useState("checking");
  const [notifState, setNotifState] = useState("checking");

  const visible = SETTINGS_NAV.filter((n) => user || n.id !== "account");
  const active = visible.some((n) => n.id === section) ? section : visible[0].id;
  const activeNav = visible.find((n) => n.id === active) ?? visible[0];

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    if (typeof navigator !== "undefined" && navigator.permissions) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((res) => {
          setLocState(res.state);
          res.onchange = () => setLocState(res.state);
          cleanup = () => {
            res.onchange = null;
          };
        })
        .catch(() => setLocState("unknown"));
    } else {
      setLocState("unknown");
    }
    setNotifState("Notification" in window ? Notification.permission : "unsupported");
    return () => cleanup?.();
  }, []);

  async function askNotifications() {
    if (!("Notification" in window)) return;
    const result = await Notification.requestPermission();
    setNotifState(result);
  }

  const card = "rounded-2xl border border-slate-200 bg-white p-4";
  const seg = (on: boolean) =>
    `ct-btn rounded-full border px-4 py-1.5 text-xs font-semibold ${
      on
        ? "border-slate-900 bg-slate-900 text-white"
        : "border-slate-300 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
    }`;
  const permLabel = (s: string) =>
    s === "granted"
      ? "Allowed"
      : s === "denied"
      ? "Blocked in your browser"
      : s === "prompt" || s === "default"
      ? "Not asked yet"
      : s === "unsupported"
      ? "Not supported on this browser"
      : "Unknown";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-[110] flex flex-col bg-slate-50 text-slate-800 md:flex-row"
    >
      <nav className="flex shrink-0 gap-2 overflow-x-auto border-b border-slate-200 bg-white p-3 md:w-72 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-5">
        <p className="hidden px-2 pb-3 text-2xl font-medium text-slate-900 md:block">
          Settings
        </p>
        {visible.map((n) => {
          const on = n.id === active;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => setSection(n.id)}
              aria-current={on ? "page" : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-full py-1.5 pl-1.5 pr-5 text-left text-sm font-semibold transition ${
                on ? "bg-sky-100 text-sky-950" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span
                className="flex h-9 w-9 items-center justify-center rounded-full"
                style={{ background: n.bg, color: n.fg }}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={n.icon} />
                </svg>
              </span>
              {n.label}
            </button>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl space-y-4 p-5 md:p-10">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {activeNav.label}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100"
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          {active === "account" && user && (
            <>
              <div className={card}>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Display name
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {displayName || "Not set"}
                </p>
              </div>
              <div className={card}>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Signed-in email
                </p>
                <p className="mt-1 break-all text-sm font-semibold text-slate-900">
                  {user.email}
                </p>
              </div>
              <p className="text-[11px] text-slate-500">
                Editing your name, email and password, the reset link and delete
                account are coming in the last step.
              </p>
            </>
          )}

          {active === "appearance" && (
            <div className={card}>
              <p className="text-sm font-bold text-slate-900">Theme</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                System follows your device setting.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(["light", "dark", "system"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChange({ theme: t })}
                    aria-pressed={settings.theme === t}
                    className={`${seg(settings.theme === t)} capitalize`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}

          {active === "permissions" && (
            <>
              <SettingsToggle
                on={settings.locationOn}
                onChange={(v) => onChange({ locationOn: v })}
                label="Use my location"
                hint={`Lets Home sort places by distance. Browser permission: ${permLabel(
                  locState
                )}.${
                  locState === "denied"
                    ? " Change it from the lock icon in your browser's address bar."
                    : ""
                }`}
              />
              <SettingsToggle
                on={settings.notifyOn}
                onChange={(v) => onChange({ notifyOn: v })}
                label="Notifications"
                hint={`Rain and weather alerts. Browser permission: ${permLabel(
                  notifState
                )}.`}
              />
              {notifState === "default" && (
                <button
                  type="button"
                  onClick={askNotifications}
                  className="ct-btn rounded-xl border border-sky-300 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                >
                  Allow browser notifications
                </button>
              )}
            </>
          )}

          {active === "preferences" && (
            <>
              <div className={card}>
                <p className="text-sm font-bold text-slate-900">Place preference</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  What kind of stops you like most.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(
                    [
                      ["none", "No preference"],
                      ["indoor", "Indoor"],
                      ["outdoor", "Outdoor"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChange({ envPref: id })}
                      aria-pressed={settings.envPref === id}
                      className={seg(settings.envPref === id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <SettingsToggle
                on={settings.prefWins}
                onChange={(v) => onChange({ prefWins: v })}
                label="My preference beats the weather"
                hint="On: the planner follows your preference even when rain is likely, and warns you. Off: rain moves stops to indoor places."
              />
            </>
          )}

          {active === "data" && (
            <>
              <div className={card}>
                <p className="text-sm font-bold text-slate-900">Temperature unit</p>
                <div className="mt-3 flex gap-2">
                  {(["C", "F"] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onChange({ tempUnit: u })}
                      aria-pressed={settings.tempUnit === u}
                      className={seg(settings.tempUnit === u)}
                    >
                      °{u}
                    </button>
                  ))}
                </div>
              </div>
              <div className={card}>
                <p className="text-sm font-bold text-slate-900">Default currency</p>
                <div className="mt-3 flex gap-2">
                  {(["MYR", "USD"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onChange({ currency: c })}
                      aria-pressed={settings.currency === c}
                      className={seg(settings.currency === c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className={card}>
                <p className="text-sm font-bold text-slate-900">Clear local data</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Removes packing lists and place categories (Will go, Visited…)
                  stored on this device. Saved places and itineraries in your
                  account are kept.
                </p>
                <button
                  type="button"
                  onClick={onClearLocal}
                  className="ct-btn mt-3 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Clear local data
                </button>
              </div>
            </>
          )}

          {active === "about" && (
            <>
              <div className={card}>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="font-bold text-slate-500">Version</dt>
                    <dd className="font-semibold text-slate-900">{APP_VERSION}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="font-bold text-slate-500">Connection status</dt>
                    <dd className="flex items-center gap-2 font-semibold text-slate-900">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          status.clientReady ? "bg-emerald-500" : "bg-red-500"
                        }`}
                      />
                      {status.clientReady
                        ? `Connected (${status.attractionsCount} places)`
                        : "Disconnected"}
                    </dd>
                  </div>
                </dl>
              </div>
              <div className={card}>
                <p className="text-sm font-bold text-slate-900">Send feedback</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Found a bug or have an idea? It opens your email app.
                </p>
                <a
                  href={`mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(
                    "ClimaTrip feedback"
                  )}`}
                  className="ct-btn mt-3 inline-block rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Email {FEEDBACK_EMAIL}
                </a>
              </div>
              {(PRIVACY_URL || TERMS_URL) && (
                <div className="flex flex-wrap gap-4 text-xs font-semibold">
                  {PRIVACY_URL && (
                    <a
                      href={PRIVACY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 underline hover:text-sky-900"
                    >
                      Privacy policy
                    </a>
                  )}
                  {TERMS_URL && (
                    <a
                      href={TERMS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 underline hover:text-sky-900"
                    >
                      Terms
                    </a>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function toUnit(celsius: number, unit: "C" | "F"): number {
  return Math.round(unit === "F" ? (celsius * 9) / 5 + 32 : celsius);
}

export default function ClimaTripPage() {
  // Back-to-top button
  const [showBackToTop, setShowBackToTop] = useState(false);
  // Masthead condenses on scroll (hysteresis stops flicker at the threshold)
  const [headerCondensed, setHeaderCondensed] = useState(false);

  useEffect(() => {
    function onScroll() {
      const y = window.scrollY;
      setHeaderCondensed((prev) => (prev ? y > 20 : y > 80));
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    function onScroll() {
      setShowBackToTop(window.scrollY > 400);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const [activeTab, setActiveTab] = useState<PlannerTab>("attractions");
  const [activeIntroTab, setActiveIntroTab] = useState<
    "calendar" | "shield" | "packing"
  >("calendar");

  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
    // Gate flow: loading screen -> sign in / sign up (or guest) -> planner
  const [loadDone, setLoadDone] = useState(false);
  const [entered, setEntered] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Someone with a saved session skips the login screen
  useEffect(() => {
    if (loadDone && !checkingAuth && user && !entered && !authBusy) {
      setEntered(true);
    }
  }, [loadDone, checkingAuth, user, entered, authBusy]);

  async function gateAuth(
    mode: "signin" | "signup",
    mail: string,
    pass: string
  ): Promise<GateResult> {
    if (!supabase) {
      return {
        ok: false,
        tone: "error",
        message: "We can't reach the server right now. Try again, or browse as a guest.",
      };
    }
    setAuthBusy(true);
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email: mail, password: pass });
      if (error) {
        setAuthBusy(false);
        return { ok: false, tone: "error", message: error.message };
      }
      if (!data.session) {
        setAuthBusy(false);
        return {
          ok: false,
          tone: "info",
          message: "Almost there. Check your inbox to confirm your email, then sign in.",
        };
      }
      return { ok: true, message: "" };
    }
    const { error } = await supabase.auth.signInWithPassword({ email: mail, password: pass });
    if (error) {
      setAuthBusy(false);
      return { ok: false, tone: "error", message: error.message };
    }
    return { ok: true, message: "" };
  }

  function leaveToLogin() {
    // Back to the loading screen only. The session is kept, so a signed-in
    // user goes straight back into the planner once loading finishes.
    setAuthBusy(false);
    setLoadDone(false);
    setEntered(false);
  }

  async function signOutAndLeave() {
    await handleSignOut();
    setAuthBusy(false);
    setLoadDone(false);
    setEntered(false);
  }

  // Attractions & Saved Places
  const [searchQuery, setSearchQuery] = useState("");
  const [envFilter, setEnvFilter] = useState<
    "all" | "indoor" | "outdoor" | "mixed"
  >("all");
  const [attractions, setAttractions] = useState<AttractionRow[]>([]);
  const [savedPlaceIds, setSavedPlaceIds] = useState<string[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
    // Attraction detail popup
  const [detailPlace, setDetailPlace] = useState<AttractionRow | null>(null);
  const [detailRow, setDetailRow] = useState<DbRow | null>(null);
  const [detailHours, setDetailHours] = useState<DbRow[]>([]);
  const [detailSources, setDetailSources] = useState<DbRow[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailClosing, setDetailClosing] = useState(false);
  const [toastShown, setToastShown] = useState(false);
  // Home tab: filters + location sync
  const [showFilters, setShowFilters] = useState(false);
  const [priceFilter, setPriceFilter] = useState<
    "all" | "free" | "under20" | "20plus"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [syncingLocation, setSyncingLocation] = useState(false);
  const [userCoords, setUserCoords] = useState<{
    lat: number;
    lon: number;
  } | null>(null);

  function handleSyncLocation() {
    if (!settings.locationOn) {
      notify("Location is turned off. Turn it on in Settings → Permissions.", "info");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      notify("Location isn't supported on this browser.", "error");
      return;
    }
    setSyncingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setSyncingLocation(false);
        notify("Location synced. Nearest places are shown first.", "success");
      },
      (err) => {
        setSyncingLocation(false);
        notify(
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied. Allow it in your browser to sync."
            : "Couldn't get your location. Please try again.",
          "error"
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  // Calendar Start Date + How Many Days + Drag/Click Range
  const [startDate, setStartDate] = useState("2026-12-06");
  const [tripDays, setTripDays] = useState<number>(3);
  const [isDraggingDays, setIsDraggingDays] = useState(false);

  const endDate = useMemo(() => {
    return addDaysIso(startDate, Math.max(1, tripDays) - 1);
  }, [startDate, tripDays]);

  useEffect(() => {
  let active = true;
  if (!supabase) {
    console.error("Supabase client is null. Check NEXT_PUBLIC_SUPABASE_URL and key in .env.local.");
    notify("We're having trouble connecting. Please try again later.", "error");
    setCheckingAuth(false);
    return;
  }

  supabase.auth
    .getUser()
    .then(({ data }) => {
      if (!active) return;
      setUser(data.user ?? null);
    })
    .finally(() => {
      if (active) setCheckingAuth(false);
    });

  const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!active) return;
    setUser(session?.user ?? null);
  });

  return () => {
    active = false;
    listener.subscription.unsubscribe();
  };
}, []);

  function handleEndDateInputChange(nextEnd: string) {
    if (!isValidIsoDate(startDate) || !isValidIsoDate(nextEnd)) return;
    const diff = getInclusiveTripDays(startDate, nextEnd);
    if (diff === null) return;
    if (diff < 1) {
      setDateError("Return date cannot be earlier than departure date.");
      return;
    }
    setDateError(null);
    setTripDays(diff);
  }

  const [tripTitle, setTripTitle] = useState("ClimaTrip: Johor Getaway");
  const [dateError, setDateError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [stopHours, setStopHours] = useState<Record<string, number>>({});
  // Plan mode boxes + collapsible trip tools container
  const [planMode, setPlanMode] = useState<PlanMode | null>(null);
  const [mixKeepIds, setMixKeepIds] = useState<string[]>([]);
  const [showTripTools, setShowTripTools] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);
  const [assistantFull, setAssistantFull] = useState(false);
  const [assistantAutoDone, setAssistantAutoDone] = useState(false);
  const [assistantSay, setAssistantSay] = useState("");

  // Switching tabs resets the assistant so it auto-fullscreens again next time
  useEffect(() => {
    setShowAssistant(false);
    setAssistantFull(false);
    setAssistantAutoDone(false);
  }, [activeTab]);

  function handleToggleAssistant() {
    if (showAssistant) {
      setShowAssistant(false);
      return;
    }
    setShowAssistant(true);
    if (!assistantAutoDone) {
      setAssistantFull(true);
      setAssistantAutoDone(true);
    }
  }
  const [dayAssign, setDayAssign] = useState<Record<string, number>>({});
  const [aiPickedIds, setAiPickedIds] = useState<string[]>([]);
  const [fixLog, setFixLog] = useState<FixNote[]>([]);
  const [fixPending, setFixPending] = useState<FixProposal | null>(null);
  const [fixConfirmStep, setFixConfirmStep] = useState<0 | 1 | 2>(0);
  // Opening hours per attraction, loaded from attraction_operating_hours
  const [hoursByPlace, setHoursByPlace] = useState<Record<string, DbRow[]>>({});

  useEffect(() => {
    const client = supabase;
    if (!client || selectedIds.length === 0) return;
    const missing = selectedIds.filter((id) => !(id in hoursByPlace));
    if (missing.length === 0) return;

    let active = true;
    client
      .from("attraction_operating_hours")
      .select("*")
      .in("attraction_id", missing)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.warn("operating hours:", error.message);
          return;
        }
        const next: Record<string, DbRow[]> = {};
        for (const id of missing) next[id] = [];
        for (const r of (data ?? []) as DbRow[]) {
          const id = String(r.attraction_id);
          if (!next[id]) next[id] = [];
          next[id].push(r);
        }
        setHoursByPlace((prev) => ({ ...prev, ...next }));
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds]);

  const [liveWeather, setLiveWeather] = useState<DayWeather[]>([]);
  // Hourly forecast for the trip area: date -> hour (0-23) -> values
  const [hourlyIndex, setHourlyIndex] = useState<
    Record<string, Record<number, HourlyPoint>>
  >({});

  const [fetchingWeather, setFetchingWeather] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string>("");
  const [explainingPlan, setExplainingPlan] = useState(false);
  const [forecastNotice, setForecastNotice] = useState<string | null>(null);
  // Backend Connection Status
  const [backendStatus, setBackendStatus] = useState<BackendStatus>({
    clientReady: Boolean(supabase),
    attractionsCount: 0,
    forecastMode: "idle",
    forecastDetail: "Not fetched yet (click Fetch Weather Forecast)",
    explainMode: "idle",
    explainDetail: "Not invoked yet (click Explain Weather Plan)",
  });

  // Plan Tools state
  const [currency, setCurrency] = useState<"MYR" | "USD">("MYR");
  const [packStore, setPackStore] = useState<Record<string, PackingState>>({});
  const [packScope, setPackScope] = useState<string>("current");
  const [packingLoaded, setPackingLoaded] = useState(false);
  const [draftItem, setDraftItem] = useState("");
  const [packSuggestions, setPackSuggestions] = useState<string[]>([]);
  const [suggestingPack, setSuggestingPack] = useState(false);
    // App settings (saved on this device)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  function updateSettings(patch: Partial<AppSettings>) {
    setSettings((prev) => ({ ...prev, ...patch }));
  }

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const next = {
          ...DEFAULT_SETTINGS,
          ...(JSON.parse(raw) as Partial<AppSettings>),
        };
        setSettings(next);
        setCurrency(next.currency);
      }
    } catch {
      // ignore storage errors
    } finally {
      setSettingsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings, settingsLoaded]);

  // Default currency follows the setting
  useEffect(() => {
    setCurrency(settings.currency);
  }, [settings.currency]);

  // Turning location off forgets the synced position
  useEffect(() => {
    if (!settings.locationOn) setUserCoords(null);
  }, [settings.locationOn]);

  // Light / dark / system
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark =
        settings.theme === "dark" || (settings.theme === "system" && mq.matches);
      root.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    if (settings.theme !== "system") return;
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme]);

  function handleClearLocalData() {
    if (
      !window.confirm(
        "Clear packing lists and place categories stored on this device? Saved places and itineraries in your account are kept."
      )
    )
      return;
    try {
      window.localStorage.removeItem(PACKING_STORAGE_KEY);
      window.localStorage.removeItem(statusStorageKey);
    } catch {
      // ignore storage errors
    }
    setPackStore({});
    setPlaceStatus({});
    setStatusFilter("all");
    notify("Local data cleared.", "success");
  }

  // Saved Itineraries & Saved Trips
  const [itineraries, setItineraries] = useState<ItineraryRow[]>([]);
  const [savedTripIds, setSavedTripIds] = useState<string[]>([]);
  const [expandedTripId, setExpandedTripId] = useState<string | null>(null);
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [savingTrip, setSavingTrip] = useState(false);

  // Profile & Notification Settings Drawer
  const [showPrefs, setShowPrefs] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [rainAlertsEnabled, setRainAlertsEnabled] = useState(true);

  const [toast, setToast] = useState<{
    message: string;
    tone: "info" | "success" | "error";
  } | null>(null);

  function notify(
    message: string,
    tone: "info" | "success" | "error" = "info"
  ) {
    setToast({ message, tone });
    setToastShown(true);
  }

  function validateDateSelection(
    startStr: string,
    daysCount: number
  ): number | null {
    if (!isValidIsoDate(startStr)) {
      setDateError("Please pick a valid departure date from the calendar.");
      return null;
    }
    if (!Number.isInteger(daysCount) || daysCount < 1) {
      setDateError("Trip duration must be at least 1 day.");
      return null;
    }
    const computedEnd = addDaysIso(startStr, daysCount - 1);
    const verifiedDays = getInclusiveTripDays(startStr, computedEnd);
    if (!verifiedDays) {
      setDateError("Could not calculate trip dates.");
      return null;
    }
    setDateError(null);
    return verifiedDays;
  }

  const effectiveDays = useMemo(() => {
    return Math.max(1, tripDays);
  }, [tripDays]);

  // Keep weather dates aligned automatically when startDate or tripDays changes
    // Build each trip day from the hourly forecast when dates or forecast change
  useEffect(() => {
    validateDateSelection(startDate, tripDays);
    if (!isValidIsoDate(startDate)) return;

    if (!user) {
      setLiveWeather([]);
      return;
    }

    setLiveWeather(
      Array.from({ length: effectiveDays }, (_, idx) => {
        const date = addDaysIso(startDate, idx);
        return summarizeDay(date, hourlyIndex[date]);
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, tripDays, effectiveDays, hourlyIndex, user]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PACKING_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const store: Record<string, PackingState> = {};
        if (parsed && typeof parsed === "object" && "checked" in parsed) {
          // legacy single-list format
          store.current = normalizePacking(parsed as Partial<PackingState>);
        } else {
          for (const [k, v] of Object.entries(parsed ?? {})) {
            store[k] = normalizePacking(v as Partial<PackingState>);
          }
        }
        setPackStore(store);
      }
    } catch {
      // ignore storage errors
    } finally {
      setPackingLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!packingLoaded) return;
    try {
      window.localStorage.setItem(PACKING_STORAGE_KEY, JSON.stringify(packStore));
    } catch {
      // ignore storage errors
    }
  }, [packStore, packingLoaded]);

    // Saved place status (Will go / In progress / Visited / Blacklist)
  const [placeStatus, setPlaceStatus] = useState<Record<string, PlaceStatus>>({});
  const [statusFilter, setStatusFilter] = useState<
    "all" | "unsorted" | PlaceStatus
  >("all");
  const [statusLoadedKey, setStatusLoadedKey] = useState<string | null>(null);
  const statusStorageKey = `${PLACE_STATUS_STORAGE_PREFIX}${user?.id ?? "guest"}`;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(statusStorageKey);
      setPlaceStatus(raw ? (JSON.parse(raw) as Record<string, PlaceStatus>) : {});
    } catch {
      setPlaceStatus({});
    }
    setStatusLoadedKey(statusStorageKey);
  }, [statusStorageKey]);

  useEffect(() => {
    if (statusLoadedKey !== statusStorageKey) return;
    try {
      window.localStorage.setItem(statusStorageKey, JSON.stringify(placeStatus));
    } catch {
      // ignore storage errors
    }
  }, [placeStatus, statusLoadedKey, statusStorageKey]);

  const attractionById = useMemo(() => {
    const map = new Map<string, AttractionRow>();
    for (const item of attractions) {
      map.set(item.id, item);
    }
    return map;
  }, [attractions]);

    const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of attractions) {
      for (const c of parseStringArray(item.categories)) {
        const t = c.trim();
        if (t) set.add(t);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [attractions]);

  const filteredAttractions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = attractions.filter((item) => {
      if (
        envFilter !== "all" &&
        (item.environment || "").toLowerCase() !== envFilter
      )
        return false;

      const fee = Number(item.entrance_fee) || 0;
      if (priceFilter === "free" && fee > 0) return false;
      if (priceFilter === "under20" && !(fee > 0 && fee < 20)) return false;
      if (priceFilter === "20plus" && fee < 20) return false;

      const cats = parseStringArray(item.categories);
      if (
        categoryFilter !== "all" &&
        !cats.some((c) => c.trim() === categoryFilter)
      )
        return false;

      if (q) {
        const hay = [
          item.name,
          item.address,
          item.poi_code,
          item.description,
          item.state_or_territory,
          ...cats,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const descLen = (a: AttractionRow) => String(a.description ?? "").trim().length;
    const far = 1e9;

    return [...list].sort((a, b) => {
      const la = descLen(a);
      const lb = descLen(b);
      // 1) places that have a description always come first
      if (la > 0 !== lb > 0) return la > 0 ? -1 : 1;
      // 2) once location is synced, nearest first within each group
      if (userCoords) {
        const diff =
          (getDistanceKm(userCoords, a) ?? far) -
          (getDistanceKm(userCoords, b) ?? far);
        if (diff !== 0) return diff;
      }
      // 3) longer descriptions first (descending)
      return lb - la;
    });
  }, [
    attractions,
    searchQuery,
    envFilter,
    priceFilter,
    categoryFilter,
    userCoords,
  ]);

  function getHourForAttraction(id: string, indexFallback = 0): number {
    if (typeof stopHours[id] === "number") return stopHours[id];
    const defaults = [9, 13, 17];
    return defaults[indexFallback % defaults.length];
  }

  function updateStopHour(attractionId: string, nextHour: number) {
    setStopHours((prev) => ({ ...prev, [attractionId]: nextHour }));
  }

  function rainAtHour(hour: number, dayIndex = 0): number {
    const day = liveWeather[dayIndex];
    if (!day || day.noForecast) return 0;
    const point = hourlyIndex[day.date]?.[hour];
    if (point && point.rainProbability !== null) {
      return Math.round(point.rainProbability);
    }
    return day.rainChance;
  }

  const selectedStops = useMemo(() => {
    return selectedIds
      .map((id, idx) => ({
        attractionId: id,
        hour: getHourForAttraction(id, idx),
        place: attractionById.get(id),
      }))
      .filter(
        (
          s
        ): s is { attractionId: string; hour: number; place: AttractionRow } =>
          Boolean(s.place)
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds, stopHours, attractionById]);

  const totalFeesMYR = useMemo(() => {
    return selectedStops.reduce(
      (sum, s) => sum + (Number(s.place.entrance_fee) || 0),
      0
    );
  }, [selectedStops]);

  const formattedBudget =
    currency === "MYR"
      ? `RM ${totalFeesMYR.toFixed(2)}`
      : `$${(totalFeesMYR * USD_RATE).toFixed(2)}`;

    const activeScope = useMemo(
    () =>
      packScope !== "current" && !itineraries.some((t) => t.id === packScope)
        ? "current"
        : packScope,
    [packScope, itineraries]
  );

    // ---- Accommodation: where you'll stay (no prices) ----
  const [accommodations, setAccommodations] = useState<AccommodationRow[]>([]);
  const [stayId, setStayId] = useState<string | null>(null);
  const [stayQuery, setStayQuery] = useState("");
  const [stayType, setStayType] = useState("all");
  const [showStayList, setShowStayList] = useState(false);
  const [loadingStay, setLoadingStay] = useState(true);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setLoadingStay(false);
      return;
    }
    let active = true;
    client
      .from("accommodations")
      .select(
        "id, name, accommodation_type, latitude, longitude, district, state, address, check_in_time, check_out_time"
      )
      .limit(1000)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.warn("accommodations:", error.message);
          setAccommodations([]);
        } else {
          setAccommodations((data ?? []) as AccommodationRow[]);
        }
        setLoadingStay(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stayPick = useMemo(
    () => accommodations.find((a) => a.id === stayId) ?? null,
    [accommodations, stayId]
  );

  // Closest places to stay: lowest average distance to all planned stops
  const stayNear = useMemo(() => {
    const stops = selectedStops.filter(
      (s) => s.place.latitude != null && s.place.longitude != null
    );
    if (stops.length === 0) return [];
    const out: { place: AccommodationRow; km: number }[] = [];
    for (const a of accommodations) {
      if (!(a.name ?? "").trim() || a.latitude == null || a.longitude == null) continue;
      const from = { lat: Number(a.latitude), lon: Number(a.longitude) };
      if (!Number.isFinite(from.lat) || !Number.isFinite(from.lon)) continue;
      let sum = 0;
      let n = 0;
      for (const s of stops) {
        const d = getDistanceKm(from, s.place);
        if (d !== null) {
          sum += d;
          n++;
        }
      }
      if (n > 0) out.push({ place: a, km: sum / n });
    }
    return out.sort((x, y) => x.km - y.km).slice(0, 3);
  }, [selectedStops, accommodations]);

  const activeTrip = useMemo(
    () =>
      activeScope === "current"
        ? null
        : itineraries.find((t) => t.id === activeScope) ?? null,
    [activeScope, itineraries]
  );

  const packing = useMemo(
    () => normalizePacking(packStore[activeScope]),
    [packStore, activeScope]
  );

  function setPacking(updater: (prev: PackingState) => PackingState) {
    setPackStore((store) => ({
      ...store,
      [activeScope]: updater(normalizePacking(store[activeScope])),
    }));
  }

  const packContext = useMemo(() => {
    if (!activeTrip) {
      return {
        places: selectedStops.map((s) => s.place),
        maxRain: Math.max(0, ...liveWeather.map((w) => w.rainChance)),
        maxTemp: Math.max(0, ...liveWeather.map((w) => w.maxTemp)),
        rainySlot: selectedStops.some(
          (s, idx) => rainAtHour(s.hour, idx) >= RAIN_LIKELY
        ),
      };
    }
    const places: AttractionRow[] = [];
    let maxRain = 0;
    let maxTemp = 0;
    for (const d of parsePlanDays(activeTrip.plan)) {
      maxRain = Math.max(maxRain, d.weather?.rainChance ?? 0);
      maxTemp = Math.max(maxTemp, d.weather?.maxTemp ?? 0);
      for (const s of d.stops ?? []) {
        const p = attractionById.get(s.attractionId);
        if (p) places.push(p);
      }
    }
    return { places, maxRain, maxTemp, rainySlot: maxRain >= RAIN_LIKELY };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrip, selectedStops, liveWeather, attractionById]);

  const autoPackingItems = useMemo(() => {
    const list = ["Refillable water bottle"];
    const places = packContext.places;

    if (places.some((p) => (p.environment || "").toLowerCase() === "outdoor")) {
      list.push("Sunscreen & sunglasses", "Hat or cap");
    }

    if (packContext.rainySlot || packContext.maxRain >= RAIN_LIKELY) {
      list.push("Compact umbrella or rain jacket");
    }

    const allCats = places
      .flatMap((p) => parseStringArray(p.categories))
      .join(" ")
      .toLowerCase();

    if (allCats.includes("beach") || allCats.includes("island")) {
      list.push("Swimwear & towel", "Water-resistant bag");
    }
    if (
      allCats.includes("nature") ||
      allCats.includes("adventure") ||
      allCats.includes("wildlife")
    ) {
      list.push("Insect repellent", "Comfortable walking shoes");
    }
    if (
      allCats.includes("religious") ||
      allCats.includes("culture") ||
      allCats.includes("heritage")
    ) {
      list.push("Modest attire for temples & heritage sites");
    }

    return list;
  }, [packContext]);

  const allPackingItems = useMemo(
    () =>
      Array.from(
        new Set([...autoPackingItems, ...packing.custom, ...packing.ai])
      ).filter((item) => !packing.hidden.includes(item)),
    [autoPackingItems, packing]
  );

  const packedCount = allPackingItems.filter(
    (item) => packing.checked[item]
  ).length;

  function togglePackItem(item: string) {
    setPacking((prev) => ({
      ...prev,
      checked: { ...prev.checked, [item]: !prev.checked[item] },
    }));
  }

  function handleAddCustomPacking(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draftItem.trim();
    if (!trimmed) return;
    if (allPackingItems.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
      notify("That item is already on the list.", "info");
      return;
    }
    setPacking((prev) => ({
      ...prev,
      custom: [...prev.custom, trimmed],
      hidden: prev.hidden.filter((h) => h.toLowerCase() !== trimmed.toLowerCase()),
    }));
    setDraftItem("");
  }

  function handleDeletePackItem(item: string) {
    setPacking((prev) => {
      const checked = { ...prev.checked };
      delete checked[item];
      return {
        checked,
        custom: prev.custom.filter((i) => i !== item),
        ai: prev.ai.filter((i) => i !== item),
        hidden:
          autoPackingItems.includes(item) && !prev.hidden.includes(item)
            ? [...prev.hidden, item]
            : prev.hidden,
      };
    });
  }

  function handleClearPacking() {
    if (allPackingItems.length === 0) return;
    if (!window.confirm("Remove every item from this packing list?")) return;
    setPacking(() => ({
      checked: {},
      custom: [],
      ai: [],
      hidden: [...autoPackingItems],
    }));
    setPackSuggestions([]);
  }

  function handleRestorePacking() {
    setPacking((prev) => ({ ...prev, hidden: [] }));
  }

  function handleSelectPackScope(id: string) {
    setPackScope(id);
    setPackSuggestions([]);
    setDraftItem("");
  }

  async function handleSuggestPacking() {
    setSuggestingPack(true);
    try {
      const places = packContext.places;
      const have = new Set(allPackingItems.map((i) => i.toLowerCase()));
      let suggestions: string[] = [];

      if (supabase) {
        const { data, error } = await supabase.functions.invoke("packing-suggest", {
          body: {
            title: activeTrip?.title ?? tripTitle,
            maxRain: packContext.maxRain,
            maxTemp: packContext.maxTemp,
            places: places.map((p) => ({
              name: p.name,
              environment: p.environment,
              categories: parseStringArray(p.categories),
            })),
            existing: allPackingItems,
          },
        });
        if (!error && data) {
          const raw = Array.isArray(data)
            ? data
            : (data as { items?: unknown }).items;
          if (Array.isArray(raw)) suggestions = raw.map(String);
        }
      }

      if (suggestions.length === 0) {
        const cats = places
          .flatMap((p) => parseStringArray(p.categories))
          .join(" ")
          .toLowerCase();
        const hasOutdoor = places.some(
          (p) => (p.environment || "").toLowerCase() !== "indoor"
        );
        const ideas = [
          "Power bank",
          "Phone charger & cable",
          "Hand sanitizer & tissues",
          "Small cash (RM notes & coins)",
          "Reusable tote bag",
          "Plastic bag for wet items",
          "Basic first-aid kit",
        ];
        if (packContext.maxRain >= 50) {
          ideas.push("Waterproof phone pouch", "Spare socks", "Quick-dry towel", "Poncho");
        }
        if (packContext.maxTemp >= 32) {
          ideas.push("Cooling towel or portable fan", "Electrolyte sachets", "Light breathable clothes");
        }
        if (hasOutdoor) ideas.push("Wet wipes");
        if (cats.includes("beach") || cats.includes("island")) {
          ideas.push("Flip-flops", "Dry bag", "Reef-safe sunscreen");
        }
        if (
          cats.includes("nature") ||
          cats.includes("adventure") ||
          cats.includes("wildlife") ||
          cats.includes("hill")
        ) {
          ideas.push("Shoes with good grip", "Trail snacks", "Small torch");
        }
        if (
          cats.includes("religious") ||
          cats.includes("culture") ||
          cats.includes("heritage")
        ) {
          ideas.push("Scarf or sarong", "Socks for mosque or temple visits");
        }
        if (cats.includes("food") || cats.includes("market")) {
          ideas.push("Cash for street food");
        }
        suggestions = ideas;
      }

      const clean = Array.from(
        new Set(suggestions.map((s) => s.trim()).filter(Boolean))
      )
        .filter((s) => !have.has(s.toLowerCase()))
        .slice(0, 12);

      setPackSuggestions(clean);
      notify(
        clean.length > 0
          ? "Suggestions ready. Tap one to add it."
          : "Nothing new to suggest. Your list looks complete.",
        clean.length > 0 ? "success" : "info"
      );
    } catch (err) {
      console.error("Packing suggestions failed:", err);
      notify("Couldn't get suggestions. Please try again.", "error");
    } finally {
      setSuggestingPack(false);
    }
  }

  function handleAddSuggestion(item: string) {
    setPacking((prev) => ({
      ...prev,
      ai: prev.ai.includes(item) ? prev.ai : [...prev.ai, item],
      hidden: prev.hidden.filter((h) => h !== item),
    }));
    setPackSuggestions((prev) => prev.filter((s) => s !== item));
  }

  function handleAddAllSuggestions() {
    const items = packSuggestions;
    setPacking((prev) => ({
      ...prev,
      ai: [...prev.ai, ...items.filter((i) => !prev.ai.includes(i))],
      hidden: prev.hidden.filter((h) => !items.includes(h)),
    }));
    setPackSuggestions([]);
  }

  useEffect(() => {
    let active = true;
    if (!supabase) {
      setBackendStatus((prev) => ({
        ...prev,
        clientReady: false,
        forecastMode: "error",
        forecastDetail: "Missing NEXT_PUBLIC_SUPABASE_URL or ANON_KEY",
      }));
      notify(
        "Supabase client is null. Check NEXT_PUBLIC_SUPABASE_URL and key in apps/web/.env.local.",
        "error"
      );
      setCheckingAuth(false);
      return;
    }

    setBackendStatus((prev) => ({ ...prev, clientReady: true }));

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.user ?? null);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;
        setUser(session?.user ?? null);
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

    async function loadAttractions(keyword = "") {
    if (!supabase) return;
    setLoadingPlaces(true);
    try {
      let query = supabase
        .from("attractions")
        .select(
          "id, poi_code, name, description, state_or_territory, address, latitude, longitude, categories, environment, weather_considerations, entrance_fee, spending_min, spending_max"
        );

      const trimmed = keyword.trim();
      if (trimmed) {
        query = query.or(
          `name.ilike.%${trimmed}%,address.ilike.%${trimmed}%,poi_code.ilike.%${trimmed}%,description.ilike.%${trimmed}%`
        );
      }

      const { data, error } = await query
        .order("poi_code", { ascending: true })
        .limit(1000);

      if (error) {
        console.error("Attractions error:", error.message);
        notify("Couldn't load attractions. Please try again.", "error");
        setAttractions([]);
        setBackendStatus((prev) => ({ ...prev, attractionsCount: 0 }));
        return;
      }

      const rows = (data ?? []) as AttractionRow[];
      setAttractions(rows);
      setBackendStatus((prev) => ({ ...prev, attractionsCount: rows.length }));
      if (rows.length > 0 && selectedIds.length === 0) {
        setSelectedIds(rows.slice(0, 3).map((r) => r.id));
      }
    } catch (err) {
      console.error("Attractions load failed:", err);
      notify("Couldn't load attractions. Please try again.", "error");
      setAttractions([]);
    } finally {
      setLoadingPlaces(false);
    }
  }

    useEffect(() => {
    loadAttractions("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadUserBackendData(currentUser: User) {
    if (!supabase) return;
    setLoadingTrips(true);
    try {
      const { data: itinData, error: itinError } = await supabase
        .from("itineraries")
        .select("id, user_id, title, start_date, end_date, plan, created_at")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false });

      if (itinError) {
        notify(`Load itineraries error: ${itinError.message}`, "error");
        setItineraries([]);
      } else {
        const rows = (itinData ?? []) as ItineraryRow[];
        setItineraries(rows);
        if (rows.length > 0 && !expandedTripId) {
          setExpandedTripId(rows[0].id);
        }
      }

      const { data: placesData } = await supabase
        .from("saved_places")
        .select("*")
        .eq("user_id", currentUser.id);
      if (Array.isArray(placesData)) {
        const ids = placesData
          .map((p: Record<string, unknown>) =>
            String(p.attraction_id ?? p.place_id ?? p.id ?? "")
          )
          .filter(Boolean);
        setSavedPlaceIds(ids);
      }

      const { data: tripsData } = await supabase
        .from("saved_trips")
        .select("*")
        .eq("user_id", currentUser.id);
      if (Array.isArray(tripsData)) {
        const ids = tripsData
          .map((t: Record<string, unknown>) =>
            String(t.itinerary_id ?? t.trip_id ?? t.id ?? "")
          )
          .filter(Boolean);
        setSavedTripIds(ids);
      }

      const { data: profData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", currentUser.id)
        .maybeSingle();
      if (profData && typeof profData === "object") {
        const p = profData as Record<string, unknown>;
        if (typeof p.full_name === "string") setDisplayName(p.full_name);
        else if (typeof p.name === "string") setDisplayName(p.name);
      }

      const { data: notifData } = await supabase
        .from("notification_settings")
        .select("*")
        .eq("user_id", currentUser.id)
        .maybeSingle();
      if (notifData && typeof notifData === "object") {
        const n = notifData as Record<string, unknown>;
        if (typeof n.rain_alerts === "boolean")
          setRainAlertsEnabled(n.rain_alerts);
        else if (typeof n.weather_alerts === "boolean")
          setRainAlertsEnabled(n.weather_alerts);
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Failed to load user backend data",
        "error"
      );
    } finally {
      setLoadingTrips(false);
    }
  }

  useEffect(() => {
    if (!user) {
      setItineraries([]);
      setSavedPlaceIds([]);
      setSavedTripIds([]);
      return;
    }
    loadUserBackendData(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

    async function handleFetchForecast({ silent = true }: { silent?: boolean } = {}) {
    if (!supabase) return;
    if (!user) {
      setHourlyIndex({});
      setForecastNotice("Sign in to see the weather forecast.");
      return;
    }
    const validDays = validateDateSelection(startDate, tripDays);
    if (!validDays) return;

    setFetchingWeather(true);
    setForecastNotice(null);
    try {
      const { data, error } = await supabase
        .from("forecast_cache")
        .select("latitude, longitude, forecast_data, fetched_at");

      if (error || !Array.isArray(data) || data.length === 0) {
        console.warn("forecast_cache:", error?.message ?? "no rows");
        setHourlyIndex({});
        setForecastNotice("The forecast isn't available right now. Please try again later.");
        return;
      }

      // Use the district whose centre is nearest the first stop (Johor Bahru if none)
      const anchor = attractionById.get(selectedIds[0]);
      const from =
        anchor && anchor.latitude != null && anchor.longitude != null
          ? { lat: Number(anchor.latitude), lon: Number(anchor.longitude) }
          : { lat: 1.4927, lon: 103.7414 };

      let best = data[0] as Record<string, unknown>;
      let bestKm = Infinity;
      for (const row of data as Record<string, unknown>[]) {
        const km = getDistanceKm(from, {
          latitude: Number(row.latitude),
          longitude: Number(row.longitude),
        });
        if (km !== null && km < bestKm) {
          bestKm = km;
          best = row;
        }
      }

      const num = (v: unknown): number | null =>
        typeof v === "number" && Number.isFinite(v) ? v : null;
      const index: Record<string, Record<number, HourlyPoint>> = {};
      const records = Array.isArray(best.forecast_data)
        ? (best.forecast_data as Record<string, unknown>[])
        : [];
      for (const r of records) {
        const dt = String(r.datetime ?? "");
        const date = dt.slice(0, 10);
        const hour = Number(dt.slice(11, 13));
        if (!isValidIsoDate(date) || !Number.isFinite(hour)) continue;
        if (!index[date]) index[date] = {};
        index[date][hour] = {
          hour,
          temperature: num(r.temperature),
          rainProbability: num(r.rainProbability),
          precipitation: num(r.precipitation),
          windSpeed: num(r.windSpeed),
          thunderstorm: r.thunderstorm === true,
        };
      }
      setHourlyIndex(index);

      const dates = Object.keys(index).sort();
      const lastDate = dates[dates.length - 1];
      const ageHours =
        (Date.now() - new Date(String(best.fetched_at)).getTime()) / 3_600_000;
      if (lastDate && endDate > lastDate) {
        setForecastNotice(
          `The forecast covers up to ${lastDate}. Later days show "No forecast yet".`
        );
      } else if (Number.isFinite(ageHours) && ageHours > 8) {
        setForecastNotice("This forecast is more than 8 hours old. It refreshes every 3 hours.");
      }
      if (!silent) notify("Forecast updated.", "success");
    } catch (err) {
      console.error("Forecast lookup failed:", err);
      setForecastNotice("Couldn't update the forecast. Showing the last available data.");
    } finally {
      setFetchingWeather(false);
    }
  }

  // Reload the forecast when the trip window, first stop or sign-in changes
  const primaryStopId = selectedIds[0] ?? null;
  useEffect(() => {
    if (!supabase || checkingAuth) return;
    const timer = setTimeout(() => {
      handleFetchForecast({ silent: true });
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, tripDays, primaryStopId, user?.id, checkingAuth]);

  async function handleExplainPlan() {
  if (!supabase) return;
  setExplainingPlan(true);
  try {
    const chosenPlaces = selectedStops.map((s) => ({
      name: s.place.name,
      hour: s.hour,
      environment: s.place.environment,
    }));

    const { data, error } = await supabase.functions.invoke("explain", {
      body: {
        title: tripTitle,
        start_date: startDate,
        end_date: endDate,
        days: effectiveDays,
        comfortScore,
        stops: chosenPlaces,
        weather: liveWeather,
      },
    });

    if (error) {
      console.warn("explain edge function failed:", error.message);
      const highRainDays = liveWeather.filter((w) => w.rainChance >= 70).length;
      setAiExplanation(
        `Weather Advisory (${highRainDays} high-rain day(s), Comfort ${comfortScore}%): Prioritize indoor or covered Johor stops during afternoon showers, keep outdoor nature/hill stops for drier morning windows, and confirm entrance fees or operating hours before departing.`
      );
      return;
    }

    const text =
      typeof data === "string"
        ? data
        : String(
            (data as Record<string, unknown>)?.explanation ??
              (data as Record<string, unknown>)?.message ??
              JSON.stringify(data)
          );
    setAiExplanation(text);
  } catch (err) {
    console.error("Explain failed:", err);
    notify("Couldn't generate the explanation. Please try again.", "error");
  } finally {
    setExplainingPlan(false);
  }
}

  function toggleSelectedPlace(placeId: string) {
    setSelectedIds((prev) =>
      prev.includes(placeId)
        ? prev.filter((id) => id !== placeId)
        : [...prev, placeId]
    );
  }

  function handleSetPlaceStatus(placeId: string, next: PlaceStatus | "") {
    setPlaceStatus((prev) => {
      const copy = { ...prev };
      if (next) copy[placeId] = next;
      else delete copy[placeId];
      return copy;
    });
    if (next === "blacklist") {
      setSelectedIds((prev) => prev.filter((id) => id !== placeId));
    }
  }

  function handleAddSavedToPlanner(placeId: string) {
    if (placeStatus[placeId] === "blacklist") {
      notify("This place is blacklisted. Change its status to add it.", "error");
      return;
    }
    if (selectedIds.includes(placeId)) {
      setSelectedIds((prev) => prev.filter((id) => id !== placeId));
      notify("Removed from planner.", "info");
      return;
    }
    setSelectedIds((prev) => [...prev, placeId]);
    notify("Added to planner!", "success");
  }

  function closeDetail() {
    if (detailClosing) return;
    setDetailClosing(true);
    window.setTimeout(() => {
      setDetailPlace(null);
      setDetailClosing(false);
    }, 180);
  }

  async function openPlaceDetail(place: AttractionRow) {
    setDetailPlace(place);
    setDetailRow(null);
    setDetailHours([]);
    setDetailSources([]);
    if (!supabase) return;

    setLoadingDetail(true);
    try {
      const [full, hours, sources] = await Promise.all([
        supabase.from("attractions").select("*").eq("id", place.id).maybeSingle(),
        supabase
          .from("attraction_operating_hours")
          .select("*")
          .eq("attraction_id", place.id),
        supabase.from("attraction_sources").select("*").eq("attraction_id", place.id),
      ]);

      if (full.error) console.warn("attractions detail:", full.error.message);
      if (hours.error) console.warn("operating hours:", hours.error.message);
      if (sources.error) console.warn("attraction sources:", sources.error.message);

      setDetailRow((full.data as DbRow | null) ?? null);
      setDetailHours((hours.data as DbRow[] | null) ?? []);
      setDetailSources((sources.data as DbRow[] | null) ?? []);
    } catch (err) {
      console.error("Detail load failed:", err);
    } finally {
      setLoadingDetail(false);
    }
  }
  async function handleToggleSavePlace(e: React.MouseEvent, placeId: string) {
    e.stopPropagation();
    if (!supabase || !user) {
      notify("Sign in first to save places to saved_places.", "error");
      return;
    }

    const alreadySaved = savedPlaceIds.includes(placeId);
    if (alreadySaved) {
      setSavedPlaceIds((prev) => prev.filter((id) => id !== placeId));
      await supabase
        .from("saved_places")
        .delete()
        .eq("user_id", user.id)
        .eq("attraction_id", placeId);
      notify("Removed from saved_places.", "info");
      return;
    }

    const { error } = await supabase
      .from("saved_places")
      .insert({ user_id: user.id, attraction_id: placeId });
    if (error) {
      notify(`saved_places note: ${error.message}`, "error");
      return;
    }
    setSavedPlaceIds((prev) => [...prev, placeId]);
    notify("Bookmarked to saved places!", "success");
  }

  async function handleBookmarkTrip(tripId: string) {
    if (!supabase || !user) {
      notify("Sign in first to save trips to saved_trips.", "error");
      return;
    }

    const { error } = await supabase
      .from("saved_trips")
      .insert({ user_id: user.id, itinerary_id: tripId });
    if (error) {
      notify(`saved_trips note: ${error.message}`, "error");
      return;
    }
    setSavedTripIds((prev) =>
      prev.includes(tripId) ? prev : [...prev, tripId]
    );
    notify("Bookmarked trip to saved_trips!", "success");
  }

  async function handleDeleteItinerary(tripId: string) {
    if (!supabase || !user) return;
    const { error } = await supabase
      .from("itineraries")
      .delete()
      .eq("id", tripId)
      .eq("user_id", user.id);
    if (error) {
      notify(`Delete failed: ${error.message}`, "error");
      return;
    }
    setItineraries((prev) => prev.filter((t) => t.id !== tripId));
    notify("Deleted itinerary.", "info");
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !user) return;
    await supabase
      .from("profiles")
      .upsert({ id: user.id, full_name: displayName }, { onConflict: "id" });
    await supabase
      .from("notification_settings")
      .upsert(
        { user_id: user.id, rain_alerts: rainAlertsEnabled },
        { onConflict: "user_id" }
      );
    notify("Updated profile & notification settings!", "success");
    setShowPrefs(false);
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      notify("Supabase is not configured.", "error");
      return;
    }
    if (authMode === "signup") {
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) {
        notify(`Sign up failed: ${error.message}`, "error");
      } else {
        notify(
          "Sign up complete! Check your email if confirmation is enabled.",
          "success"
        );
      }
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      notify(`Sign in failed: ${error.message}`, "error");
    } else {
      notify("Signed in successfully!", "success");
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setItineraries([]);
    notify("Signed out.", "info");
  }

  const previewDays = useMemo<ItineraryDay[]>(() => {
    const buckets: PlanStop[][] = Array.from(
      { length: effectiveDays },
      () => []
    );
    const total = selectedStops.length;
    const assignedDay = (id: string): number | null => {
      const d = dayAssign[id];
      return typeof d === "number" && d >= 0 && d < effectiveDays ? d : null;
    };

    if (!selectedStops.some((s) => assignedDay(s.attractionId) !== null)) {
      // No explicit days yet: even split by order
      const base = Math.floor(total / effectiveDays);
      const extra = total % effectiveDays;
      let cursor = 0;
      for (let d = 0; d < effectiveDays; d++) {
        const count = base + (d < extra ? 1 : 0);
        for (const s of selectedStops.slice(cursor, cursor + count)) {
          buckets[d].push({ hour: s.hour, attractionId: s.attractionId });
        }
        cursor += count;
      }
    } else {
      // Explicit days: honour them, put new places in the emptiest day
      const loose: typeof selectedStops = [];
      for (const s of selectedStops) {
        const d = assignedDay(s.attractionId);
        if (d === null) loose.push(s);
        else buckets[d].push({ hour: s.hour, attractionId: s.attractionId });
      }
      for (const s of loose) {
        let target = 0;
        for (let d = 1; d < effectiveDays; d++) {
          if (buckets[d].length < buckets[target].length) target = d;
        }
        buckets[target].push({ hour: s.hour, attractionId: s.attractionId });
      }
    }

    return buckets.map((stops, dayIdx) => {
      const existingWeather = liveWeather[dayIdx];
      return {
        stops: [...stops].sort((a, b) => a.hour - b.hour),
        weather: existingWeather ?? {
          date: addDaysIso(startDate, dayIdx),
          maxTemp: 32,
          minTemp: 24,
          condition: "Showers",
          rainChance: 70,
          summary: "Passing showers possible; check hourly rain before outdoor stops.",
        },
      };
    });
  }, [effectiveDays, selectedStops, startDate, liveWeather, dayAssign]);

    const comfortScore = useMemo(() => {
    let total = 0;
    let count = 0;
    previewDays.forEach((day, d) => {
      if (liveWeather[d]?.noForecast) return;
      for (const s of day.stops) {
        const place = attractionById.get(s.attractionId);
        if (!place) continue;
        const env = (place.environment || "").toLowerCase();
        const rain = rainAtHour(s.hour, d);
        if (env === "outdoor") total += Math.max(15, 100 - rain);
        else if (env === "mixed") total += Math.max(45, 95 - Math.round(rain * 0.4));
        else total += 92;
        count++;
      }
    });
    return count === 0 ? 0 : Math.round(total / count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewDays, liveWeather, hourlyIndex, attractionById]);

  async function handleSaveItinerary(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      notify("Supabase is not configured.", "error");
      return;
    }
    if (!user) {
      notify("Please sign in first to save an itinerary.", "error");
      return;
    }
    const validDays = validateDateSelection(startDate, tripDays);
    if (!validDays) {
      notify(dateError || "Invalid start date or day count selection.", "error");
      return;
    }
    if (selectedIds.length === 0) {
      notify("Select at least one Johor attraction first.", "error");
      return;
    }

    setSavingTrip(true);
    try {
      const finalTitle =
        tripTitle.trim() ||
        `ClimaTrip: Johor ${startDate} to ${endDate} (${validDays} ${
          validDays === 1 ? "Day" : "Days"
        })`;
      const payload = {
        user_id: user.id,
        title: finalTitle,
        start_date: startDate,
        end_date: endDate,
        plan: {
          days: previewDays,
          stay: stayPick
            ? {
                id: stayPick.id,
                name: accomName(stayPick),
                type: accomTypeLabel(stayPick.accommodation_type),
              }
            : undefined,
        },
      };

      const { data, error } = await supabase
        .from("itineraries")
        .insert(payload)
        .select("id, user_id, title, start_date, end_date, plan, created_at")
        .single();

      if (error) {
        notify(`Save failed: ${error.message}`, "error");
        return;
      }

      const created = data as ItineraryRow;
      setItineraries((prev) => [created, ...prev]);
      setExpandedTripId(created.id);
      notify(`Saved "${finalTitle}" to Supabase itineraries!`, "success");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Failed to save itinerary",
        "error"
      );
    } finally {
      setSavingTrip(false);
    }
  }

    // GATE: loading screen, then sign in / sign up (or guest)
  if (!loadDone || !entered) {
    const waitingOnSession = checkingAuth || (Boolean(user) && !authBusy);
    return (
      <>
        {waitingOnSession ? (
        <div className="ct-gate-bg min-h-screen" />
        ) : (
          <AuthScreen
            onSubmit={gateAuth}
            onGuest={() => setEntered(true)}
            onEnter={() => setEntered(true)}
          />
        )}
        {!loadDone && <LoadingScreen onDone={() => setLoadDone(true)} />}
        <ClickFun />
      </>
    );
  }

    // PLANNER SCREEN
    const plannerTabs: TabItem[] = [
    { id: "attractions", label: "Home", badge: String(attractions.length) },
    { id: "saved", label: "Saved", badge: String(savedPlaceIds.length + itineraries.length) },
    { id: "plan", label: "Plan", badge: `${effectiveDays}d` },
    { id: "packing", label: "Packing", badge: `${packedCount}/${allPackingItems.length}` },
  ];

  function handleBuildItinerary(mode: PlanMode, keepOverride?: string[]) {
    const usable = (id: string) =>
      attractionById.has(id) && placeStatus[id] !== "blacklist";
    const savedIds = savedPlaceIds.filter(usable);
    const allIds = attractions.map((a) => a.id).filter(usable);

    let must: string[] = [];
    let other: string[] = [];
    if (mode === "saved") {
      must = savedIds;
    } else if (mode === "mix") {
      must = (keepOverride ?? mixKeepIds).filter(usable);
      other = allIds.filter((id) => !must.includes(id));
    } else {
      other = allIds;
    }

    if (must.length + other.length === 0) {
      notify(
        mode === "saved"
          ? "No saved places yet. Bookmark some in Home first."
          : "No attractions available to build from.",
        "error"
      );
      return;
    }

    const slotsPerDay = CANDIDATE_HOURS.length;
    const total = Math.min(effectiveDays * slotsPerDay, must.length + other.length);
    const base = Math.floor(total / effectiveDays);
    const extra = total % effectiveDays;
    const hourSets: Record<number, number[]> = {
      1: [9],
      2: [9, 15],
      3: [9, 13, 17],
      4: [9, 11, 13, 15],
      5: [9, 11, 13, 15, 17],
    };

    const remMust = [...must];
    const remOther = [...other];
    const nextIds: string[] = [];
    const nextHours: Record<string, number> = {};
    const nextDays: Record<string, number> = {};
    const pref = settings.envPref;
    let rainStops = 0;

    const envOfId = (id: string) =>
      (attractionById.get(id)?.environment || "").toLowerCase();

    for (let d = 0; d < effectiveDays; d++) {
      const count = base + (d < extra ? 1 : 0);
      const hours = hourSets[count] ?? [];
      for (const h of hours) {
        const rainy = rainAtHour(h, d) >= RAIN_LIKELY;

        let wantEnv: string[];
        if (pref === "none") {
          wantEnv = rainy ? ["indoor", "mixed"] : ["outdoor", "mixed"];
        } else if (settings.prefWins || !rainy) {
          wantEnv = [pref, "mixed"];
        } else {
          wantEnv = ["indoor", "mixed"];
        }

        // best match by environment order; otherwise just take the first place
        const bestIndex = (list: string[]) => {
          for (const env of wantEnv) {
            const i = list.findIndex((id) => envOfId(id) === env);
            if (i >= 0) return i;
          }
          return 0;
        };

        let pickId: string | undefined;
        if (remMust.length > 0) {
          pickId = remMust.splice(bestIndex(remMust), 1)[0];
        } else {
          pickId = remOther.splice(bestIndex(remOther), 1)[0];
        }
        if (pickId) {
          nextIds.push(pickId);
          nextHours[pickId] = h;
          nextDays[pickId] = d;
          if (rainy && envOfId(pickId) !== "indoor") rainStops++;
        }
      }
    }

    const mustSet = new Set(must);
    setSelectedIds(nextIds);
    setStopHours(nextHours);
    setDayAssign(nextDays);
    setAiPickedIds(nextIds.filter((id) => !mustSet.has(id)));
    setFixPending(null);
    setFixConfirmStep(0);
    notify(
      `Built ${nextIds.length} stops across ${effectiveDays} ${
        effectiveDays === 1 ? "day" : "days"
      }.${
        rainStops > 0
          ? ` ${rainStops} outdoor or mixed stop${
              rainStops === 1 ? "" : "s"
            } fall in rainy hours. Run Check Plan to review.`
          : ""
      }`,
      "success"
    );
  }

  function handleClearPlanner() {
    if (
      selectedIds.length === 0 &&
      !planMode &&
      mixKeepIds.length === 0 &&
      !packStore.current
    ) {
      notify("The planner is already empty.", "info");
      return;
    }
    if (
      !window.confirm(
        "Clear the planner and start fresh? Your saved places and saved itineraries are kept."
      )
    )
      return;

    setSelectedIds([]);
    setStopHours({});
    setDayAssign({});
    setAiPickedIds([]);
    setPlanMode(null);
    setStayId(null);
    setMixKeepIds([]);
    setFixLog([]);
    setFixPending(null);
    setFixConfirmStep(0);
    setAiExplanation("");
    setPackSuggestions([]);
    setPackStore((prev) => {
      const next = { ...prev };
      delete next.current;
      return next;
    });
    notify("Planner cleared. Pick a build mode to start fresh.", "success");
  }

  function renderSlotNotes(
    place: AttractionRow | undefined,
    hour: number,
    dayIdx: number,
    dateIso?: string
  ) {
    if (!place) return null;

    const notes: { tone: "warn" | "info"; text: string }[] = [];
    const weather = liveWeather[dayIdx];
    const rain = rainAtHour(hour, dayIdx);
    const maxTemp = weather?.maxTemp ?? 32;
    const condition = (weather?.condition || "").toLowerCase();
    const env = (place.environment || "").toLowerCase();
    const tags = parseStringArray(place.weather_considerations).map((t) =>
      t.trim().toLowerCase()
    );

    // Opening hours (from attraction_operating_hours)
    const rows = hoursByPlace[place.id];
    if (dateIso && isValidIsoDate(dateIso) && rows && rows.length > 0) {
      const lines = buildHoursLines(rows);
      const dow = new Date(`${dateIso}T00:00:00`).getDay();
      const todays = lines.filter((l) => l.days.includes(dow));

      if (todays.length === 0) {
        notes.push({
          tone: "warn",
          text: `No opening hours listed for ${DAY_NAMES[dow]}.`,
        });
      } else if (todays.every((l) => l.closed)) {
        notes.push({
          tone: "warn",
          text: `Closed on ${DAY_NAMES[dow]} — move this stop to another day.`,
        });
      } else {
        const slotMin = hour * 60;
        const isOpen = todays.some(
          (l) =>
            !l.closed &&
            l.openMin !== null &&
            l.closeMin !== null &&
            (l.closeMin > l.openMin
              ? slotMin >= l.openMin && slotMin < l.closeMin
              : slotMin >= l.openMin || slotMin < l.closeMin)
        );
        const first = todays.find((l) => !l.closed);
        if (!isOpen) {
          notes.push({
            tone: "warn",
            text: `Closed at ${formatHour(hour)} — open ${first?.open}–${first?.close}.`,
          });
        } else {
          notes.push({
            tone: "info",
            text: `Open ${first?.open}–${first?.close}`,
          });
        }
      }
    }

    // Weather notes (forecast + the place's own risk tags)
    if (env !== "indoor") {
      if (rain >= RAIN_LIKELY) {
        notes.push({
          tone: "warn",
          text: `Rain likely (${rain}%) at this hour — bring an umbrella or swap to an indoor stop.`,
        });
      } else if (rain >= 50) {
        notes.push({
          tone: "info",
          text: `Showers possible (${rain}%) — keep an umbrella handy.`,
        });
      }
      if (
        tags.includes("high_temperature") &&
        maxTemp >= 31 &&
        hour >= 11 &&
        hour <= 15
      ) {
        notes.push({
          tone: "info",
          text: `Hot midday (up to ${toUnit(maxTemp, settings.tempUnit)}°${settings.tempUnit}) — bring water and sun protection.`,
        });
      }
    }
    if (tags.includes("thunderstorm") && condition.includes("thunder")) {
      notes.push({
        tone: "warn",
        text: "Thunderstorms forecast — avoid exposed areas and have an indoor backup.",
      });
    }

    if (notes.length === 0) return null;

    return (
      <div className="mt-1.5 space-y-1">
        {notes.map((n, i) => (
          <p
            key={i}
            className={`rounded-lg px-2 py-1 text-[10px] leading-snug ${
              n.tone === "warn"
                ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                : "bg-slate-50 text-slate-600"
            }`}
          >
            {n.text}
          </p>
        ))}
      </div>
    );
  }

  async function handleFixPlan() {
    type Slot = { id: string; day: number; hour: number };
    type Issue = {
      kind: "overlap" | "rain" | "distance" | "closed";
      ids: string[];
      text: string;
    };

    const work: Slot[] = previewDays.flatMap((day, d) =>
      day.stops.map((s) => ({ id: s.attractionId, day: d, hour: s.hour }))
    );
    if (work.length === 0) {
      setFixLog([
        {
          tone: "info",
          text: "There are no stops to fix yet. Build or pick some places first.",
        },
      ]);
      setFixPending(null);
      return;
    }

    setFixLog([
      {
        tone: "info",
        text: "Checking rain, times, travel and opening hours…",
      },
    ]);

    // Load opening hours for every attraction so swaps can be checked too
    let hoursMap: Record<string, DbRow[]> = { ...hoursByPlace };
    if (supabase) {
      const { data, error } = await supabase
        .from("attraction_operating_hours")
        .select("*")
        .limit(2000);
      if (!error && Array.isArray(data)) {
        const fresh: Record<string, DbRow[]> = {};
        for (const a of attractions) fresh[a.id] = [];
        for (const r of data as DbRow[]) {
          const id = String(r.attraction_id);
          if (!fresh[id]) fresh[id] = [];
          fresh[id].push(r);
        }
        hoursMap = { ...hoursMap, ...fresh };
        setHoursByPlace(hoursMap);
      }
    }

    const addedAi: string[] = [];
    const nameOf = (id: string) => attractionById.get(id)?.name ?? id;
    const envOf = (id: string) =>
      (attractionById.get(id)?.environment || "").toLowerCase();
    const rainSensitive = (id: string) => envOf(id) !== "indoor";
    const isUserPick = (id: string) =>
      !aiPickedIds.includes(id) && !addedAi.includes(id);
    const dayLabel = (d: number) => `Day ${d + 1}`;
    const WHY: Record<Issue["kind"], string> = {
      overlap: "overlapping times",
      rain: "rain on an outdoor or mixed stop",
      distance: "not enough travel time",
      closed: "closed at that time",
    };
    const usable = (id: string) =>
      attractionById.has(id) && placeStatus[id] !== "blacklist";

    function openAt(id: string, day: number, hour: number): boolean {
      const rows = hoursMap[id];
      if (!rows || rows.length === 0) return true; // no data: don't block
      const iso = addDaysIso(startDate, day);
      if (!isValidIsoDate(iso)) return true;
      const dow = new Date(`${iso}T00:00:00`).getDay();
      const todays = buildHoursLines(rows).filter((l) => l.days.includes(dow));
      if (todays.length === 0) return true;
      const m = hour * 60;
      return todays.some(
        (l) =>
          !l.closed &&
          l.openMin !== null &&
          l.closeMin !== null &&
          (l.closeMin > l.openMin
            ? m >= l.openMin && m < l.closeMin
            : m >= l.openMin || m < l.closeMin)
      );
    }

    function pairOk(aId: string, aHour: number, bId: string, bHour: number) {
      const a = attractionById.get(aId);
      const b = attractionById.get(bId);
      if (!a || !b || a.latitude == null || a.longitude == null) return true;
      const km = getDistanceKm(
        { lat: Number(a.latitude), lon: Number(a.longitude) },
        b
      );
      if (km === null) return true;
      return km * TRAVEL_MIN_PER_KM + VISIT_MIN <= (bHour - aHour) * 60;
    }

    function collectIssues(list: Slot[]): Issue[] {
      const overlap: Issue[] = [];
      const closed: Issue[] = [];
      const rain: Issue[] = [];
      const dist: Issue[] = [];
      for (let d = 0; d < effectiveDays; d++) {
        const dayList = list
          .filter((w) => w.day === d)
          .sort((a, b) => a.hour - b.hour);
        for (let i = 0; i < dayList.length; i++) {
          const cur = dayList[i];
          const prev = dayList[i - 1];
          if (prev && prev.hour === cur.hour) {
            overlap.push({
              kind: "overlap",
              ids: [cur.id, prev.id],
              text: `${nameOf(cur.id)} and ${nameOf(prev.id)} are both at ${formatHour(
                cur.hour
              )} on ${dayLabel(d)}.`,
            });
          } else if (prev && !pairOk(prev.id, prev.hour, cur.id, cur.hour)) {
            dist.push({
              kind: "distance",
              ids: [cur.id, prev.id],
              text: `${nameOf(prev.id)} to ${nameOf(
                cur.id
              )} is too far for the time between them on ${dayLabel(d)}.`,
            });
          }
          if (!openAt(cur.id, d, cur.hour)) {
            closed.push({
              kind: "closed",
              ids: [cur.id],
              text: `${nameOf(cur.id)} is closed at ${formatHour(
                cur.hour
              )} on ${dayLabel(d)}.`,
            });
          }
          const slotRain = rainAtHour(cur.hour, d);
          if (rainSensitive(cur.id) && slotRain >= RAIN_LIKELY) {
            rain.push({
              kind: "rain",
              ids: [cur.id],
              text: `${nameOf(cur.id)} is ${
                envOf(cur.id) || "not indoor"
              } at ${formatHour(cur.hour)} on ${dayLabel(d)} with ${slotRain}% rain.`,
            });
          }
        }
      }
      return [...overlap, ...closed, ...rain, ...dist];
    }

    function placeOk(id: string, day: number, hour: number, list: Slot[]) {
      const dayList = list.filter((w) => w.day === day);
      if (dayList.some((w) => w.hour === hour)) return false;
      if (rainSensitive(id) && rainAtHour(hour, day) >= RAIN_LIKELY) {
        return false;
      }
      if (!openAt(id, day, hour)) return false;
      const before = dayList
        .filter((w) => w.hour < hour)
        .sort((a, b) => b.hour - a.hour)[0];
      const after = dayList
        .filter((w) => w.hour > hour)
        .sort((a, b) => a.hour - b.hour)[0];
      if (before && !pairOk(before.id, before.hour, id, hour)) return false;
      if (after && !pairOk(id, hour, after.id, after.hour)) return false;
      return true;
    }

    function bestPlacement(
      id: string,
      from: { day: number; hour: number },
      list: Slot[]
    ): { day: number; hour: number } | null {
      let best: { day: number; hour: number } | null = null;
      let bestScore = Infinity;
      for (let d = 0; d < effectiveDays; d++) {
        for (const h of CANDIDATE_HOURS) {
          if (!placeOk(id, d, h, list)) continue;
          const score =
            (d === from.day ? 0 : 1000) +
            Math.abs(h - from.hour) * 10 +
            rainAtHour(h, d) / 10;
          if (score < bestScore) {
            bestScore = score;
            best = { day: d, hour: h };
          }
        }
      }
      return best;
    }

    function findReplacement(
      removedId: string,
      from: { day: number; hour: number },
      list: Slot[]
    ): { id: string; day: number; hour: number } | null {
      const removed = attractionById.get(removedId);
      const origin =
        removed && removed.latitude != null && removed.longitude != null
          ? { lat: Number(removed.latitude), lon: Number(removed.longitude) }
          : null;
      const inPlan = new Set(list.map((w) => w.id));
      const pool = attractions.filter(
        (a) => usable(a.id) && a.id !== removedId && !inPlan.has(a.id)
      );
      const FAR = 1e9;
      const dist = (a: AttractionRow) =>
        origin ? getDistanceKm(origin, a) ?? FAR : 0;
      // Indoor places first (they survive rain), then nearest
      const ranked = [...pool].sort((a, b) => {
        const ia = envOf(a.id) === "indoor" ? 0 : 1;
        const ib = envOf(b.id) === "indoor" ? 0 : 1;
        return ia - ib || dist(a) - dist(b);
      });
      for (const alt of ranked.slice(0, 200)) {
        const slot = bestPlacement(alt.id, from, list);
        if (slot) return { id: alt.id, ...slot };
      }
      return null;
    }

    // Phase A: fix everything that does not need permission
    const notes: FixNote[] = [];
    const blocked = new Set<string>();
    const moves: Record<string, number> = {};

    for (let guard = 0; guard < 200; guard++) {
      const issue = collectIssues(work).find((is) =>
        is.ids.some((id) => !blocked.has(id))
      );
      if (!issue) break;

      const open = issue.ids.filter((id) => !blocked.has(id));
      const targetId = open.find((id) => !isUserPick(id)) ?? open[0];
      const cur = work.find((w) => w.id === targetId);
      if (!cur) {
        blocked.add(targetId);
        continue;
      }
      const rest = work.filter((w) => w.id !== targetId);
      const why = WHY[issue.kind];

      // 1) Move it to a better time or day
      if ((moves[targetId] ?? 0) < 2) {
        const slot = bestPlacement(targetId, cur, rest);
        if (slot) {
          notes.push({
            tone: "ok",
            text: `Moved ${nameOf(targetId)} from ${dayLabel(cur.day)}, ${formatHour(
              cur.hour
            )} to ${dayLabel(slot.day)}, ${formatHour(slot.hour)} (${why}).`,
          });
          cur.day = slot.day;
          cur.hour = slot.hour;
          moves[targetId] = (moves[targetId] ?? 0) + 1;
          continue;
        }
      }

      // 2) The user's own pick: wait for permission
      if (isUserPick(targetId)) {
        blocked.add(targetId);
        continue;
      }

      // 3) AI-picked: swap for a better fit, or drop it
      const alt = findReplacement(targetId, cur, rest);
      work.splice(work.indexOf(cur), 1);
      if (alt) {
        work.push({ id: alt.id, day: alt.day, hour: alt.hour });
        addedAi.push(alt.id);
        notes.push({
          tone: "ok",
          text: `Swapped ${nameOf(targetId)} for ${nameOf(alt.id)} on ${dayLabel(
            alt.day
          )}, ${formatHour(alt.hour)} (${why}).`,
        });
      } else {
        notes.push({
          tone: "warn",
          text: `Removed ${nameOf(targetId)}: no workable slot was left (${why}).`,
        });
      }
    }

    // Phase B: what still needs swapping or removing is the user's own picks
    const sim = work.map((w) => ({ ...w }));
    const changes: FixChange[] = [];
    for (let guard = 0; guard < 40; guard++) {
      const issue = collectIssues(sim)[0];
      if (!issue) break;
      const targetId = issue.ids[0];
      const cur = sim.find((w) => w.id === targetId);
      if (!cur) break;
      const rest = sim.filter((w) => w.id !== targetId);
      const alt = findReplacement(targetId, cur, rest);
      sim.splice(sim.indexOf(cur), 1);
      if (alt) {
        sim.push({ id: alt.id, day: alt.day, hour: alt.hour });
        changes.push({
          id: targetId,
          withId: alt.id,
          day: alt.day,
          hour: alt.hour,
          mine: isUserPick(targetId),
          reason: issue.text,
        });
      } else {
        changes.push({
          id: targetId,
          mine: isUserPick(targetId),
          reason: issue.text,
        });
      }
    }

    // Commit phase A
    const sorted = [...work].sort((a, b) => a.day - b.day || a.hour - b.hour);
    const nextIds = sorted.map((w) => w.id);
    const nextHours: Record<string, number> = {};
    const nextDays: Record<string, number> = {};
    sorted.forEach((w) => {
      nextHours[w.id] = w.hour;
      nextDays[w.id] = w.day;
    });

    if (notes.length > 0 || changes.length > 0) {
      setSelectedIds(nextIds);
      setStopHours(nextHours);
      setDayAssign(nextDays);
      setAiPickedIds([
        ...aiPickedIds.filter((id) => nextIds.includes(id)),
        ...addedAi.filter((id) => nextIds.includes(id)),
      ]);
    }

    const log: FixNote[] = [...notes];
    if (notes.length === 0 && changes.length === 0) {
      log.push({
        tone: "ok",
        text: "No problems found: no rainy outdoor or mixed stops, no overlapping times, no closed places, and no drives that are too long for the time between stops.",
      });
    } else if (changes.length > 0) {
      log.push({
        tone: "warn",
        text: `${changes.length} more fix${
          changes.length === 1 ? " needs" : "es need"
        } your OK because ${
          changes.length === 1
            ? "it removes or swaps a place"
            : "they remove or swap places"
        } in your itinerary. Review below.`,
      });
    } else {
      log.push({ tone: "ok", text: "All problems fixed." });
    }
    setFixLog(log);

    if (changes.length > 0) {
      setFixPending({
        sig: JSON.stringify([nextIds, nextHours, nextDays]),
        changes,
      });
    } else {
      setFixPending(null);
    }
    setFixConfirmStep(0);
  }

  function applyFixProposal() {
    if (!fixPending) return;
    const sigNow = JSON.stringify([selectedIds, stopHours, dayAssign]);
    if (sigNow !== fixPending.sig) {
      setFixPending(null);
      setFixConfirmStep(0);
      setFixLog([
        {
          tone: "warn",
          text: "Your plan changed after the check, so these changes were cancelled. Run Fix Plan again.",
        },
      ]);
      return;
    }

    const removeSet = new Set(fixPending.changes.map((c) => c.id));
    const adds = fixPending.changes.filter((c) => c.withId);
    const nextIds = [
      ...selectedIds.filter((id) => !removeSet.has(id)),
      ...adds.map((c) => c.withId as string),
    ];
    const nextHours = { ...stopHours };
    const nextDays = { ...dayAssign };
    for (const c of fixPending.changes) {
      delete nextHours[c.id];
      delete nextDays[c.id];
      if (c.withId) {
        nextHours[c.withId] = c.hour as number;
        nextDays[c.withId] = c.day as number;
      }
    }

    setSelectedIds(nextIds);
    setStopHours(nextHours);
    setDayAssign(nextDays);
    setAiPickedIds((prev) => [
      ...prev.filter((id) => !removeSet.has(id)),
      ...adds.map((c) => c.withId as string),
    ]);
    setFixLog(
      fixPending.changes.map((c) => ({
        tone: "ok" as const,
        text: c.withId
          ? `Swapped ${attractionById.get(c.id)?.name ?? c.id} for ${
              attractionById.get(c.withId)?.name ?? c.withId
            } on Day ${(c.day as number) + 1}, ${formatHour(c.hour as number)}.`
          : `Removed ${attractionById.get(c.id)?.name ?? c.id}.`,
      }))
    );
    setFixPending(null);
    setFixConfirmStep(0);
    notify("Plan fixed.", "success");
  }

  function cancelFixProposal() {
    setFixPending(null);
    setFixConfirmStep(0);
    setFixLog((prev) => [
      ...prev,
      { tone: "info", text: "Okay, your places were left as they are." },
    ]);
  }

  async function handleCheckPlan() {
    const slots = previewDays.flatMap((day, d) =>
      day.stops.map((s) => ({ id: s.attractionId, day: d, hour: s.hour }))
    );
    if (slots.length === 0) {
      setFixLog([
        {
          tone: "info",
          text: "There are no stops to check yet. Build or pick some places first.",
        },
      ]);
      return;
    }

    setFixLog([
      {
        tone: "info",
        text: "Checking rain, times, travel, opening hours and your build preferences…",
      },
    ]);

    // Make sure opening hours are loaded for every stop in the plan
    let hoursMap: Record<string, DbRow[]> = { ...hoursByPlace };
    const missing = Array.from(new Set(slots.map((s) => s.id))).filter(
      (id) => !(id in hoursMap)
    );
    if (supabase && missing.length > 0) {
      const { data, error } = await supabase
        .from("attraction_operating_hours")
        .select("*")
        .in("attraction_id", missing);
      if (!error && Array.isArray(data)) {
        const fresh: Record<string, DbRow[]> = {};
        for (const id of missing) fresh[id] = [];
        for (const r of data as DbRow[]) {
          const id = String(r.attraction_id);
          if (!fresh[id]) fresh[id] = [];
          fresh[id].push(r);
        }
        hoursMap = { ...hoursMap, ...fresh };
        setHoursByPlace(hoursMap);
      }
    }

    const nameOf = (id: string) => attractionById.get(id)?.name ?? id;
    const envOf = (id: string) =>
      (attractionById.get(id)?.environment || "").toLowerCase();
    const dayLabel = (d: number) => `Day ${d + 1}`;
    const who = (id: string) => (aiPickedIds.includes(id) ? "AI pick" : "your pick");

    function openAt(id: string, day: number, hour: number): boolean {
      const rows = hoursMap[id];
      if (!rows || rows.length === 0) return true;
      const iso = addDaysIso(startDate, day);
      if (!isValidIsoDate(iso)) return true;
      const dow = new Date(`${iso}T00:00:00`).getDay();
      const todays = buildHoursLines(rows).filter((l) => l.days.includes(dow));
      if (todays.length === 0) return true;
      const m = hour * 60;
      return todays.some(
        (l) =>
          !l.closed &&
          l.openMin !== null &&
          l.closeMin !== null &&
          (l.closeMin > l.openMin
            ? m >= l.openMin && m < l.closeMin
            : m >= l.openMin || m < l.closeMin)
      );
    }

    function travelKm(aId: string, bId: string): number | null {
      const a = attractionById.get(aId);
      const b = attractionById.get(bId);
      if (!a || !b || a.latitude == null || a.longitude == null) return null;
      return getDistanceKm(
        { lat: Number(a.latitude), lon: Number(a.longitude) },
        b
      );
    }

    const found: FixNote[] = [];
    let scheduleIssues = 0;
    const flag = (tone: "warn" | "info", text: string, schedule = false) => {
      found.push({ tone, text });
      if (schedule) scheduleIssues++;
    };

    // Schedule problems (same rules Fix Plan uses, but nothing is changed)
    const perDayCount: number[] = [];
    for (let d = 0; d < effectiveDays; d++) {
      const dayList = slots
        .filter((w) => w.day === d)
        .sort((a, b) => a.hour - b.hour);
      perDayCount.push(dayList.length);

      if (dayList.length === 0) {
        flag("info", `${dayLabel(d)} has no stops.`);
        continue;
      }

      const dayRain = liveWeather[d]?.rainChance ?? 0;
      if (dayRain >= RAIN_LIKELY && dayList.every((w) => envOf(w.id) !== "indoor")) {
        flag(
          "info",
          `${dayLabel(d)} has ${dayRain}% rain but no indoor stop to fall back on.`
        );
      }

      dayList.forEach((cur, i) => {
        const prev = dayList[i - 1];

        if (prev && prev.hour === cur.hour) {
          flag(
            "warn",
            `${nameOf(cur.id)} (${who(cur.id)}) and ${nameOf(prev.id)} (${who(
              prev.id
            )}) are both at ${formatHour(cur.hour)} on ${dayLabel(d)}.`,
            true
          );
        } else if (prev) {
          const km = travelKm(prev.id, cur.id);
          if (km !== null) {
            const need = Math.round(km * TRAVEL_MIN_PER_KM + VISIT_MIN);
            const have = (cur.hour - prev.hour) * 60;
            if (need > have) {
              flag(
                "warn",
                `${nameOf(prev.id)} to ${nameOf(cur.id)} on ${dayLabel(d)} is about ${km.toFixed(
                  1
                )} km. That needs roughly ${need} min (visit + travel) but only ${have} min is left between them.`,
                true
              );
            }
          }
        }

        if (!openAt(cur.id, d, cur.hour)) {
          flag(
            "warn",
            `${nameOf(cur.id)} (${who(cur.id)}) is closed at ${formatHour(
              cur.hour
            )} on ${dayLabel(d)}.`,
            true
          );
        }

        const slotRain = rainAtHour(cur.hour, d);
        const env = envOf(cur.id);
        if (env !== "indoor" && slotRain >= RAIN_LIKELY) {
          flag(
            "warn",
            `${nameOf(cur.id)} (${who(cur.id)}) is ${
              env || "not indoor"
            } at ${formatHour(cur.hour)} on ${dayLabel(d)} with ${slotRain}% rain.`,
            true
          );
        }

        // AI preference: AI picks should use dry slots for outdoor places
        if (
          aiPickedIds.includes(cur.id) &&
          env === "indoor" &&
          slotRain < RAIN_LIKELY
        ) {
          flag(
            "info",
            `${nameOf(cur.id)} (AI pick) is indoor at ${formatHour(
              cur.hour
            )} on ${dayLabel(d)} while rain is only ${slotRain}%. A dry slot like this suits an outdoor or mixed place better.`
          );
        }
      });
    }

    if (perDayCount.length > 1) {
      const most = Math.max(...perDayCount);
      const least = Math.min(...perDayCount);
      if (most - least >= 3) {
        flag(
          "info",
          `Stops are uneven across days (from ${least} to ${most} per day).`
        );
      }
    }

    // Preferences: how the plan was built vs what is in it now
    const inPlan = new Set(slots.map((s) => s.id));
    const modeLabel =
      planMode === "saved"
        ? "Use saved attractions"
        : planMode === "ai"
        ? "Generate with AI"
        : planMode === "mix"
        ? "Saved + AI"
        : "no build mode picked";

    for (const id of inPlan) {
      if (placeStatus[id] === "blacklist") {
        flag("warn", `${nameOf(id)} is on your blacklist but is still in the plan.`);
      } else if (placeStatus[id] === "visited") {
        flag("info", `${nameOf(id)} is marked Visited but is still in the plan.`);
      }
    }

    if (planMode === "saved") {
      for (const id of inPlan) {
        if (!savedPlaceIds.includes(id)) {
          flag(
            "warn",
            `${nameOf(id)} is not one of your saved places, but you chose "Use saved attractions".`
          );
        }
      }
      const left = savedPlaceIds.filter(
        (id) =>
          attractionById.has(id) && placeStatus[id] !== "blacklist" && !inPlan.has(id)
      );
      if (left.length > 0) {
        flag(
          "info",
          `${left.length} saved place${
            left.length === 1 ? "" : "s"
          } did not fit in the plan: ${left
            .slice(0, 5)
            .map(nameOf)
            .join(", ")}${left.length > 5 ? "…" : ""}.`
        );
      }
    } else if (planMode === "mix") {
      const kept = mixKeepIds.filter(
        (id) => attractionById.has(id) && placeStatus[id] !== "blacklist"
      );
      if (kept.length === 0) {
        flag(
          "info",
          "You did not pick any saved places to keep, so this plan is effectively all AI."
        );
      }
      const lost = kept.filter((id) => !inPlan.has(id));
      if (lost.length > 0) {
        flag(
          "warn",
          `You chose to keep ${lost.map(nameOf).join(", ")}, but ${
            lost.length === 1 ? "it is" : "they are"
          } no longer in the plan.`
        );
      }
    } else if (planMode === "ai") {
      const savedInPlan = slots.filter((s) => savedPlaceIds.includes(s.id)).length;
      if (savedInPlan === 0 && savedPlaceIds.length > 0) {
        flag(
          "info",
          "None of your saved places are in this AI plan. Use Saved + AI if you want to keep some."
        );
      }
    }

    const warnCount = found.filter((n) => n.tone === "warn").length;
    const log: FixNote[] = [
      {
        tone: warnCount > 0 ? "warn" : "ok",
        text:
          warnCount > 0
            ? `Plan check (${modeLabel}): ${warnCount} problem${
                warnCount === 1 ? "" : "s"
              } found. Nothing was changed.`
            : `Plan check (${modeLabel}): no problems found. Nothing was changed.`,
      },
      ...found,
    ];
    if (scheduleIssues > 0) {
      log.push({
        tone: "info",
        text: "Tap Fix Plan if you want the schedule problems repaired.",
      });
    }
    setFixLog(log);
  }

    function renderAssistant() {
    const quickAsk: { id: string; label: string }[] = [
      { id: "dry", label: "Which day is driest?" },
      { id: "time", label: "Best time for outdoor stops?" },
      { id: "umbrella", label: "Do I need an umbrella?" },
      { id: "risk", label: "Which stops are at risk?" },
      { id: "stay", label: "Where should I stay?" },
    ];

    function answer(id: string): string {
      if (liveWeather.length === 0) {
        return "I don't have a forecast yet. Try again in a moment.";
      }
      if (id === "dry") {
        let best = 0;
        liveWeather.forEach((w, i) => {
          if (w.rainChance < liveWeather[best].rainChance) best = i;
        });
        const w = liveWeather[best];
        if (liveWeather.every((x) => x.rainChance === w.rainChance)) {
          return `Every day sits at about ${w.rainChance}% rain.`;
        }
        return `Day ${best + 1} (${w.date}) is driest at ${w.rainChance}% rain.`;
      }
      if (id === "time") {
        let best = { d: 0, h: CANDIDATE_HOURS[0], r: 101 };
        for (let d = 0; d < liveWeather.length; d++) {
          for (const h of CANDIDATE_HOURS) {
            const r = rainAtHour(h, d);
            if (r < best.r) best = { d, h, r };
          }
        }
        return `${formatHour(best.h)} on Day ${best.d + 1} is your driest slot, about ${best.r}% rain.`;
      }
      if (id === "umbrella") {
        let wet = 0;
        liveWeather.forEach((w, i) => {
          if (w.rainChance > liveWeather[wet].rainChance) wet = i;
        });
        const w = liveWeather[wet];
        if (w.rainChance >= RAIN_LIKELY) {
          return `Yes, pack one. Day ${wet + 1} reaches ${w.rainChance}% rain.`;
        }
        if (w.rainChance >= 50) {
          return `Probably. Showers are possible, up to ${w.rainChance}% on Day ${wet + 1}.`;
        }
        return "Probably not. Rain stays under 50% all trip.";
      }

      if (id === "stay") {
        if (stayPick) {
          return `You picked ${accomName(stayPick)} (${accomTypeLabel(
            stayPick.accommodation_type
          ).toLowerCase()}).`;
        }
        const top = stayNear[0];
        if (!top) {
          return selectedStops.length === 0
            ? "Add some stops first, then I can find a place close to them."
            : "I couldn't find a place to stay near your stops.";
        }
        const wet = liveWeather.filter((w) => w.rainChance >= RAIN_LIKELY).length;
        return `${accomName(top.place)} is closest to your stops, about ${top.km.toFixed(1)} km from them on average.${
          wet > 0
            ? ` ${wet} day${wet === 1 ? " looks" : "s look"} rainy, so a short trip back to your room helps.`
            : ""
        } Pick it in the Plan tab.`;
      }

      if (selectedStops.length === 0) return "No stops in your plan yet.";
      const risky: string[] = [];
      previewDays.forEach((day, d) =>
        day.stops.forEach((s) => {
          const p = attractionById.get(s.attractionId);
          if (
            p &&
            (p.environment || "").toLowerCase() !== "indoor" &&
            rainAtHour(s.hour, d) >= RAIN_LIKELY
          ) {
            risky.push(`${p.name} (Day ${d + 1}, ${formatHour(s.hour)})`);
          }
        })
      );
      if (risky.length === 0) {
        return "None! No outdoor or mixed stop lands in heavy rain.";
      }
      return `${risky.length} at risk: ${risky.slice(0, 3).join("; ")}${
        risky.length > 3 ? "…" : ""
      }. Try Fix Plan.`;
    }

    const warnCount = fixLog.filter((n) => n.tone === "warn").length;
    let say = "Pick a check and I'll run it.";
    if (explainingPlan) say = "Checking the clouds…";
    else if (assistantSay) say = assistantSay;
    else if (fixPending)
      say = fixConfirmStep === 0 ? "Your call: keep or swap?" : "Sure about that?";
    else if (fixLog.length > 0)
      say = warnCount > 0 ? "Found something. Details below." : "All clear!";

    const run = (fn: () => void) => () => {
      setAssistantSay("");
      fn();
    };

    const header = (
      <div className="flex items-center justify-between">
        <span
          className={`font-extrabold text-slate-900 ${
            assistantFull ? "text-lg" : "text-sm"
          }`}
        >
          Weather Assistant
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAssistantFull((v) => !v)}
            aria-label={assistantFull ? "Exit full screen" : "Full screen"}
            title={assistantFull ? "Exit full screen" : "Full screen"}
            className="rounded-lg border border-slate-200 bg-slate-50 p-1 text-slate-600 hover:bg-slate-100"
          >
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {assistantFull ? (
                <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />
              ) : (
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              )}
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAssistant(false);
              setAssistantFull(false);
            }}
            aria-label="Close assistant"
            className="rounded-lg border border-slate-200 bg-slate-50 p-1 text-slate-600 hover:bg-slate-100"
          >
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>
    );

    const guide = (
      <AssistantGuide
        text={say}
        walking={explainingPlan}
        umbrella={explainingPlan}
        px={assistantFull ? 4 : 2}
      />
    );

    const actions = (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={run(handleExplainPlan)}
          disabled={explainingPlan}
          className="ct-btn rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
        >
          {explainingPlan ? "Explaining..." : "Explain Weather Plan"}
        </button>
        <button
          type="button"
          onClick={run(handleFixPlan)}
          className="ct-btn rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 font-semibold text-teal-900 hover:bg-teal-100"
        >
          Fix Plan
        </button>
        <button
          type="button"
          onClick={run(handleCheckPlan)}
          className="ct-btn rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 font-semibold text-sky-900 hover:bg-sky-100"
        >
          Check Plan
        </button>
      </div>
    );

    const chips = (
      <div>
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-500">
          Quick questions
        </p>
        <div className="flex flex-wrap gap-1.5">
          {quickAsk.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setAssistantSay(answer(q.id))}
              className="ct-btn rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700"
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>
    );

    const results = (
      <div
        className={`space-y-2 overflow-y-auto ${
          assistantFull ? "min-h-0 flex-1" : "max-h-40"
        }`}
      >
        {fixLog.length === 0 &&
          !aiExplanation &&
          !explainingPlan &&
          !fixPending && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-slate-500">
              Explain Weather Plan summarises your forecast. Fix Plan finds rainy
              outdoor stops, overlapping times and drives that are too long for the
              time between stops, then repairs them.
            </p>
          )}
        {explainingPlan && (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-slate-500">Thinking…</p>
        )}
        {aiExplanation && (
          <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 leading-relaxed text-sky-950">
            {aiExplanation}
          </p>
        )}
        {fixLog.map((n, i) => (
          <p
            key={i}
            className={`rounded-xl border px-3 py-2 leading-relaxed ${
              n.tone === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : n.tone === "warn"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            {n.text}
          </p>
        ))}

        {fixPending && (
          <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
            <p className="font-bold">
              {fixConfirmStep === 0 &&
                "These fixes would remove or swap places in your itinerary:"}
              {fixConfirmStep === 1 &&
                "Are you sure? Please double-check this list before going on."}
              {fixConfirmStep === 2 &&
                `Last check: ${fixPending.changes.length} place${
                  fixPending.changes.length === 1 ? "" : "s"
                } will be changed. Continue?`}
            </p>
            <ul className="space-y-1.5">
              {fixPending.changes.map((c) => (
                <li key={c.id} className="rounded-lg bg-white/70 px-2.5 py-1.5">
                  <span className="font-semibold">
                    {c.withId
                      ? `Swap ${attractionById.get(c.id)?.name ?? c.id} for ${
                          attractionById.get(c.withId)?.name ?? c.withId
                        }`
                      : `Remove ${attractionById.get(c.id)?.name ?? c.id}`}
                  </span>
                  {c.mine ? " (you picked this)" : ""}
                  <span className="block text-[11px] opacity-80">{c.reason}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              {fixConfirmStep === 0 && (
                <button
                  type="button"
                  onClick={() => setFixConfirmStep(1)}
                  className="ct-btn rounded-xl bg-red-700 px-3 py-2 font-semibold text-white hover:bg-red-800"
                >
                  Review & apply
                </button>
              )}
              {fixConfirmStep === 1 && (
                <button
                  type="button"
                  onClick={() => setFixConfirmStep(2)}
                  className="ct-btn rounded-xl bg-red-700 px-3 py-2 font-semibold text-white hover:bg-red-800"
                >
                  Yes, I&apos;m sure
                </button>
              )}
              {fixConfirmStep === 2 && (
                <button
                  type="button"
                  onClick={applyFixProposal}
                  className="ct-btn rounded-xl bg-red-700 px-3 py-2 font-semibold text-white hover:bg-red-800"
                >
                  Yes, change my places
                </button>
              )}
              <button
                type="button"
                onClick={cancelFixProposal}
                className="ct-btn rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 hover:bg-slate-100"
              >
                Keep my places
              </button>
            </div>
          </div>
        )}
      </div>
    );

    const nextPack = allPackingItems.find((i) => !packing.checked[i]);

    const sidebar = (
      <aside className="min-h-0 space-y-5 overflow-y-auto border-t pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em]">
            Today&apos;s Edition
          </p>
          <h3 className="mt-1 text-base font-extrabold">The Forecast</h3>
          <div className="mt-2" style={{ borderTop: "3px double var(--ink)" }} />
        </div>

        <div className="space-y-2">
          {liveWeather.slice(0, 7).map((w, i) => {
            const { weekday, dayNum } = formatShortDay(w.date);
            return (
              <div
                key={`${w.date}-${i}`}
                className="flex items-center gap-3 border bg-white/60 px-3 py-2"
              >
                <WeatherPixel rain={w.rainChance} />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold">
                    Day {i + 1} · {weekday} {dayNum}
                  </p>
                  <p className="truncate text-[11px] text-slate-600">
                    {w.condition} · {toUnit(w.minTemp, settings.tempUnit)}–{toUnit(w.maxTemp, settings.tempUnit)}°{settings.tempUnit}
                  </p>
                </div>
                <span
                  className="text-xs font-extrabold tabular-nums"
                  style={{
                    color: w.rainChance >= RAIN_LIKELY ? "var(--accent)" : "var(--ink)",
                  }}
                >
                  {w.rainChance}%
                </span>
              </div>
            );
          })}
          {liveWeather.length > 7 && (
            <p className="text-[11px] text-slate-500">
              +{liveWeather.length - 7} more days in your plan
            </p>
          )}
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Plan snapshot
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
            <div className="border bg-white/60 p-2">
              <dt className="text-slate-500">Comfort</dt>
              <dd className="text-sm font-extrabold">
                {selectedStops.length > 0 ? `${comfortScore}%` : "—"}
              </dd>
            </div>
            <div className="border bg-white/60 p-2">
              <dt className="text-slate-500">Stops</dt>
              <dd className="text-sm font-extrabold">{selectedStops.length}</dd>
            </div>
            <div className="border bg-white/60 p-2">
              <dt className="text-slate-500">Entrance fees</dt>
              <dd className="text-sm font-extrabold">{formattedBudget}</dd>
            </div>
            <div className="border bg-white/60 p-2">
              <dt className="text-slate-500">Last check</dt>
              <dd className="text-sm font-extrabold">
                {fixLog.length === 0
                  ? "Not run"
                  : warnCount > 0
                  ? "Needs a look"
                  : "All clear"}
              </dd>
            </div>
                        <div className="col-span-2 border bg-white/60 p-2">
              <dt className="text-slate-500">Stay</dt>
              <dd className="truncate text-sm font-extrabold">
                {stayPick ? accomName(stayPick) : "Not picked"}
              </dd>
            </div>
          </dl>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Packing
          </p>
          <p className="mt-1 text-xs font-semibold">
            {packedCount}/{allPackingItems.length} packed
          </p>
          {nextPack && (
            <p className="mt-0.5 text-[11px] text-slate-600">Next up: {nextPack}</p>
          )}
          <button
            type="button"
            onClick={() => setActiveTab("packing")}
            className="mt-2 text-[11px] font-semibold underline"
          >
            Open packing list →
          </button>
        </div>
      </aside>
    );

    return (
      <>
        <div
          data-open={showAssistant && assistantFull}
          onClick={() => setAssistantFull(false)}
          className="ct-fade fixed inset-0 z-[45] bg-slate-900/50 backdrop-blur-sm"
        />
        <div
          role="dialog"
          aria-label="Weather assistant"
          aria-hidden={!showAssistant}
          data-open={showAssistant}
          className={`ct-pop fixed z-50 flex origin-bottom-right flex-col rounded-2xl border border-white/60 bg-white/95 text-slate-800 shadow-2xl backdrop-blur-md ${
            assistantFull
              ? "inset-4 p-6 text-sm sm:inset-10"
              : "bottom-60 right-6 max-h-[calc(100vh-17rem)] w-80 max-w-[calc(100vw-3rem)] overflow-y-auto p-4 text-xs"
          }`}
        >
          {assistantFull ? (
            <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 gap-6 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
              <div className="flex min-h-0 flex-col gap-3">
                {header}
                {guide}
                {actions}
                {chips}
                {results}
              </div>
              {sidebar}
            </div>
          ) : (
            <div className="flex min-h-0 w-full flex-1 flex-col gap-3">
              {header}
              {guide}
              {actions}
              {chips}
              {results}
            </div>
          )}
        </div>
      </>
    );
  }

    function renderScoreTierBadge() {
    const hasStops = selectedStops.length > 0;

    const comfortTier = !hasStops
      ? { label: "No stops", cls: "bg-slate-100 text-slate-600 ring-slate-300" }
      : comfortScore >= 85
      ? { label: "Excellent", cls: "bg-emerald-100 text-emerald-800 ring-emerald-300" }
      : comfortScore >= 70
      ? { label: "Good", cls: "bg-sky-100 text-sky-800 ring-sky-300" }
      : comfortScore >= 50
      ? { label: "Fair", cls: "bg-amber-100 text-amber-900 ring-amber-300" }
      : { label: "Poor", cls: "bg-red-100 text-red-700 ring-red-300" };

    const feesTier = !hasStops
      ? { label: "No stops", cls: "bg-slate-100 text-slate-600 ring-slate-300" }
      : totalFeesMYR === 0
      ? { label: "Free", cls: "bg-emerald-100 text-emerald-800 ring-emerald-300" }
      : totalFeesMYR <= 30
      ? { label: "Budget", cls: "bg-sky-100 text-sky-800 ring-sky-300" }
      : totalFeesMYR <= 100
      ? { label: "Moderate", cls: "bg-amber-100 text-amber-900 ring-amber-300" }
      : { label: "Premium", cls: "bg-red-100 text-red-700 ring-red-300" };

    const envCount = { indoor: 0, mixed: 0, outdoor: 0 };
    for (const s of selectedStops) {
      const e = (s.place.environment || "").toLowerCase();
      if (e === "outdoor") envCount.outdoor++;
      else if (e === "mixed") envCount.mixed++;
      else envCount.indoor++;
    }
    const freeStops = selectedStops.filter(
      (s) => !(Number(s.place.entrance_fee) > 0)
    ).length;
    const forecastDays = liveWeather.filter((w) => !w.noForecast);
    const avgRain = forecastDays.length
      ? Math.round(
          forecastDays.reduce((sum, w) => sum + w.rainChance, 0) / forecastDays.length
        )
      : 0;

    return (
      <span className="group relative ml-auto mr-3 flex cursor-help items-center gap-1.5">
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${comfortTier.cls}`}
        >
          Comfort: {comfortTier.label}
          {hasStops ? ` (${comfortScore}%)` : ""}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${feesTier.cls}`}
        >
          Fees: {feesTier.label}
          {hasStops ? ` (${formattedBudget})` : ""}
        </span>

        <span className="pointer-events-none absolute right-0 top-full z-30 mt-2 hidden w-80 max-w-[85vw] space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-left text-[11px] font-normal leading-relaxed text-slate-700 shadow-xl group-hover:block">
          <span className="block font-bold text-slate-900">
            Comfort score: {hasStops ? `${comfortScore}%` : "—"}
          </span>
          <span className="block">
            Each stop gets a score from the forecast rain chance at its hour, then
            all stops are averaged.
          </span>
          <span className="block">
            • Outdoor: 100 − rain %, minimum 15
            <br />• Mixed: 95 − (rain % × 0.4), minimum 45
            <br />• Indoor: fixed 92
          </span>
          <span className="block">
            Rain is the forecast chance for the exact hour of each stop (hourly
            data from Open-Meteo). Days with no forecast yet are left out. The
            highest rain chance per day averages {avgRain}% across{" "}
            {forecastDays.length} forecast day
            {forecastDays.length === 1 ? "" : "s"}. Your stops: {envCount.outdoor}{" "}
            outdoor, {envCount.mixed} mixed, {envCount.indoor} indoor.
          </span>
          <span className="block">
            Tiers: Excellent 85%+, Good 70–84%, Fair 50–69%, Poor under 50%.
          </span>

          <span className="mt-1 block border-t border-slate-200 pt-2 font-bold text-slate-900">
            Fees: {hasStops ? formattedBudget : "—"}
          </span>
          <span className="block">
            The total of each selected stop&apos;s entrance fee (RM, per person).{" "}
            {freeStops} of {selectedStops.length} stop
            {selectedStops.length === 1 ? " is" : "s are"} free. It does not
            include food, transport or the typical-spending ranges. USD uses a
            fixed rate of {USD_RATE} per RM.
          </span>
          <span className="block">
            Tiers: Free RM 0, Budget up to RM 30, Moderate up to RM 100, Premium
            above RM 100.
          </span>
        </span>
      </span>
    );
  }

    function renderStayBox() {
    const types = Array.from(
      new Set(
        accommodations
          .map((a) => (a.accommodation_type ?? "").trim())
          .filter(Boolean)
      )
    ).sort();
    const q = stayQuery.trim().toLowerCase();
    const FAR = 1e9;
    const hasName = (a: AccommodationRow) => (a.name ?? "").trim().length > 0;

    const matches = showStayList
      ? accommodations
          .filter((a) => {
            if (stayType !== "all" && (a.accommodation_type ?? "").trim() !== stayType)
              return false;
            if (!q) return true;
            return [a.name, a.accommodation_type, a.district, a.address]
              .filter(Boolean)
              .join(" ")
              .toLowerCase()
              .includes(q);
          })
          .sort((a, b) => {
            const named = Number(!hasName(a)) - Number(!hasName(b));
            if (named !== 0) return named;
            if (userCoords) {
              return (
                (getDistanceKm(userCoords, a) ?? FAR) -
                (getDistanceKm(userCoords, b) ?? FAR)
              );
            }
            return accomName(a).localeCompare(accomName(b));
          })
      : [];
    const shown = matches.slice(0, 30);

    const chip = (on: boolean) =>
      `ct-btn rounded-full border px-3 py-1 text-[11px] font-semibold ${
        on
          ? "border-slate-900 bg-slate-900 text-white"
          : "border-slate-300 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
      }`;

    const row = (a: AccommodationRow, extra?: string) => {
      const picked = stayId === a.id;
      return (
        <li
          key={a.id}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2"
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">{accomName(a)}</p>
            <p className="truncate text-[11px] text-slate-500">
              {accomTypeLabel(a.accommodation_type)}
              {a.district ? ` · ${a.district}` : ""}
              {extra ? ` · ${extra}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStayId(picked ? null : a.id)}
            aria-pressed={picked}
            className={`shrink-0 ${chip(picked)}`}
          >
            {picked ? "Picked ✓" : "Pick"}
          </button>
        </li>
      );
    };

    return (
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-4">
        <div>
          <p className="text-xs font-bold text-slate-800">Where you&apos;ll stay</p>
          <p className="text-[11px] text-slate-500">
            Optional. Saved with your itinerary. It doesn&apos;t change the fees.
          </p>
        </div>

        {stayPick && (
          <div className="rounded-2xl border border-sky-600 bg-sky-50 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">
                  {accomName(stayPick)}
                </p>
                <p className="text-[11px] text-slate-600">
                  {accomTypeLabel(stayPick.accommodation_type)}
                  {stayPick.district ? ` · ${stayPick.district}` : ""}
                  {stayPick.state ? `, ${stayPick.state}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStayId(null)}
                className="text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
              >
                Remove
              </button>
            </div>
            {stayPick.address && (
              <p className="mt-1.5 text-[11px] text-slate-700">{stayPick.address}</p>
            )}
            {(trimTime(stayPick.check_in_time) || trimTime(stayPick.check_out_time)) && (
              <p className="mt-0.5 text-[11px] text-slate-500">
                Check-in {trimTime(stayPick.check_in_time) || "—"} · Check-out{" "}
                {trimTime(stayPick.check_out_time) || "—"}
              </p>
            )}
          </div>
        )}

        {stayNear.length > 0 ? (
          <div>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-500">
              Closest to your stops
            </p>
            <ul className="space-y-1.5">
              {stayNear.map((n) =>
                row(n.place, `avg ${n.km.toFixed(1)} km from your stops`)
              )}
            </ul>
          </div>
        ) : selectedStops.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            Pick some stops and I&apos;ll suggest places to stay close to them.
          </p>
        ) : null}

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowStayList((v) => !v)}
            aria-expanded={showStayList}
            className="text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
          >
            {showStayList
              ? "Hide list"
              : `Browse all ${accommodations.length} places to stay`}
          </button>

          {loadingStay && (
            <p className="text-[11px] text-slate-500">Loading places to stay...</p>
          )}
          {!loadingStay && accommodations.length === 0 && (
            <p className="text-[11px] text-slate-500">
              No places to stay were loaded. If that&apos;s unexpected, check that
              the accommodations table allows public reads.
            </p>
          )}

          {showStayList && accommodations.length > 0 && (
            <div className="space-y-2">
              <input
                type="text"
                value={stayQuery}
                onChange={(e) => setStayQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                placeholder="Search by name, area or type..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setStayType("all")}
                  className={chip(stayType === "all")}
                >
                  All
                </button>
                {types.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setStayType(t)}
                    className={chip(stayType === t)}
                  >
                    {accomTypeLabel(t)}
                  </button>
                ))}
              </div>
              {matches.length === 0 ? (
                <p className="text-[11px] text-slate-500">No places match.</p>
              ) : (
                <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {shown.map((a) => {
                    const km = userCoords ? getDistanceKm(userCoords, a) : null;
                    return row(
                      a,
                      km !== null
                        ? `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`
                        : undefined
                    );
                  })}
                </ul>
              )}
              {matches.length > 30 && (
                <p className="text-[11px] text-slate-500">
                  Showing 30 of {matches.length}. Narrow the search to see more.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  function renderPlanTab() {
    const planModes: { id: PlanMode; title: string; desc: string }[] = [
      {
        id: "saved",
        title: "Use saved attractions",
        desc: `Build your itinerary from your ${savedPlaceIds.length} saved place${
          savedPlaceIds.length === 1 ? "" : "s"
        }.`,
      },
      {
        id: "ai",
        title: "Generate with AI",
        desc: "Let AI suggest places for every day based on the forecast.",
      },
      {
        id: "mix",
        title: "Saved + AI",
        desc: "Keep some saved places and let AI fill the remaining slots.",
      },
    ];

    const mixCandidates = savedPlaceIds
      .map((id) => attractionById.get(id))
      .filter((p): p is AttractionRow => Boolean(p))
      .filter((p) => placeStatus[p.id] !== "blacklist");

    function handlePickPlanMode(mode: PlanMode) {
      setPlanMode(mode);
      setShowTripTools(true);
      handleBuildItinerary(mode);
    }

    function toggleMixKeep(id: string) {
      const next = mixKeepIds.includes(id)
        ? mixKeepIds.filter((x) => x !== id)
        : [...mixKeepIds, id];
      setMixKeepIds(next);
      handleBuildItinerary("mix", next);
    }

    return (
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Trip Calendar & Day Range
            </h2>
            <p className="text-xs text-slate-500">
              Pick departure date and return date—or click/drag across calendar
              days below, or type any number of days.
            </p>
          </div>
          <span className="rounded-full bg-sky-50 px-3.5 py-1 text-xs font-bold text-sky-900 ring-1 ring-sky-200">
            {startDate} → {endDate} • {effectiveDays}{" "}
            {effectiveDays === 1 ? "Day" : "Days"}
          </span>
        </div>

                {/* How it works tips */}
        <details
          open
          className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4 text-xs text-slate-700"
        >
          <summary className="cursor-pointer text-xs font-bold text-slate-800">
            How to use Plan
          </summary>
          <ol className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <li className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                1
              </span>
              <p className="font-bold text-slate-900">Set dates & build</p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                Pick your departure and return dates, then choose how to build:
                saved places, AI, or both. The planner spreads stops across your
                days and puts indoor stops in rainy hours. Optionally pick where
                you&apos;ll stay.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("saved")}
                className="mt-1.5 text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
              >
                Open Saved →
              </button>
            </li>
            <li className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                2
              </span>
              <p className="font-bold text-slate-900">Review & fine-tune</p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                Open &quot;Trip Days, Forecast &amp; Itinerary&quot; to see each
                day. Change a stop&apos;s time with its dropdown, and read the
                rain and opening-hours notes. Tap the assistant button at the
                bottom right to run Check Plan or Fix Plan.
              </p>
            </li>
            <li className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                3
              </span>
              <p className="font-bold text-slate-900">Save your itinerary</p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                Tap &quot;Save Itinerary&quot; inside that section. Your trip
                then appears under Saved Itineraries in the Saved tab, and gets
                its own packing list in the Packing tab. Use &quot;Clear
                planner&quot; to start over. Saved places are kept.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("packing")}
                className="mt-1.5 text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
              >
                Open Packing →
              </button>
            </li>
          </ol>
        </details>

        <form
          onSubmit={handleSaveItinerary}
          className="grid grid-cols-1 gap-4 sm:grid-cols-4"
        >
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Trip Title
            </label>
            <input
              type="text"
              value={tripTitle}
              onChange={(e) => setTripTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm transition hover:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Departure Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm transition hover:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Return Date (End Date)
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => handleEndDateInputChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm transition hover:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {dateError && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 sm:col-span-4">
              {dateError}
            </div>
          )}

          {/* Three plan-mode boxes */}
          <div className="space-y-3 sm:col-span-4">
            <p className="text-xs font-bold text-slate-800">
              How do you want to build your itinerary?
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {planModes.map((m) => {
                const on = planMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handlePickPlanMode(m.id)}
                    aria-pressed={on}
                    className={`ct-btn rounded-2xl border p-4 text-left transition ${
                      on
                        ? "border-sky-600 bg-sky-50 ring-2 ring-sky-300"
                        : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/50"
                    }`}
                  >
                    <span className="block text-sm font-bold text-slate-900">
                      {m.title}
                    </span>
                    <span className="mt-1 block text-[11px] leading-snug text-slate-500">
                      {m.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClearPlanner}
                disabled={selectedIds.length === 0 && !planMode}
                className="ct-btn rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Clear planner
              </button>
            </div>

            {planMode === "mix" && (
              <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800">
                    Pick the saved places to keep ({mixKeepIds.length} selected)
                  </p>
                  {mixKeepIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMixKeepIds([]);
                        handleBuildItinerary("mix", []);
                      }}
                      className="text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {mixCandidates.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No saved places yet. Bookmark places in Home first, or choose
                    “Generate with AI”.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {mixCandidates.map((p) => {
                      const on = mixKeepIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleMixKeep(p.id)}
                          aria-pressed={on}
                          className={`ct-btn rounded-full border px-3 py-1 text-[11px] font-semibold ${
                            on
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                          }`}
                        >
                          {on ? "✓ " : ""}
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {renderStayBox()}
          {/* Collapse toggle */}
          <button
            type="button"
            onClick={() => setShowTripTools((v) => !v)}
            aria-expanded={showTripTools}
            className="ct-btn flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left sm:col-span-4"
          >
            <span className="text-xs font-bold text-slate-800">
              Trip Days, Forecast & Itinerary
              <span className="ml-2 font-medium text-slate-500">
                {effectiveDays} {effectiveDays === 1 ? "day" : "days"} •{" "}
                {selectedStops.length} stops
              </span>
            </span>
            {renderScoreTierBadge()}
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={`text-slate-600 transition-transform ${
                showTripTools ? "rotate-180" : ""
              }`}
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {/* Collapsible container: drag section → day cards */}
          <div
            className="ct-collapse sm:col-span-4 [--ct-gap:1rem]"
            data-open={showTripTools}
            aria-hidden={!showTripTools}
          >
            <div className="ct-collapse-inner space-y-4">
              <div
                onMouseLeave={() => setIsDraggingDays(false)}
                className="select-none space-y-2 rounded-2xl border border-sky-100 bg-gradient-to-r from-sky-50/70 to-teal-50/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-slate-800">
                    Drag or click days, or type the number of days:
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                    Days
                    <input
                      key={tripDays}
                      type="number"
                      min={1}
                      defaultValue={tripDays}
                      onBlur={(e) => {
                        const n = Math.floor(Number(e.target.value));
                        if (Number.isFinite(n) && n >= 1) setTripDays(n);
                        else e.target.value = String(tripDays);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </label>
                  <span className="text-[11px] font-medium text-slate-500">
                    Selected: <strong>{startDate}</strong> (Day 1) to{" "}
                    <strong>{endDate}</strong> (Day {effectiveDays})
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
                  {Array.from(
                    { length: Math.min(31, effectiveDays) },
                    (_, idx) => {
                      const dayNumber = idx + 1;
                      const iso = addDaysIso(startDate, idx);
                      const { weekday, dayNum } = formatShortDay(iso);
                      const inRange = dayNumber <= effectiveDays;
                      const isEdge = dayNumber === 1 || dayNumber === effectiveDays;

                      return (
                        <button
                          key={dayNumber}
                          type="button"
                          onMouseDown={() => {
                            setIsDraggingDays(true);
                            setTripDays(dayNumber);
                          }}
                          onMouseEnter={() => {
                            if (isDraggingDays) setTripDays(dayNumber);
                          }}
                          onClick={() => setTripDays(dayNumber)}
                          className={`ct-btn flex flex-col items-center rounded-xl border px-2 py-2.5 text-center ${
                            inRange
                              ? isEdge
                                ? "border-sky-600 bg-sky-600 text-white shadow-2xs"
                                : "border-sky-300 bg-sky-100/90 text-sky-950"
                              : "border-slate-200 bg-white text-slate-500 hover:border-sky-300 hover:bg-sky-50"
                          }`}
                        >
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              inRange && isEdge
                                ? "text-sky-100"
                                : inRange
                                ? "text-sky-700"
                                : "text-slate-400"
                            }`}
                          >
                            Day {dayNumber} • {weekday}
                          </span>
                          <span className="mt-0.5 text-xs font-extrabold">{dayNum}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={savingTrip || Boolean(dateError)}
                  className="ct-btn rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:from-sky-700 hover:to-teal-700 disabled:opacity-50"
                >
                  {savingTrip ? "Saving..." : "Save Itinerary"}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Comfort Score:{" "}
                    <strong className="text-slate-900">{comfortScore}%</strong>
                  </span>
                  <span>
                    Selected Stops:{" "}
                    <strong className="text-slate-900">{selectedStops.length}</strong>
                  </span>
                  <span>
                    Est. Entrance Fees:{" "}
                    <strong className="text-slate-900">{formattedBudget}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrency(currency === "MYR" ? "USD" : "MYR")}
                    className="ct-btn rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Switch {currency === "MYR" ? "USD" : "MYR"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {previewDays.map((day, idx) => {
                  const rainPct = day.weather?.rainChance ?? 0;
                  return (
                    <div
                      key={idx}
                      className="ct-lift flex flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-4 text-xs"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            Day {idx + 1} • {day.weather?.date}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              rainPct >= 70
                                ? "bg-amber-100 text-amber-900"
                                : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            Rain {rainPct}%
                          </span>
                        </div>

                        <div className="mt-1.5 rounded-xl border border-slate-200/80 bg-white p-2.5 text-[11px] text-slate-600">
                          <div className="font-semibold text-slate-800">
                            {day.weather?.condition || "Forecast"} • Temp{" "}
                            {toUnit(day.weather?.minTemp ?? 24, settings.tempUnit)}–{toUnit(day.weather?.maxTemp ?? 32, settings.tempUnit)}°{settings.tempUnit}
                          </div>
                          <p className="mt-1 text-slate-500">
                            {day.weather?.summary || rainAdvice(rainPct)}
                          </p>
                        </div>

                        <ul className="mt-3 max-h-[26rem] space-y-2 overflow-y-auto pr-1">
                          {day.stops.length === 0 ? (
                            <li>
                              <button
                                type="button"
                                onClick={() => setActiveTab("attractions")}
                                className="ct-btn w-full rounded-xl border border-dashed border-sky-300 bg-white px-3 py-2 text-left font-medium text-sky-700 hover:bg-sky-50"
                              >
                                + Pick places in Attractions
                              </button>
                            </li>
                          ) : (
                            day.stops.map((st, sIdx) => {
                              const place = attractionById.get(st.attractionId);
                              const slotRain = rainAtHour(st.hour, idx);

                              return (
                                <li
                                  key={`${st.attractionId}-${sIdx}`}
                                  className="rounded-xl border border-slate-200/80 bg-white p-2.5 text-slate-700 transition hover:border-sky-300 hover:bg-sky-50/40"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="truncate font-bold text-slate-900">
                                        {place?.name ?? st.attractionId}
                                      </p>
                                      <p className="mt-0.5 text-[11px] text-slate-500">
                                        <span className="capitalize">
                                          {place?.environment || "mixed"}
                                        </span>{" "}
                                        • Est. slot rain: <strong>{slotRain}%</strong>
                                      </p>
                                    </div>
                                    <select
                                      aria-label={`Time for ${place?.name ?? st.attractionId}`}
                                      value={st.hour}
                                      onChange={(e) =>
                                        updateStopHour(st.attractionId, Number(e.target.value))
                                      }
                                      className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800 transition hover:border-sky-300"
                                    >
                                      {CANDIDATE_HOURS.map((h) => (
                                        <option key={h} value={h}>
                                          {formatHour(h)}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                                                    {renderSlotNotes(place, st.hour, idx, day.weather?.date)}
                                </li>
                              );
                            })
                          )}
                        </ul>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </form>
      </section>
    );
  }

    function renderAttractionsTab() {
    const rainNow = liveWeather[0]?.rainChance;
    const activeFilterCount = [
      envFilter !== "all",
      priceFilter !== "all",
      categoryFilter !== "all",
    ].filter(Boolean).length;

    const chip = (on: boolean) =>
      `ct-btn rounded-full border px-3 py-1 text-[11px] font-semibold capitalize ${
        on
          ? "border-slate-900 bg-slate-900 text-white"
          : "border-slate-300 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
      }`;

    function resetFilters() {
      setEnvFilter("all");
      setPriceFilter("all");
      setCategoryFilter("all");
      setSearchQuery("");
    }

    return (
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {/* Sticky controls: search, filter, welcome, sync */}
          <div className="sticky top-14 z-[9] -mx-6 -mt-6 space-y-4 rounded-t-2xl border-b border-slate-200 bg-white/95 px-6 pb-4 pt-6 shadow-sm backdrop-blur-md">
          {/* Search + filter */}
          <div className="flex items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 transition hover:border-sky-300 focus-within:ring-2 focus-within:ring-sky-500">
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="shrink-0 text-slate-500"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search places in Johor..."
                className="w-full min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              aria-label="Filter places"
              className={`ct-btn flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold ${
                showFilters || activeFilterCount > 0
                  ? "border-sky-500 bg-sky-50 text-sky-800"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              Filter
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          <div
            className="ct-collapse [--ct-gap:1rem]"
            data-open={showFilters}
            aria-hidden={!showFilters}
          >
            <div className="ct-collapse-inner">
            <div className="max-h-[40vh] space-y-3 overflow-y-auto rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Type
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(["all", "indoor", "outdoor", "mixed"] as const).map((env) => (
                    <button
                      key={env}
                      type="button"
                      onClick={() => setEnvFilter(env)}
                      className={chip(envFilter === env)}
                    >
                      {env}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Price
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["all", "All"],
                      ["free", "Free"],
                      ["under20", "Under RM 20"],
                      ["20plus", "RM 20+"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPriceFilter(val)}
                      className={chip(priceFilter === val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Category
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className={chip(categoryFilter === "all")}
                  >
                    All
                  </button>
                  {categoryOptions.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={chip(categoryFilter === cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={resetFilters}
                className="text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
              >
                Reset search & filters
              </button>
            </div>
            </div>
          </div>

          {/* Welcome + rain */}
          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                Welcome to Johor
              </h2>
              <span
                title="Rain chance for day 1 of your trip"
                className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${
                  typeof rainNow === "number" && rainNow >= RAIN_LIKELY
                    ? "bg-amber-50 text-amber-900 ring-amber-200"
                    : "bg-sky-50 text-sky-800 ring-sky-200"
                }`}
              >
                Rain: {typeof rainNow === "number" ? `${rainNow}%` : "—"}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSyncLocation}
                disabled={syncingLocation}
                className="ct-btn flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="12"
                  height="12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
                  <circle cx="12" cy="10" r="2.5" />
                </svg>
                {syncingLocation
                  ? "Locating..."
                  : userCoords
                  ? "Location synced ✓"
                  : "Sync location"}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("plan")}
                className="ct-btn rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
              >
                Go to planner →
              </button>
            </div>
          </div>
        </div>

        {/* How it works tips */}
        <details
          open
          className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4 text-xs text-slate-700"
        >
          <summary className="cursor-pointer text-xs font-bold text-slate-800">
            How to use Home
          </summary>
          <ol className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <li className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                1
              </span>
              <p className="font-bold text-slate-900">Tap a place to explore</p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                Opens its details: description, opening hours, entrance fee, map
                and sources. Use Search and Filter to narrow the list, and Sync
                location to see the nearest places first.
              </p>
            </li>
            <li className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                2
              </span>
              <p className="font-bold text-slate-900">Bookmark to save it</p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                Tap the bookmark icon on a card or inside the details. Saved
                places go to your Saved tab. You need to be signed in to save.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("saved")}
                className="mt-1.5 text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
              >
                Open Saved →
              </button>
            </li>
            <li className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                3
              </span>
              <p className="font-bold text-slate-900">Use them in your trip</p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                In Plan, choose &quot;Use saved attractions&quot; or &quot;Saved
                + AI&quot;. The planner arranges your saved places around the
                weather forecast.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("plan")}
                className="mt-1.5 text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
              >
                Open Plan →
              </button>
            </li>
          </ol>
        </details>

        {/* Cards */}
        {loadingPlaces ? (
          <p className="text-xs text-slate-500">Loading attractions...</p>
        ) : filteredAttractions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
            No places match your search and filters.{" "}
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-sky-700 underline"
            >
              Reset
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAttractions.map((place) => {
              const isSaved = savedPlaceIds.includes(place.id);
              const fee = Number(place.entrance_fee) || 0;
              const cats = parseStringArray(place.categories);
              const km = userCoords ? getDistanceKm(userCoords, place) : null;
              const priceTag =
                fee > 0
                  ? `RM ${fee.toFixed(0)}`
                  : place.spending_min || place.spending_max
                  ? `RM ${place.spending_min ?? 0}–${place.spending_max ?? ""}`
                  : "Free";

              return (
                <div
                  key={place.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openPlaceDetail(place)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openPlaceDetail(place);
                    }
                  }}
                  className="ct-lift flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-xs hover:border-sky-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <div>
                    <PlaceMapThumb
                      latitude={place.latitude}
                      longitude={place.longitude}
                      name={place.name}
                    />
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold leading-snug text-slate-900">
                        {place.name}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => handleToggleSavePlace(e, place.id)}
                        aria-label={isSaved ? "Remove from saved" : "Save place"}
                        aria-pressed={isSaved}
                        title={isSaved ? "Saved" : "Save"}
                        className={`ct-btn shrink-0 rounded-lg p-1.5 ${
                          isSaved
                            ? "bg-amber-100 text-amber-700 ring-1 ring-amber-300"
                            : "border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        }`}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width="16"
                          height="16"
                          fill={isSaved ? "currentColor" : "none"}
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
                        </svg>
                      </button>
                    </div>

                    <p className="mt-1 text-[11px] font-medium text-slate-600">
                      {place.address || place.state_or_territory || "Johor"}
                      {km !== null && (
                        <span className="text-slate-400">
                          {" "}
                          • {km < 10 ? km.toFixed(1) : Math.round(km)} km away
                        </span>
                      )}
                    </p>

                    {place.description && (
                      <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-slate-500">
                        {place.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${envBadgeStyle(
                        place.environment
                      )}`}
                    >
                      {place.environment || "mixed"}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {priceTag}
                    </span>
                    {cats.slice(0, 2).map((cat) => (
                      <span
                        key={cat}
                        className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

    function renderPackingTab() {
    const tripStopCount = (t: ItineraryRow) =>
      parsePlanDays(t.plan).reduce((n, d) => n + (d.stops?.length ?? 0), 0);
    const scopeCard = (on: boolean) =>
      `ct-btn w-full rounded-2xl border p-3 text-left transition ${
        on
          ? "border-sky-600 bg-sky-50 ring-2 ring-sky-300"
          : "border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/50"
      }`;

    return (
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Itinerary list */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4">
          <h2 className="text-base font-bold text-slate-900">Choose a trip</h2>
          <p className="text-[11px] text-slate-500">
            Each itinerary has its own packing list.
          </p>

          <button
            type="button"
            onClick={() => handleSelectPackScope("current")}
            aria-pressed={activeScope === "current"}
            className={scopeCard(activeScope === "current")}
          >
            <span className="block text-sm font-bold text-slate-900">
              Current planner
            </span>
            <span className="mt-0.5 block text-[11px] text-slate-500">
              {startDate} → {endDate} • {selectedStops.length} stops
            </span>
          </button>

          {!user ? (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              Sign in to see your saved itineraries here.
            </p>
          ) : itineraries.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              No saved itineraries yet. Save one from the Plan tab.
            </p>
          ) : (
            <div className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
              {itineraries.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectPackScope(t.id)}
                  aria-pressed={activeScope === t.id}
                  className={scopeCard(activeScope === t.id)}
                >
                  <span className="block truncate text-sm font-bold text-slate-900">
                    {t.title}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500">
                    {t.start_date || "?"} → {t.end_date || "?"} • {tripStopCount(t)} stops
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Checklist for the selected trip */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900">
                {activeTrip ? activeTrip.title : "Current planner"}
              </h2>
              <p className="text-[11px] text-slate-500">
                Packing checklist ({packedCount}/{allPackingItems.length})
              </p>
            </div>
            <form onSubmit={handleAddCustomPacking} className="flex gap-2 text-xs">
              <input
                type="text"
                value={draftItem}
                onChange={(e) => setDraftItem(e.target.value)}
                placeholder="Add item..."
                className="rounded-xl border border-slate-300 px-3 py-1.5 transition hover:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                className="ct-btn rounded-xl bg-slate-900 px-3.5 py-1.5 font-semibold text-white hover:bg-slate-800"
              >
                Add
              </button>
            </form>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={handleSuggestPacking}
              disabled={suggestingPack}
              className="ct-btn rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50"
            >
              {suggestingPack ? "Thinking..." : "AI suggest items"}
            </button>
            <button
              type="button"
              onClick={handleClearPacking}
              disabled={allPackingItems.length === 0}
              className="ct-btn rounded-xl border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Clear all
            </button>
            {packing.hidden.length > 0 && (
              <button
                type="button"
                onClick={handleRestorePacking}
                className="ct-btn rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Restore removed ({packing.hidden.length})
              </button>
            )}
          </div>

          {packSuggestions.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-teal-200 bg-teal-50/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-teal-900">
                  Other things people bring — tap to add
                </p>
                <button
                  type="button"
                  onClick={handleAddAllSuggestions}
                  className="text-[11px] font-semibold text-teal-800 underline hover:text-teal-950"
                >
                  Add all
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {packSuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleAddSuggestion(s)}
                    className="ct-btn rounded-full border border-teal-300 bg-white px-3 py-1 text-[11px] font-semibold text-teal-900 hover:bg-teal-100"
                  >
                    + {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {allPackingItems.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-500">
              This list is empty. Add an item, restore removed ones, or try AI suggest.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 text-xs">
              {allPackingItems.map((item) => {
                const checked = Boolean(packing.checked[item]);
                const isAi = packing.ai.includes(item);
                return (
                  <div
                    key={item}
                    className={`ct-lift flex items-center gap-1.5 rounded-xl border py-1.5 pl-3 pr-1.5 ${
                      checked
                        ? "border-emerald-300 bg-emerald-50"
                        : "border-slate-200 bg-slate-50/60 hover:bg-sky-50"
                    }`}
                  >
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePackItem(item)}
                      />
                      <span
                        className={
                          checked
                            ? "text-slate-400 line-through"
                            : "font-medium text-slate-800"
                        }
                      >
                        {item}
                      </span>
                      {isAi && (
                        <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[9px] font-bold text-teal-800">
                          AI
                        </span>
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDeletePackItem(item)}
                      aria-label={`Delete ${item}`}
                      title="Delete item"
                      className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="12"
                        height="12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    );
  }

    function renderSavedTab() {
    const savedPlaces = savedPlaceIds
      .map((id) => attractionById.get(id))
      .filter((p): p is AttractionRow => Boolean(p));

    const visiblePlaces = savedPlaces.filter((p) => {
      const st = placeStatus[p.id];
      if (statusFilter === "all") return true;
      if (statusFilter === "unsorted") return !st;
      return st === statusFilter;
    });

    const countFor = (key: "all" | "unsorted" | PlaceStatus) =>
      savedPlaces.filter((p) => {
        const st = placeStatus[p.id];
        if (key === "all") return true;
        if (key === "unsorted") return !st;
        return st === key;
      }).length;

    const filterChips: { id: "all" | "unsorted" | PlaceStatus; label: string }[] = [
      { id: "all", label: "All" },
      { id: "unsorted", label: "Unsorted" },
      ...PLACE_STATUS_OPTIONS.map((o) => ({ id: o.id, label: o.label })),
    ];

    return (
      <div className="space-y-6">
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Saved Places ({savedPlaces.length})
          </h2>

                    {/* How it works tips */}
          <details
            open
            className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4 text-xs text-slate-700"
          >
            <summary className="cursor-pointer text-xs font-bold text-slate-800">
              How to use Saved
            </summary>
            <ol className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <li className="rounded-xl border border-slate-200 bg-white p-3">
                <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                  1
                </span>
                <p className="font-bold text-slate-900">Sort with a category</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                  Use &quot;Set category…&quot; on a card: Will go, In progress,
                  Visited or Blacklist. Use the chips above to filter. Blacklisted
                  places are skipped by the planner and removed from your trip.
                </p>
              </li>
              <li className="rounded-xl border border-slate-200 bg-white p-3">
                <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                  2
                </span>
                <p className="font-bold text-slate-900">Add to planner</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                  Tap &quot;Add to planner&quot; to put a place in your trip. It
                  then shows &quot;In planner ✓&quot;. Tap again to remove it.
                  Tap the bookmark to remove a place from Saved.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("plan")}
                  className="mt-1.5 text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
                >
                  Open Plan →
                </button>
              </li>
              <li className="rounded-xl border border-slate-200 bg-white p-3">
                <span className="mb-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                  3
                </span>
                <p className="font-bold text-slate-900">Revisit saved trips</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                  Scroll down to Saved Itineraries. Tap a trip title to see its
                  days and stay. Use Bookmark to keep it handy, or Delete to
                  remove it.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("attractions")}
                  className="mt-1.5 text-[11px] font-semibold text-sky-700 underline hover:text-sky-900"
                >
                  Find more places →
                </button>
              </li>
            </ol>
          </details>

          <div className="flex flex-wrap gap-1.5">
            {filterChips.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setStatusFilter(c.id)}
                className={`ct-btn rounded-full border px-3 py-1 text-[11px] font-semibold ${
                  statusFilter === c.id
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                }`}
              >
                {c.label} ({countFor(c.id)})
              </button>
            ))}
          </div>

          {loadingPlaces ? (
            <p className="text-xs text-slate-500">Loading places...</p>
          ) : savedPlaces.length === 0 ? (
            <p className="text-xs text-slate-500">
              No saved places yet. Tap the bookmark on any place in Home.
            </p>
          ) : visiblePlaces.length === 0 ? (
            <p className="text-xs text-slate-500">No places in this category.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visiblePlaces.map((place) => {
                const fee = Number(place.entrance_fee) || 0;
                const priceTag =
                  fee > 0
                    ? `RM ${fee.toFixed(0)}`
                    : place.spending_min || place.spending_max
                    ? `RM ${place.spending_min ?? 0}–${place.spending_max ?? ""}`
                    : "Free";
                const st = placeStatus[place.id];
                const stOpt = PLACE_STATUS_OPTIONS.find((o) => o.id === st);
                const inPlanner = selectedIds.includes(place.id);
                const blacklisted = st === "blacklist";

                return (
                  <div
                    key={place.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openPlaceDetail(place)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openPlaceDetail(place);
                      }
                    }}
                    className={`ct-lift flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-xs hover:border-sky-200 focus:outline-none focus:ring-2 focus:ring-sky-400 ${
                      blacklisted ? "opacity-60" : ""
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold leading-snug text-slate-900">
                          {place.name}
                        </h3>
                        <button
                          type="button"
                          onClick={(e) => handleToggleSavePlace(e, place.id)}
                          aria-label="Remove from saved"
                          aria-pressed={true}
                          title="Remove from saved"
                          className="ct-btn shrink-0 rounded-lg bg-amber-100 p-1.5 text-amber-700 ring-1 ring-amber-300"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            width="16"
                            height="16"
                            fill="currentColor"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
                          </svg>
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] font-medium text-slate-600">
                        {place.address || place.state_or_territory || "Johor"}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${envBadgeStyle(
                          place.environment
                        )}`}
                      >
                        {place.environment || "mixed"}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {priceTag}
                      </span>
                      {stOpt && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${stOpt.style}`}
                        >
                          {stOpt.label}
                        </span>
                      )}
                    </div>

                    <div
                      className="mt-3 flex items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <select
                        aria-label={`Category for ${place.name}`}
                        value={st ?? ""}
                        onChange={(e) =>
                          handleSetPlaceStatus(
                            place.id,
                            e.target.value as PlaceStatus | ""
                          )
                        }
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-800 transition hover:border-sky-300"
                      >
                        <option value="">Set category…</option>
                        {PLACE_STATUS_OPTIONS.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleAddSavedToPlanner(place.id)}
                        disabled={blacklisted}
                        className={`ct-btn shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                          inPlanner
                            ? "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                            : "bg-slate-900 text-white hover:bg-slate-800"
                        }`}
                      >
                        {inPlanner ? "In planner ✓" : "Add to planner"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Saved Itineraries ({itineraries.length})
          </h2>
          {loadingTrips ? (
            <p className="text-xs text-slate-500">Loading itineraries...</p>
          ) : itineraries.length === 0 ? (
            <p className="text-xs text-slate-500">No saved trips yet.</p>
          ) : (
            <div className="space-y-2.5">
              {itineraries.map((trip) => {
                const isBookmarked = savedTripIds.includes(trip.id);
                const isExpanded = expandedTripId === trip.id;
                const parsedPlan =
                  typeof trip.plan === "string"
                    ? (() => {
                        try {
                          return JSON.parse(trip.plan) as ItineraryPlanShape;
                        } catch {
                          return null;
                        }
                      })()
                    : trip.plan;

                return (
                  <div
                    key={trip.id}
                    className={`ct-lift rounded-xl border p-3.5 text-xs ${
                      isExpanded
                        ? "border-sky-300 bg-sky-50/40"
                        : "border-slate-200 bg-slate-50/40"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => setExpandedTripId(isExpanded ? null : trip.id)}
                          className="font-bold text-slate-900 underline hover:text-sky-700"
                        >
                          {trip.title}
                        </button>
                        <span className="ml-2 text-slate-500">
                          {trip.start_date || "?"} to {trip.end_date || "?"}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleBookmarkTrip(trip.id)}
                          className={`ct-btn rounded-lg border px-2.5 py-1 font-medium ${
                            isBookmarked
                              ? "border-amber-300 bg-amber-100 text-amber-900"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {isBookmarked ? "Bookmarked" : "Bookmark"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItinerary(trip.id)}
                          className="ct-btn rounded-lg border border-red-300 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {isExpanded && parsedPlan?.stay && (
                      <p className="mt-2 text-[11px] text-slate-700">
                        <span className="font-bold">Stay:</span> {parsedPlan.stay.name} ·{" "}
                        {parsedPlan.stay.type}
                      </p>
                    )}

                    {isExpanded && parsedPlan?.days && (
                      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 sm:grid-cols-3">
                        {parsedPlan.days.map((d, dIdx) => (
                          <div
                            key={dIdx}
                            className="rounded-lg border border-slate-200 bg-white p-2.5"
                          >
                            <div className="font-semibold text-slate-800">
                              Day {dIdx + 1} {d.weather?.date ? `• ${d.weather.date}` : ""}
                            </div>
                            <ul className="mt-1 space-y-0.5 text-slate-600">
                              {(d.stops ?? []).map((s, sIdx) => (
                                <li key={sIdx}>
                                  {formatHour(s.hour)} •{" "}
                                  {attractionById.get(s.attractionId)?.name ??
                                    s.attractionId}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div
      onMouseUp={() => setIsDraggingDays(false)}
      className="ct-newsprint isolate min-h-screen text-slate-900"
    >
      {/* Newspaper collage background */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
      >
        <defs>
          <pattern id="ct-txt" width="140" height="36" patternUnits="userSpaceOnUse">
            <g stroke="#123C69" strokeWidth="2.2">
              <line x1="0" x2="140" y1="3" y2="3" strokeDasharray="31 3 18 3 44 3 22 3 15 3" />
              <line x1="0" x2="140" y1="9" y2="9" strokeDasharray="20 3 38 3 12 3 41 3 19 3" />
              <line x1="0" x2="140" y1="15" y2="15" strokeDasharray="45 3 16 3 29 3 33 3 11 3" />
              <line x1="0" x2="140" y1="21" y2="21" strokeDasharray="14 3 40 3 21 3 17 3 42 3" />
              <line x1="0" x2="140" y1="27" y2="27" strokeDasharray="28 3 25 3 36 3 13 3 32 3" />
              <line x1="0" x2="140" y1="33" y2="33" strokeDasharray="17 3 34 3 10 3 46 3 24 3" />
            </g>
          </pattern>
          <pattern id="ct-hatch" width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M0 4L4 0" stroke="#123C69" strokeWidth="1" />
          </pattern>
          <pattern id="ct-page" width="520" height="720" patternUnits="userSpaceOnUse">
            {/* front-page headline */}
            <rect x="10" y="12" width="500" height="26" fill="#123C69" />
            <rect x="10" y="44" width="320" height="8" fill="#123C69" />
            {/* top columns */}
            <rect x="10" y="64" width="140" height="300" fill="url(#ct-txt)" />
            <rect x="190" y="64" width="140" height="300" fill="url(#ct-txt)" />
            <rect x="370" y="64" width="140" height="300" fill="url(#ct-txt)" />
            {/* lower headline + columns */}
            <rect x="10" y="380" width="160" height="18" fill="#123C69" />
            <rect x="10" y="406" width="160" height="290" fill="url(#ct-txt)" />
            {/* halftone photo */}
            <rect x="190" y="380" width="140" height="110" fill="url(#ct-hatch)" stroke="#123C69" strokeWidth="2" />
            <rect x="190" y="500" width="140" height="196" fill="url(#ct-txt)" />
            <rect x="350" y="380" width="160" height="14" fill="#123C69" />
            <rect x="350" y="402" width="160" height="294" fill="url(#ct-txt)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#ct-page)" opacity="0.13" />
        <rect
          width="100%"
          height="100%"
          fill="url(#ct-page)"
          opacity="0.07"
          transform="translate(-40 -60)"
          style={{ transformOrigin: "50% 50%" }}
        />
      </svg>
      <TabBar tabs={plannerTabs} active={activeTab} onChange={setActiveTab} />
      <ClickFun />
      <header
        className="ct-masthead sticky top-0 z-[25]"
        data-condensed={headerCondensed}
      >
        <div className="mx-auto max-w-6xl px-6">
          {/* Dateline (collapses on scroll) */}
          <div className="ct-masthead-dateline" aria-hidden={headerCondensed}>
            <div>
              <div className="flex items-center justify-between border-b py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                <span>
                  {new Date().toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
                <span className="hidden sm:inline">
                  Johor Edition · Weather-Smart Trip Planner
                </span>
              </div>
            </div>
          </div>

          {/* Nameplate row */}
          <div className="ct-masthead-row grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="flex justify-start">
              <button
                type="button"
                onClick={leaveToLogin}
                aria-label="Back to login"
                title="Back to login"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              </button>
            </div>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://i.imgur.com/d8PW5WH.png"
              alt="ClimaTrip Planner"
              draggable={false}
              className="ct-masthead-logo w-auto max-w-[50vw] object-contain"
            />

            <div className="flex justify-end">
              <SettingsMenu
                status={backendStatus}
                fetchingWeather={fetchingWeather}
                checkingAuth={checkingAuth}
                user={user}
                displayName={displayName}
                onProfile={() => setShowPrefs((v) => !v)}
                onSignOut={signOutAndLeave}
                onOpenSettings={() => setShowSettings(true)}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        {(fetchingWeather || forecastNotice) && (
          <section className="space-y-2">
            {fetchingWeather && (
              <p className="text-xs font-medium text-white/80">Updating forecast…</p>
            )}
            {forecastNotice && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                {forecastNotice}
              </p>
            )}
          </section>
        )}

        <div
          className="ct-collapse [--ct-gap:1.5rem]"
          data-open={toastShown}
          aria-hidden={!toastShown}
        >
          <div className="ct-collapse-inner">
            {toast && (
              <div
                role="alert"
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm shadow-2xs ${
                  toast.tone === "error"
                    ? "border-red-300 bg-red-50 text-red-800"
                    : toast.tone === "success"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-sky-300 bg-sky-50 text-sky-800"
                }`}
              >
                <span>{toast.message}</span>
                <button
                  type="button"
                  onClick={() => setToastShown(false)}
                  className="ml-4 text-xs font-bold underline"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        </div>

        {user && showPrefs && (
          <section className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">
              Profile & Notification Settings
            </h2>
            <form
              onSubmit={handleSavePreferences}
              className="mt-3 flex flex-wrap items-center gap-4 text-xs"
            >
              <input
                type="text"
                placeholder="Display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <label className="flex items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={rainAlertsEnabled}
                  onChange={(e) => setRainAlertsEnabled(e.target.checked)}
                />
                Rain & weather alert notifications
              </label>
              <button
                type="submit"
                className="ct-btn rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700"
              >
                Save Settings
              </button>
            </form>
          </section>
        )}

        {!user && !checkingAuth && (
          <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              {authMode === "signin" ? "Sign In to Sync Trips" : "Create Account"}
            </h2>
            <form onSubmit={handleAuth} className="mt-4 space-y-3 text-sm">
              <input
                type="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <input
                type="password"
                required
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                className="ct-btn w-full rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 py-2.5 font-semibold text-white shadow-2xs hover:from-sky-700 hover:to-teal-700"
              >
                {authMode === "signin" ? "Sign In" : "Sign Up"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => setAuthMode(authMode === "signin" ? "signup" : "signin")}
              className="mt-3 text-xs font-medium text-sky-700 underline"
            >
              {authMode === "signin"
                ? "Need an account? Sign up"
                : "Already have an account? Sign in"}
            </button>
          </section>
        )}

        {/* key={activeTab} remounts the panel so the fade-in plays on every switch */}
        <div key={activeTab} className="ct-panel space-y-6">
            {activeTab === "plan" &&
            (user ? (
              renderPlanTab()
            ) : (
              <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Sign in to plan your trip
                </h2>
                <p className="text-xs text-slate-500">
                  The weather forecast and trip planner are for signed-in users.
                  You can still browse places in Home.
                </p>
                <button
                  type="button"
                  onClick={leaveToLogin}
                  className="ct-btn rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Go to sign in
                </button>
              </section>
            ))}
          {activeTab === "attractions" && renderAttractionsTab()}
          {activeTab === "packing" && renderPackingTab()}
          {activeTab === "saved" && renderSavedTab()}
        </div>
      </main>

            <footer className="mx-auto mt-4 max-w-6xl px-6 pb-10 pt-8 text-xs text-white/80">
        <div className="grid grid-cols-1 gap-8 border-t border-white/25 pt-8 sm:grid-cols-2 lg:grid-cols-12">
          {/* Explore */}
          <div className="lg:col-span-4">
            <p className="mb-2 text-sm font-semibold text-white">Explore</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5">
              {plannerTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="text-white/80"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sources */}
          <div className="lg:col-span-4">
            <p className="mb-2 text-sm font-semibold text-white">Sources</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5">
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/80"
              >
                OpenStreetMap
              </a>
              <a
                href="https://www.google.com/maps"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/80"
              >
                Google Maps
              </a>
              <a
                href="https://supabase.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/80"
              >
                Supabase
              </a>
              <a
                href="https://open-meteo.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/80"
              >
                Weather data by Open-Meteo.com
              </a>
            </div>
            <p className="mt-2 max-w-xs leading-relaxed text-white/60">
              Each place lists its own sources in its detail view.
            </p>
          </div>

          {/* Credits */}
          <div className="space-y-1.5 text-left sm:col-span-2 lg:col-span-4 lg:text-right">
            <p className="leading-relaxed text-white/60">
              © 2026 ClimaTrip · a weather-smart Johor trip planner. Forecasts
              and opening hours are estimates, so check before you travel.
            </p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="text-sm font-medium text-white"
            >
              Back to top ↑
            </button>
          </div>
        </div>
      </footer>

      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="Back to top"
        title="Back to top"
        className={`fixed bottom-6 right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-white/60 bg-white/90 text-slate-800 shadow-lg backdrop-blur-md transition-all duration-300 hover:scale-105 hover:bg-white active:scale-95 ${
          showBackToTop
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
      {activeTab === "plan" && user && (
        <>
      {renderAssistant()}
      <AssistantButton
        open={showAssistant}
        thinking={explainingPlan}
        onClick={handleToggleAssistant}
      />
        </>
      )}
      {showSettings && (
        <SettingsPanel
          user={user}
          displayName={displayName}
          status={backendStatus}
          settings={settings}
          onChange={updateSettings}
          onClearLocal={handleClearLocalData}
          onClose={() => setShowSettings(false)}
        />
      )}
      {detailPlace && (
        <div className="ct-modal-host" data-closing={detailClosing}>
          <AttractionDetailModal
            place={detailPlace}
            detail={detailRow}
            hours={detailHours}
            sources={detailSources}
            loading={loadingDetail}
            isSaved={savedPlaceIds.includes(detailPlace.id)}
            isSelected={selectedIds.includes(detailPlace.id)}
            onClose={closeDetail}
            onToggleSave={(e) => handleToggleSavePlace(e, detailPlace.id)}
            onToggleSelect={() => toggleSelectedPlace(detailPlace.id)}
          />
        </div>
        )}
    </div>
  );
}