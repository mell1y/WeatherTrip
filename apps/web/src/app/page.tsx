"use client";

import React, { useEffect, useMemo, useState } from "react";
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
}

interface ItineraryDay {
  stops: PlanStop[];
  weather?: DayWeather;
}

interface ItineraryPlanShape {
  days?: ItineraryDay[];
  items?: PlanStop[];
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
const MAX_TRIP_DAYS = 7;

const INTRO_TABS = [
  {
    id: "calendar",
    badge: "Calendar Range",
    title: "Drag or Pick Dates (Day 1 to Day N)",
    subtitle:
      "Choose your departure date and drag across calendar days (1–7 days) to set your exact trip window.",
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

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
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

export default function ClimaTripPage() {
  // Show attractive intro first; switch to planner when user clicks button
  const [showPlanner, setShowPlanner] = useState(false);
  const [activeIntroTab, setActiveIntroTab] = useState<
    "calendar" | "shield" | "packing"
  >("calendar");

  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Attractions & Saved Places
  const [searchQuery, setSearchQuery] = useState("");
  const [envFilter, setEnvFilter] = useState<
    "all" | "indoor" | "outdoor" | "mixed"
  >("all");
  const [attractions, setAttractions] = useState<AttractionRow[]>([]);
  const [savedPlaceIds, setSavedPlaceIds] = useState<string[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);

  // Calendar Start Date + How Many Days + Drag/Click Range
  const [startDate, setStartDate] = useState("2026-12-06");
  const [tripDays, setTripDays] = useState<number>(3);
  const [isDraggingDays, setIsDraggingDays] = useState(false);

  const endDate = useMemo(() => {
    const clamped = Math.min(MAX_TRIP_DAYS, Math.max(1, tripDays));
    return addDaysIso(startDate, clamped - 1);
  }, [startDate, tripDays]);

  useEffect(() => {
    if (!isDraggingDays) return;
    const stopDrag = () => setIsDraggingDays(false);
    window.addEventListener("mouseup", stopDrag);
    window.addEventListener("touchend", stopDrag);
    return () => {
      window.removeEventListener("mouseup", stopDrag);
      window.removeEventListener("touchend", stopDrag);
    };
  }, [isDraggingDays]);

  function handleEndDateInputChange(nextEnd: string) {
    if (!isValidIsoDate(startDate) || !isValidIsoDate(nextEnd)) return;
    const diff = getInclusiveTripDays(startDate, nextEnd);
    if (diff === null) return;
    if (diff < 1) {
      setDateError("Return date cannot be earlier than departure date.");
      return;
    }
    if (diff > MAX_TRIP_DAYS) {
      setDateError(`Maximum trip duration is ${MAX_TRIP_DAYS} days.`);
      return;
    }
    setTripDays(diff);
  }

  const [tripTitle, setTripTitle] = useState("ClimaTrip: Johor Getaway");
  const [dateError, setDateError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [stopHours, setStopHours] = useState<Record<string, number>>({});

  const [liveWeather, setLiveWeather] = useState<DayWeather[]>([
    {
      date: "2026-12-06",
      maxTemp: 32,
      minTemp: 24,
      condition: "Showers",
      rainChance: 80,
      summary: "Passing tropical showers; drier morning before afternoon rain.",
    },
    {
      date: "2026-12-07",
      maxTemp: 31,
      minTemp: 24,
      condition: "Thunderstorms",
      rainChance: 90,
      summary: "Likely afternoon thunderstorms; plan indoor/covered stops later.",
    },
    {
      date: "2026-12-08",
      maxTemp: 33,
      minTemp: 25,
      condition: "Partly Cloudy",
      rainChance: 40,
      summary: "Warm and bright with light cloud cover.",
    },
  ]);
  const [fetchingWeather, setFetchingWeather] = useState(false);
  const [weatherSourceLabel, setWeatherSourceLabel] = useState(
    "Default Johor Forecast"
  );
  const [aiExplanation, setAiExplanation] = useState<string>("");
  const [explainingPlan, setExplainingPlan] = useState(false);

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
  const [shieldNote, setShieldNote] = useState<string | null>(null);
  const [packing, setPacking] = useState<PackingState>({
    checked: {},
    custom: [],
  });
  const [packingLoaded, setPackingLoaded] = useState(false);
  const [draftItem, setDraftItem] = useState("");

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
  }

  function validateDateSelection(
    startStr: string,
    daysCount: number
  ): number | null {
    if (!isValidIsoDate(startStr)) {
      const msg = "Please pick a valid departure date from the calendar.";
      setDateError(msg);
      return null;
    }
    if (!Number.isInteger(daysCount) || daysCount < 1) {
      const msg = "Trip duration must be at least 1 day.";
      setDateError(msg);
      return null;
    }
    if (daysCount > MAX_TRIP_DAYS) {
      const msg = `Maximum trip duration is ${MAX_TRIP_DAYS} days.`;
      setDateError(msg);
      return null;
    }
    const computedEnd = addDaysIso(startStr, daysCount - 1);
    const verifiedDays = getInclusiveTripDays(startStr, computedEnd);
    if (!verifiedDays) {
      const msg = "Could not calculate trip dates.";
      setDateError(msg);
      return null;
    }
    setDateError(null);
    return verifiedDays;
  }

  const effectiveDays = useMemo(() => {
    return Math.min(MAX_TRIP_DAYS, Math.max(1, tripDays));
  }, [tripDays]);

  // Keep weather dates aligned automatically when startDate or tripDays changes
  useEffect(() => {
    validateDateSelection(startDate, tripDays);
    if (!isValidIsoDate(startDate)) return;

    setLiveWeather((prev) =>
      Array.from({ length: effectiveDays }, (_, idx) => {
        const targetDate = addDaysIso(startDate, idx);
        const existing = prev[idx];
        if (existing) {
          return { ...existing, date: targetDate };
        }
        return {
          date: targetDate,
          maxTemp: 32,
          minTemp: 24,
          condition: idx % 2 === 0 ? "Showers" : "Partly Cloudy",
          rainChance: idx % 2 === 0 ? 80 : 45,
          summary:
            idx % 2 === 0
              ? "Passing showers possible; check hourly rain before outdoor stops."
              : "Mostly pleasant conditions with mild breeze.",
        };
      })
    );
  }, [startDate, tripDays, effectiveDays]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PACKING_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PackingState;
        setPacking({
          checked: parsed.checked ?? {},
          custom: Array.isArray(parsed.custom) ? parsed.custom : [],
        });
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
      window.localStorage.setItem(PACKING_STORAGE_KEY, JSON.stringify(packing));
    } catch {
      // ignore storage errors
    }
  }, [packing, packingLoaded]);

  const attractionById = useMemo(() => {
    const map = new Map<string, AttractionRow>();
    for (const item of attractions) {
      map.set(item.id, item);
    }
    return map;
  }, [attractions]);

  const filteredAttractions = useMemo(() => {
    if (envFilter === "all") return attractions;
    return attractions.filter(
      (item) => (item.environment || "").toLowerCase() === envFilter
    );
  }, [attractions, envFilter]);

  function getHourForAttraction(id: string, indexFallback = 0): number {
    if (typeof stopHours[id] === "number") return stopHours[id];
    const defaults = [9, 13, 17];
    return defaults[indexFallback % defaults.length];
  }

  function updateStopHour(attractionId: string, nextHour: number) {
    setStopHours((prev) => ({ ...prev, [attractionId]: nextHour }));
  }

  function rainAtHour(hour: number, dayIndex = 0): number {
    const baseRain =
      liveWeather[dayIndex]?.rainChance ?? liveWeather[0]?.rainChance ?? 65;
    if (hour >= 14 && hour <= 17) return Math.min(100, baseRain + 15);
    if (hour <= 10) return Math.max(10, baseRain - 20);
    return baseRain;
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

  const comfortScore = useMemo(() => {
    if (selectedStops.length === 0) return 0;
    const total = selectedStops.reduce((sum, s, idx) => {
      const env = (s.place.environment || "").toLowerCase();
      const rain = rainAtHour(s.hour, idx % Math.max(1, liveWeather.length));
      if (env === "outdoor") return sum + Math.max(15, 100 - rain);
      if (env === "mixed") return sum + Math.max(45, 95 - Math.round(rain * 0.4));
      return sum + 92;
    }, 0);
    return Math.round(total / selectedStops.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStops, liveWeather]);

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

  function handleWeatherShield() {
    let moved = 0;
    let stuck = 0;
    const nextHours: Record<string, number> = { ...stopHours };

    selectedStops.forEach((s, idx) => {
      const env = (s.place.environment || "").toLowerCase();
      const currentRain = rainAtHour(
        s.hour,
        idx % Math.max(1, liveWeather.length)
      );
      if (env !== "outdoor" || currentRain < RAIN_LIKELY) return;

      let bestHour = s.hour;
      let bestRain = currentRain;
      for (const h of CANDIDATE_HOURS) {
        const candidateRain = rainAtHour(
          h,
          idx % Math.max(1, liveWeather.length)
        );
        if (candidateRain < bestRain) {
          bestRain = candidateRain;
          bestHour = h;
        }
      }

      if (bestHour !== s.hour && bestRain < currentRain) {
        nextHours[s.attractionId] = bestHour;
        moved++;
      } else {
        stuck++;
      }
    });

    setStopHours(nextHours);
    if (moved === 0 && stuck === 0) {
      setShieldNote("Nothing to protect. No outdoor stop has a high rain warning.");
    } else {
      setShieldNote(
        `Moved ${moved} outdoor ${
          moved === 1 ? "stop" : "stops"
        } to a drier hour.${stuck > 0 ? ` ${stuck} had no drier slot.` : ""}`
      );
    }
  }

  const autoPackingItems = useMemo(() => {
    const list = ["Refillable water bottle"];
    if (
      selectedStops.some(
        (s) => (s.place.environment || "").toLowerCase() === "outdoor"
      )
    ) {
      list.push("Sunscreen & sunglasses", "Hat or cap");
    }

    const maxRain = liveWeather.reduce((m, w) => Math.max(m, w.rainChance), 0);
    if (
      maxRain >= RAIN_LIKELY ||
      selectedStops.some((s, idx) => rainAtHour(s.hour, idx) >= RAIN_LIKELY)
    ) {
      list.push("Compact umbrella or rain jacket");
    }

    const allCats = selectedStops
      .flatMap((s) => parseStringArray(s.place.categories))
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStops, liveWeather]);

  const allPackingItems = useMemo(
    () => Array.from(new Set([...autoPackingItems, ...packing.custom])),
    [autoPackingItems, packing.custom]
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
    if (!trimmed || allPackingItems.includes(trimmed)) return;
    setPacking((prev) => ({
      ...prev,
      custom: [...prev.custom, trimmed],
    }));
    setDraftItem("");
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
        .limit(85);

      if (error) {
        setBackendStatus((prev) => ({
          ...prev,
          forecastMode: "error",
          forecastDetail: `DB error: ${error.message}`,
        }));
        notify(`Attractions error: ${error.message}`, "error");
        setAttractions([]);
        return;
      }

      const rows = (data ?? []) as AttractionRow[];
      setAttractions(rows);
      setBackendStatus((prev) => ({
        ...prev,
        clientReady: true,
        attractionsCount: rows.length,
      }));
      if (rows.length > 0 && selectedIds.length === 0) {
        setSelectedIds(rows.slice(0, 3).map((r) => r.id));
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Failed to load attractions",
        "error"
      );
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

  async function handleFetchForecast() {
    if (!supabase) {
      notify("Supabase client not connected.", "error");
      return;
    }
    const validDays = validateDateSelection(startDate, tripDays);
    if (!validDays) {
      notify(dateError || "Invalid date or day count selection.", "error");
      return;
    }

    setFetchingWeather(true);
    try {
      const firstSelected = attractionById.get(selectedIds[0]);
      const lat = firstSelected?.latitude ?? 1.4927;
      const lon = firstSelected?.longitude ?? 103.7414;

      const { data: fnData, error: fnError } = await supabase.functions.invoke(
        "forecast-cache",
        {
          body: {
            region: "Johor",
            start_date: startDate,
            end_date: endDate,
            days: validDays,
            latitude: lat,
            longitude: lon,
          },
        }
      );

      if (!fnError && fnData) {
        const rawDays = Array.isArray(fnData)
          ? fnData
          : Array.isArray((fnData as { days?: unknown[] }).days)
          ? (fnData as { days: unknown[] }).days
          : [];

        if (rawDays.length > 0) {
          const mapped: DayWeather[] = rawDays
            .slice(0, validDays)
            .map((d, idx) => {
              const item = d as Record<string, unknown>;
              return {
                date: String(item.date ?? addDaysIso(startDate, idx)),
                maxTemp: Number(item.maxTemp ?? item.max_temp ?? 32),
                minTemp: Number(item.minTemp ?? item.min_temp ?? 24),
                condition: String(item.condition ?? item.summary ?? "Showers"),
                rainChance: Number(
                  item.rainChance ?? item.rain_chance ?? 70
                ),
                summary:
                  typeof item.summary === "string"
                    ? item.summary
                    : typeof item.notes === "string"
                    ? item.notes
                    : undefined,
              };
            });
          setLiveWeather(mapped);
          setWeatherSourceLabel("Edge Function: forecast-cache");
          setBackendStatus((prev) => ({
            ...prev,
            forecastMode: "edge",
            forecastDetail: "Connected: Edge Function forecast-cache",
          }));
          notify(
            "Fetched Johor forecast via forecast-cache Edge Function!",
            "success"
          );
          return;
        }
      }

      const { data: cacheRows, error: cacheError } = await supabase
        .from("forecast_cache")
        .select("*")
        .limit(10);

      if (!cacheError && Array.isArray(cacheRows) && cacheRows.length > 0) {
        const mapped: DayWeather[] = Array.from(
          { length: validDays },
          (_, idx) => {
            const row = cacheRows[idx % cacheRows.length] as Record<
              string,
              unknown
            >;
            return {
              date: String(
                row.forecast_date ?? row.date ?? addDaysIso(startDate, idx)
              ),
              maxTemp: Number(row.max_temp ?? row.maxTemp ?? 32),
              minTemp: Number(row.min_temp ?? row.minTemp ?? 24),
              condition: String(row.condition ?? "Showers"),
              rainChance: Number(row.rain_chance ?? row.rainChance ?? 75),
              summary:
                typeof row.summary === "string"
                  ? row.summary
                  : "Synced from Supabase forecast_cache table.",
            };
          }
        );
        setLiveWeather(mapped);
        setWeatherSourceLabel("Table: forecast_cache");
        setBackendStatus((prev) => ({
          ...prev,
          forecastMode: "table",
          forecastDetail: fnError
            ? `Table forecast_cache (${fnError.message})`
            : "Connected: Table forecast_cache",
        }));
        notify("Loaded forecast from forecast_cache table.", "success");
      } else {
        const generated: DayWeather[] = Array.from(
          { length: validDays },
          (_, idx) => ({
            date: addDaysIso(startDate, idx),
            maxTemp: 32,
            minTemp: 24,
            condition: idx % 2 === 0 ? "Showers" : "Partly Cloudy",
            rainChance: idx % 2 === 0 ? 80 : 45,
            summary:
              idx % 2 === 0
                ? "Local fallback forecast: showers possible later in the day."
                : "Local fallback forecast: partly cloudy skies.",
          })
        );
        setLiveWeather(generated);
        setWeatherSourceLabel("Johor Local Fallback");
        const reason =
          fnError?.message || cacheError?.message || "No rows in forecast_cache";
        setBackendStatus((prev) => ({
          ...prev,
          forecastMode: "fallback",
          forecastDetail: `Fallback (${reason})`,
        }));
        notify(`Forecast fallback used (${reason}).`, "info");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Forecast lookup failed";
      setBackendStatus((prev) => ({
        ...prev,
        forecastMode: "error",
        forecastDetail: msg,
      }));
      notify(msg, "error");
    } finally {
      setFetchingWeather(false);
    }
  }

  async function handleExplainPlan() {
    if (!supabase) {
      notify("Supabase client not connected.", "error");
      return;
    }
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
        const highRainDays = liveWeather.filter(
          (w) => w.rainChance >= 70
        ).length;
        setAiExplanation(
          `Weather Advisory (${highRainDays} high-rain day(s), Comfort ${comfortScore}%): Prioritize indoor or covered Johor stops during afternoon showers, keep outdoor nature/hill stops for drier morning windows, and confirm entrance fees or operating hours before departing.`
        );
        setBackendStatus((prev) => ({
          ...prev,
          explainMode: "fallback",
          explainDetail: `Local advisory (${error.message})`,
        }));
        notify(`Explain function note: ${error.message}`, "info");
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
      setBackendStatus((prev) => ({
        ...prev,
        explainMode: "edge",
        explainDetail: "Connected: Edge Function explain",
      }));
      notify(
        "Generated plan explanation via explain Edge Function!",
        "success"
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to explain plan";
      setBackendStatus((prev) => ({
        ...prev,
        explainMode: "error",
        explainDetail: msg,
      }));
      notify(msg, "error");
    } finally {
      setExplainingPlan(false);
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

  function toggleAttraction(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  const previewDays = useMemo<ItineraryDay[]>(() => {
    return Array.from({ length: effectiveDays }, (_, dayIdx) => {
      const dayStops: PlanStop[] = [];
      if (selectedStops.length > 0) {
        if (selectedStops.length >= effectiveDays) {
          const perDay = Math.max(
            1,
            Math.min(3, Math.ceil(selectedStops.length / effectiveDays))
          );
          const startIdx = (dayIdx * perDay) % selectedStops.length;
          for (let i = 0; i < perDay; i++) {
            const chosen =
              selectedStops[(startIdx + i) % selectedStops.length];
            dayStops.push({
              hour: chosen.hour,
              attractionId: chosen.attractionId,
            });
          }
        } else {
          const assigned = selectedStops[dayIdx % selectedStops.length];
          dayStops.push({
            hour: assigned.hour,
            attractionId: assigned.attractionId,
          });
        }
      }

      const existingWeather = liveWeather[dayIdx];
      return {
        stops: dayStops,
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
  }, [effectiveDays, selectedStops, startDate, liveWeather]);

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
        plan: { days: previewDays },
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

  // ATTRACTIVE INTRO SCREEN FIRST
  if (!showPlanner) {
    const currentTab =
      INTRO_TABS.find((t) => t.id === activeIntroTab) ?? INTRO_TABS[0];

    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-100 via-white to-teal-50 text-slate-900">
        <header className="sticky top-0 z-10 border-b border-white/70 bg-white/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-600 to-teal-500 text-sm font-extrabold text-white shadow-md shadow-sky-200">
                CT
              </div>
              <div>
                <span className="text-lg font-extrabold tracking-tight text-slate-900">
                  ClimaTrip
                </span>
                <p className="text-xs text-slate-500">
                  Weather-Smart Johor Travel Planner
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPlanner(true)}
              className="rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-200 transition hover:scale-[1.02] hover:from-sky-700 hover:to-teal-700"
            >
              Start Planning →
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-6 py-14 sm:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white/90 px-3.5 py-1 text-xs font-semibold text-sky-800 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                ClimaTrip • Johor Trip & Weather Companion
              </span>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
                Smarter Trips When{" "}
                <span className="bg-gradient-to-r from-sky-600 to-teal-600 bg-clip-text text-transparent">
                  Weather Shifts
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                <strong>ClimaTrip</strong> makes trip planning effortless: pick
                your departure date and drag across days on the calendar, check
                detailed weather forecasts, shift outdoor stops to drier hours,
                and keep your checklist ready.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => setShowPlanner(true)}
                  className="rounded-2xl bg-gradient-to-r from-sky-600 to-teal-600 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-sky-200/80 transition hover:scale-[1.02] hover:from-sky-700 hover:to-teal-700"
                >
                  Start Planning Your Trip →
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-white bg-white/90 p-6 shadow-xl shadow-slate-200/70 backdrop-blur">
                <div className="flex flex-wrap gap-2">
                  {INTRO_TABS.map((tab) => {
                    const active = tab.id === activeIntroTab;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveIntroTab(tab.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "bg-slate-900 text-white shadow-2xs"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {tab.badge}
                      </button>
                    );
                  })}
                </div>

                <div
                  className={`mt-5 rounded-2xl bg-gradient-to-r ${currentTab.accent} p-5 text-white shadow-md transition-all`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/85">
                    {currentTab.sampleMetric}
                  </p>
                  <h2 className="mt-1.5 text-xl font-bold">
                    {currentTab.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-white/90">
                    {currentTab.subtitle}
                  </p>
                </div>

                <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/90 p-4 text-xs text-slate-600">
                  {currentTab.sampleDetail}
                </div>

                <button
                  type="button"
                  onClick={() => setShowPlanner(true)}
                  className="mt-5 w-full rounded-2xl border border-sky-200 bg-sky-50 py-3 text-xs font-bold text-sky-800 transition hover:bg-sky-100"
                >
                  Enter Trip Dates & Planner →
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // PLANNER SCREEN
  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50/70 via-slate-50 to-slate-100 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-600 to-teal-500 text-sm font-extrabold text-white shadow-2xs">
                CT
              </span>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                ClimaTrip Planner
              </h1>
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-teal-200">
                {startDate} → {endDate} ({effectiveDays}d)
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setShowPlanner(false)}
                className="font-medium text-sky-700 underline hover:text-sky-900"
              >
                ← Back to ClimaTrip Intro
              </button>{" "}
              • Pick or drag your trip days on the calendar
            </p>
          </div>

          <div className="flex items-center gap-2.5 text-sm">
            {checkingAuth ? (
              <span className="text-slate-500">Checking session...</span>
            ) : user ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowPrefs((v) => !v)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Profile & Alerts
                </button>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  {displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                Signed out
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        {/* Backend Connection Status Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-800">
                Supabase Backend Status:
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  backendStatus.clientReady
                    ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                    : "bg-red-50 text-red-800 ring-1 ring-red-200"
                }`}
              >
                {backendStatus.clientReady
                  ? `Client Connected (${backendStatus.attractionsCount} places)`
                  : "Client Disconnected"}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                Forecast: {backendStatus.forecastDetail}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                AI Explain: {backendStatus.explainDetail}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                loadAttractions(searchQuery);
                handleFetchForecast();
              }}
              className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-800 hover:bg-sky-100"
            >
              Sync Backend Now
            </button>
          </div>
        </section>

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
              onClick={() => setToast(null)}
              className="ml-4 text-xs font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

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
                className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white transition hover:bg-sky-700"
              >
                Save Settings
              </button>
            </form>
          </section>
        )}

        {!user && !checkingAuth && (
          <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              {authMode === "signin"
                ? "Sign In to Sync Trips"
                : "Create Account"}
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
                className="w-full rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 py-2.5 font-semibold text-white shadow-2xs transition hover:from-sky-700 hover:to-teal-700"
              >
                {authMode === "signin" ? "Sign In" : "Sign Up"}
              </button>
            </form>
            <button
              type="button"
              onClick={() =>
                setAuthMode(authMode === "signin" ? "signup" : "signin")
              }
              className="mt-3 text-xs font-medium text-sky-700 underline"
            >
              {authMode === "signin"
                ? "Need an account? Sign up"
                : "Already have an account? Sign in"}
            </button>
          </section>
        )}

        {/* Calendar Start Date + End Date + Drag/Click Day Range Builder */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Trip Calendar & Day Range
              </h2>
              <p className="text-xs text-slate-500">
                Pick departure date and return date—or click/drag across calendar
                days below (Day 1 to Day {MAX_TRIP_DAYS}).
              </p>
            </div>
            <span className="rounded-full bg-sky-50 px-3.5 py-1 text-xs font-bold text-sky-900 ring-1 ring-sky-200">
              {startDate} → {endDate} • {effectiveDays}{" "}
              {effectiveDays === 1 ? "Day" : "Days"}
            </span>
          </div>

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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                max={addDaysIso(startDate, MAX_TRIP_DAYS - 1)}
                onChange={(e) => handleEndDateInputChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {/* Interactive Drag / Click Calendar Strip (Day 1 to Day 7) */}
            <div className="select-none space-y-2 rounded-2xl border border-sky-100 bg-gradient-to-r from-sky-50/70 to-teal-50/60 p-4 sm:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Drag or Click Calendar Days to Set Duration:
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  Selected: <strong>{startDate}</strong> (Day 1) to{" "}
                  <strong>{endDate}</strong> (Day {effectiveDays})
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
                {Array.from({ length: MAX_TRIP_DAYS }, (_, idx) => {
                  const dayNumber = idx + 1;
                  const iso = addDaysIso(startDate, idx);
                  const { weekday, dayNum } = formatShortDay(iso);
                  const inRange = dayNumber <= effectiveDays;
                  const isEdge =
                    dayNumber === 1 || dayNumber === effectiveDays;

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
                      className={`flex flex-col items-center rounded-xl border px-2 py-2.5 text-center transition ${
                        inRange
                          ? isEdge
                            ? "border-sky-600 bg-sky-600 text-white shadow-2xs"
                            : "border-sky-300 bg-sky-100/90 text-sky-950"
                          : "border-slate-200 bg-white text-slate-500 hover:border-sky-200 hover:bg-sky-50/40"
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
                      <span className="mt-0.5 text-xs font-extrabold">
                        {dayNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {dateError && (
              <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 sm:col-span-4">
                {dateError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 sm:col-span-4">
              <button
                type="button"
                onClick={handleFetchForecast}
                disabled={fetchingWeather || Boolean(dateError)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-50"
              >
                {fetchingWeather
                  ? "Fetching Forecast..."
                  : "Fetch Weather Forecast"}
              </button>
              <button
                type="button"
                onClick={handleExplainPlan}
                disabled={explainingPlan}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-50"
              >
                {explainingPlan ? "Explaining..." : "Explain Weather Plan"}
              </button>
              <button
                type="button"
                onClick={handleWeatherShield}
                className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-900 transition hover:bg-teal-100"
              >
                Weather Shield
              </button>
              <button
                type="submit"
                disabled={savingTrip || Boolean(dateError)}
                className="rounded-xl bg-gradient-to-r from-sky-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:from-sky-700 hover:to-teal-700 disabled:opacity-50"
              >
                {savingTrip ? "Saving..." : "Save Itinerary"}
              </button>
            </div>
          </form>

          {shieldNote && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              {shieldNote}
            </p>
          )}

          {aiExplanation && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs leading-relaxed text-sky-950">
              {aiExplanation}
            </div>
          )}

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
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Switch {currency === "MYR" ? "USD" : "MYR"}
              </button>
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Source: {weatherSourceLabel}
            </span>
          </div>

          {/* Detailed Day Cards with Weather Breakdown & Stop Notes */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {previewDays.map((day, idx) => {
              const rainPct = day.weather?.rainChance ?? 0;
              return (
                <div
                  key={idx}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-4 text-xs transition hover:border-sky-200 hover:shadow-xs"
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
                        {day.weather?.minTemp ?? 24}–{day.weather?.maxTemp ?? 32}°C
                      </div>
                      <p className="mt-1 text-slate-500">
                        {day.weather?.summary || rainAdvice(rainPct)}
                      </p>
                    </div>

                    <ul className="mt-3 space-y-2">
                      {day.stops.length === 0 ? (
                        <li className="rounded-xl border border-dashed border-slate-200 bg-white px-3 py-2 text-slate-400">
                          Select places below to add stops
                        </li>
                      ) : (
                        day.stops.map((st, sIdx) => {
                          const place = attractionById.get(st.attractionId);
                          const considerations = parseStringArray(
                            place?.weather_considerations
                          );
                          const slotRain = rainAtHour(st.hour, idx);

                          return (
                            <li
                              key={`${st.attractionId}-${sIdx}`}
                              className="rounded-xl border border-slate-200/80 bg-white p-2.5 text-slate-700"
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
                                  aria-label={`Time for ${
                                    place?.name ?? st.attractionId
                                  }`}
                                  value={st.hour}
                                  onChange={(e) =>
                                    updateStopHour(
                                      st.attractionId,
                                      Number(e.target.value)
                                    )
                                  }
                                  className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800"
                                >
                                  {CANDIDATE_HOURS.map((h) => (
                                    <option key={h} value={h}>
                                      {formatHour(h)}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {considerations.length > 0 && (
                                <p className="mt-1.5 rounded-lg bg-slate-50 px-2 py-1 text-[10px] text-slate-600">
                                  Weather tip: {considerations.join(", ")}
                                </p>
                              )}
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
        </section>

        {/* Detailed Johor Attractions Grid */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Johor Attractions ({filteredAttractions.length})
              </h2>
              <p className="text-xs text-slate-500">
                Click a card to include it in your trip plan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search places..."
                className="rounded-xl border border-slate-300 px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="button"
                onClick={() => loadAttractions(searchQuery)}
                className="rounded-xl bg-slate-900 px-3.5 py-1.5 font-semibold text-white transition hover:bg-slate-800"
              >
                Search
              </button>
              {(["all", "indoor", "outdoor", "mixed"] as const).map((env) => (
                <button
                  key={env}
                  type="button"
                  onClick={() => setEnvFilter(env)}
                  className={`rounded-xl px-2.5 py-1.5 font-semibold capitalize transition ${
                    envFilter === env
                      ? "bg-sky-600 text-white"
                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {env}
                </button>
              ))}
            </div>
          </div>

          {loadingPlaces ? (
            <p className="text-xs text-slate-500">Loading attractions...</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredAttractions.map((place) => {
                const isSelected = selectedIds.includes(place.id);
                const isSaved = savedPlaceIds.includes(place.id);
                const fee = Number(place.entrance_fee) || 0;
                const cats = parseStringArray(place.categories);
                const tips = parseStringArray(place.weather_considerations);

                return (
                  <div
                    key={place.id}
                    onClick={() => toggleAttraction(place.id)}
                    className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-xs transition hover:-translate-y-0.5 hover:shadow-sm ${
                      isSelected
                        ? "border-sky-500 bg-gradient-to-b from-sky-50/90 to-white ring-1 ring-sky-200"
                        : "border-slate-200 bg-white hover:border-sky-200"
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
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            isSaved
                              ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                              : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {isSaved ? "★ Saved" : "Save"}
                        </button>
                      </div>

                      <p className="mt-1 text-[11px] font-medium text-slate-600">
                        {place.address || place.state_or_territory || "Johor"}
                      </p>

                      {place.description && (
                        <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                          {place.description}
                        </p>
                      )}

                      {cats.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {cats.slice(0, 3).map((cat) => (
                            <span
                              key={cat}
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      )}

                      {tips.length > 0 && (
                        <p className="mt-2 rounded-lg bg-amber-50/80 px-2 py-1 text-[10px] text-amber-900">
                          Weather note: {tips.join(", ")}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${envBadgeStyle(
                            place.environment
                          )}`}
                        >
                          {place.environment || "mixed"}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {fee > 0
                            ? `RM ${fee.toFixed(0)}`
                            : place.spending_min || place.spending_max
                            ? `RM ${place.spending_min ?? 0}–${
                                place.spending_max ?? ""
                              }`
                            : "Free / Varies"}
                        </span>
                      </div>

                      {isSelected ? (
                        <span className="rounded-full bg-sky-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          Selected ✓
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400 group-hover:text-sky-600">
                          + Select
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Packing Checklist */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Packing Checklist ({packedCount}/{allPackingItems.length})
            </h2>
            <form
              onSubmit={handleAddCustomPacking}
              className="flex gap-2 text-xs"
            >
              <input
                type="text"
                value={draftItem}
                onChange={(e) => setDraftItem(e.target.value)}
                placeholder="Add item..."
                className="rounded-xl border border-slate-300 px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-3.5 py-1.5 font-semibold text-white transition hover:bg-slate-800"
              >
                Add
              </button>
            </form>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {allPackingItems.map((item) => (
              <label
                key={item}
                className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 transition hover:bg-slate-100"
              >
                <input
                  type="checkbox"
                  checked={Boolean(packing.checked[item])}
                  onChange={() => togglePackItem(item)}
                />
                <span
                  className={
                    packing.checked[item]
                      ? "text-slate-400 line-through"
                      : "font-medium text-slate-800"
                  }
                >
                  {item}
                </span>
              </label>
            ))}
          </div>
        </section>

        {/* Saved Itineraries */}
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
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTripId(isExpanded ? null : trip.id)
                          }
                          className="font-bold text-slate-900 underline"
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
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {isBookmarked ? "Bookmarked" : "Bookmark"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItinerary(trip.id)}
                          className="rounded-lg border border-red-300 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {isExpanded && parsedPlan?.days && (
                      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 sm:grid-cols-3">
                        {parsedPlan.days.map((d, dIdx) => (
                          <div
                            key={dIdx}
                            className="rounded-lg border border-slate-200 bg-white p-2.5"
                          >
                            <div className="font-semibold text-slate-800">
                              Day {dIdx + 1}{" "}
                              {d.weather?.date ? `• ${d.weather.date}` : ""}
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
      </main>
    </div>
  );
}