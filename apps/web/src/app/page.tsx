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

const PACKING_STORAGE_KEY = "@weather-trip/packing";
const USD_RATE = 0.22;
const RAIN_LIKELY = 70;
const CANDIDATE_HOURS = [9, 11, 13, 15, 17];
const MAX_TRIP_DAYS = 7;

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function getInclusiveTripDays(startIso: string, endIso: string): number | null {
  if (!isValidIsoDate(startIso) || !isValidIsoDate(endIso)) return null;
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  const msPerDay = 86_400_000;
  return Math.round((end.getTime() - start.getTime()) / msPerDay) + 1;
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

function addDaysIso(startIso: string, addDays: number): string {
  if (!isValidIsoDate(startIso)) return startIso;
  const base = new Date(`${startIso}T00:00:00`);
  base.setDate(base.getDate() + addDays);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
}

export default function WeatherTripProPage() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Attractions & Saved Places
  const [searchQuery, setSearchQuery] = useState("");
  const [envFilter, setEnvFilter] = useState<"all" | "indoor" | "outdoor" | "mixed">("all");
  const [attractions, setAttractions] = useState<AttractionRow[]>([]);
  const [savedPlaceIds, setSavedPlaceIds] = useState<string[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);

  // Itinerary Builder & Live Forecast / AI Explain
  const [tripTitle, setTripTitle] = useState("Trip: Johor · 2026-12-03 to 2026-12-05");
  const [startDate, setStartDate] = useState("2026-12-03");
  const [endDate, setEndDate] = useState("2026-12-05");
  const [dateError, setDateError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [stopHours, setStopHours] = useState<Record<string, number>>({});
  const [liveWeather, setLiveWeather] = useState<DayWeather[]>([
    { date: "2026-12-03", maxTemp: 32, minTemp: 24, condition: "Showers", rainChance: 80 },
    { date: "2026-12-04", maxTemp: 31, minTemp: 24, condition: "Thunderstorms", rainChance: 90 },
    { date: "2026-12-05", maxTemp: 33, minTemp: 25, condition: "Partly Cloudy", rainChance: 40 },
  ]);
  const [fetchingWeather, setFetchingWeather] = useState(false);
  const [weatherSourceLabel, setWeatherSourceLabel] = useState("Default Johor Forecast");
  const [aiExplanation, setAiExplanation] = useState<string>("");
  const [explainingPlan, setExplainingPlan] = useState(false);

  // PlanTools state
  const [currency, setCurrency] = useState<"MYR" | "USD">("MYR");
  const [shieldNote, setShieldNote] = useState<string | null>(null);
  const [packing, setPacking] = useState<PackingState>({ checked: {}, custom: [] });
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

  function notify(message: string, tone: "info" | "success" | "error" = "info") {
    setToast({ message, tone });
  }

  function validateDateRange(startStr: string, endStr: string): number | null {
    const days = getInclusiveTripDays(startStr, endStr);
    if (days === null) {
      const msg = "Please enter valid Start Date and End Date in YYYY-MM-DD format.";
      setDateError(msg);
      return null;
    }
    if (endStr < startStr || days < 1) {
      const msg = "End Date cannot be earlier than Start Date.";
      setDateError(msg);
      return null;
    }
    if (days > MAX_TRIP_DAYS) {
      const msg = `Selected range is ${days} days. Maximum trip duration is ${MAX_TRIP_DAYS} days (inclusive).`;
      setDateError(msg);
      return null;
    }
    setDateError(null);
    return days;
  }

  useEffect(() => {
    validateDateRange(startDate, endDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  const effectiveDays = useMemo(() => {
    const days = getInclusiveTripDays(startDate, endDate);
    if (days === null || days < 1) return 1;
    return Math.min(MAX_TRIP_DAYS, days);
  }, [startDate, endDate]);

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

  function rainAtHour(hour: number, dayIndex = 0): number {
    const baseRain = liveWeather[dayIndex]?.rainChance ?? liveWeather[0]?.rainChance ?? 65;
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
      .filter((s): s is { attractionId: string; hour: number; place: AttractionRow } =>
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
    return selectedStops.reduce((sum, s) => sum + (Number(s.place.entrance_fee) || 0), 0);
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
      const currentRain = rainAtHour(s.hour, idx % Math.max(1, liveWeather.length));
      if (env !== "outdoor" || currentRain < RAIN_LIKELY) return;

      let bestHour = s.hour;
      let bestRain = currentRain;
      for (const h of CANDIDATE_HOURS) {
        const candidateRain = rainAtHour(h, idx % Math.max(1, liveWeather.length));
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
        `Moved ${moved} outdoor ${moved === 1 ? "stop" : "stops"} to a drier hour.` +
          (stuck > 0 ? ` ${stuck} had no drier slot.` : "")
      );
    }
  }

  const autoPackingItems = useMemo(() => {
    const list = ["Refillable water bottle"];
    if (selectedStops.some((s) => (s.place.environment || "").toLowerCase() === "outdoor")) {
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
    if (allCats.includes("nature") || allCats.includes("adventure") || allCats.includes("wildlife")) {
      list.push("Insect repellent", "Comfortable walking shoes");
    }
    if (allCats.includes("religious") || allCats.includes("culture") || allCats.includes("heritage")) {
      list.push("Modest attire for temples & heritage sites");
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStops, liveWeather]);

  const allPackingItems = useMemo(
    () => Array.from(new Set([...autoPackingItems, ...packing.custom])),
    [autoPackingItems, packing.custom]
  );

  const packedCount = allPackingItems.filter((item) => packing.checked[item]).length;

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
      notify(
        "Supabase client is null. Check NEXT_PUBLIC_SUPABASE_URL and key in apps/web/.env.local.",
        "error"
      );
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

      const { data, error } = await query.order("poi_code", { ascending: true }).limit(85);
      if (error) {
        notify(`Attractions error: ${error.message}`, "error");
        setAttractions([]);
        return;
      }

      const rows = (data ?? []) as AttractionRow[];
      setAttractions(rows);

      if (rows.length > 0 && selectedIds.length === 0) {
        setSelectedIds(rows.slice(0, 3).map((r) => r.id));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load attractions", "error");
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
        if (typeof n.rain_alerts === "boolean") setRainAlertsEnabled(n.rain_alerts);
        else if (typeof n.weather_alerts === "boolean") setRainAlertsEnabled(n.weather_alerts);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load user backend data", "error");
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
    if (!supabase) return;
    const validDays = validateDateRange(startDate, endDate);
    if (!validDays) {
      notify(dateError || "Invalid date range.", "error");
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
          const mapped: DayWeather[] = rawDays.slice(0, validDays).map((d, idx) => {
            const item = d as Record<string, unknown>;
            return {
              date: String(item.date ?? addDaysIso(startDate, idx)),
              maxTemp: Number(item.maxTemp ?? item.max_temp ?? 32),
              minTemp: Number(item.minTemp ?? item.min_temp ?? 24),
              condition: String(item.condition ?? item.summary ?? "Showers"),
              rainChance: Number(item.rainChance ?? item.rain_chance ?? 70),
            };
          });
          setLiveWeather(mapped);
          setWeatherSourceLabel("Edge Function: forecast-cache");
          notify("Fetched Johor forecast via forecast-cache Edge Function!", "success");
          return;
        }
      }

      const { data: cacheRows, error: cacheError } = await supabase
        .from("forecast_cache")
        .select("*")
        .limit(10);

      if (!cacheError && Array.isArray(cacheRows) && cacheRows.length > 0) {
        const mapped: DayWeather[] = Array.from({ length: validDays }, (_, idx) => {
          const row = cacheRows[idx % cacheRows.length] as Record<string, unknown>;
          return {
            date: String(row.forecast_date ?? row.date ?? addDaysIso(startDate, idx)),
            maxTemp: Number(row.max_temp ?? row.maxTemp ?? 32),
            minTemp: Number(row.min_temp ?? row.minTemp ?? 24),
            condition: String(row.condition ?? "Showers"),
            rainChance: Number(row.rain_chance ?? row.rainChance ?? 75),
          };
        });
        setLiveWeather(mapped);
        setWeatherSourceLabel("Table: forecast_cache");
        notify("Loaded forecast from forecast_cache table.", "success");
      } else {
        const generated: DayWeather[] = Array.from({ length: validDays }, (_, idx) => ({
          date: addDaysIso(startDate, idx),
          maxTemp: 32,
          minTemp: 24,
          condition: idx % 2 === 0 ? "Showers" : "Partly Cloudy",
          rainChance: idx % 2 === 0 ? 80 : 45,
        }));
        setLiveWeather(generated);
        setWeatherSourceLabel("Johor Local Forecast");
        notify(
          fnError
            ? `Forecast fallback used (${fnError.message}).`
            : "Updated Johor weather forecast for selected dates.",
          "info"
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Forecast lookup failed", "error");
    } finally {
      setFetchingWeather(false);
    }
  }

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
        const highRainDays = liveWeather.filter((w) => w.rainChance >= 70).length;
        setAiExplanation(
          `Weather Advisory (${highRainDays} high-rain day(s), Comfort ${comfortScore}%): Prioritize indoor or covered Johor stops during afternoon showers, keep outdoor nature/hill stops for drier morning windows, and confirm entrance fees or operating hours before departing.`
        );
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
      notify("Generated plan explanation via explain Edge Function!", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to explain plan", "error");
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
    notify("Bookmarked to saved_places!", "success");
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
    setSavedTripIds((prev) => (prev.includes(tripId) ? prev : [...prev, tripId]));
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
        notify("Sign up complete! Check your email if confirmation is enabled.", "success");
      }
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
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
        for (let slot = 0; slot < 3; slot++) {
          const chosen = selectedStops[(dayIdx * 3 + slot) % selectedStops.length];
          dayStops.push({ hour: chosen.hour, attractionId: chosen.attractionId });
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
    const validDays = validateDateRange(startDate, endDate);
    if (!validDays) {
      notify(dateError || "Invalid start/end date selection.", "error");
      return;
    }
    if (selectedIds.length === 0) {
      notify("Select at least one Johor attraction first.", "error");
      return;
    }

    setSavingTrip(true);
    try {
      const finalTitle =
        tripTitle.trim() || `Trip: Johor · ${startDate} to ${endDate}`;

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
      notify(err instanceof Error ? err.message : "Failed to save itinerary", "error");
    } finally {
      setSavingTrip(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-sm font-bold text-white">
                WT
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                WeatherTrip Johor Studio
              </h1>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                Date Range Ready (Max 7 Days)
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Start Date & End Date (<span className="font-mono">YYYY-MM-DD</span>) · Up to 7 days inclusive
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
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Profile & Alerts
                </button>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                  {displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
                Signed out
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        {toast && (
          <div
            role="alert"
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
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
              className="ml-4 text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {user && showPrefs && (
          <section className="rounded-2xl border border-sky-200 bg-sky-50/50 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">
              Profile & Notification Settings
            </h2>
            <form onSubmit={handleSavePreferences} className="mt-3 flex flex-wrap items-center gap-4 text-xs">
              <input
                type="text"
                placeholder="Display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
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
                className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700"
              >
                Save Settings
              </button>
            </form>
          </section>
        )}

        {!user && !checkingAuth && (
          <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">
              {authMode === "signin" ? "Sign In to Sync Trips" : "Create Account"}
            </h2>
            <form onSubmit={handleAuth} className="mt-4 space-y-3 text-sm">
              <input
                type="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="password"
                required
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-sky-600 py-2 font-semibold text-white hover:bg-sky-700"
              >
                {authMode === "signin" ? "Sign In" : "Sign Up"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => setAuthMode(authMode === "signin" ? "signup" : "signin")}
              className="mt-3 text-xs text-sky-700 underline"
            >
              {authMode === "signin" ? "Need an account? Sign up" : "Already have an account? Sign in"}
            </button>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Trip Dates & Itinerary Builder
            </h2>
            <span className="text-xs text-slate-500">
              Selected duration: <strong>{effectiveDays}</strong> day(s) · Source: {weatherSourceLabel}
            </span>
          </div>

          <form onSubmit={handleSaveItinerary} className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Trip Title</label>
              <input
                type="text"
                value={tripTitle}
                onChange={(e) => setTripTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {dateError && (
              <div className="sm:col-span-4 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {dateError}
              </div>
            )}

            <div className="sm:col-span-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleFetchForecast}
                disabled={fetchingWeather || Boolean(dateError)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
              >
                {fetchingWeather ? "Fetching Forecast..." : "Fetch Weather Forecast"}
              </button>

              <button
                type="button"
                onClick={handleExplainPlan}
                disabled={explainingPlan}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
              >
                {explainingPlan ? "Explaining..." : "Explain Weather Plan"}
              </button>

              <button
                type="button"
                onClick={handleWeatherShield}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                Weather Shield
              </button>

              <button
                type="submit"
                disabled={savingTrip || Boolean(dateError)}
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {savingTrip ? "Saving..." : "Save Itinerary"}
              </button>
            </div>
          </form>

          {shieldNote && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{shieldNote}</p>
          )}

          {aiExplanation && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950">
              {aiExplanation}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>Comfort Score: <strong>{comfortScore}%</strong></span>
            <span>Selected Stops: <strong>{selectedStops.length}</strong></span>
            <span>
              Est. Entrance Fees: <strong>{formattedBudget}</strong>
            </span>
            <button
              type="button"
              onClick={() => setCurrency(currency === "MYR" ? "USD" : "MYR")}
              className="rounded border border-slate-300 px-2 py-0.5 text-xs"
            >
              Switch {currency === "MYR" ? "USD" : "MYR"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {previewDays.map((day, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="font-semibold text-slate-900">
                  Day {idx + 1} · {day.weather?.date}
                </div>
                <div className="mt-0.5 text-slate-600">
                  {day.weather?.condition} · {day.weather?.minTemp}–{day.weather?.maxTemp}°C · Rain {day.weather?.rainChance}%
                </div>
                <ul className="mt-2 space-y-1">
                  {day.stops.map((st, sIdx) => {
                    const place = attractionById.get(st.attractionId);
                    return (
                      <li key={sIdx} className="text-slate-700">
                        {formatHour(st.hour)} — {place?.name ?? st.attractionId}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Johor Attractions ({filteredAttractions.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search places..."
                className="rounded-xl border border-slate-300 px-3 py-1.5"
              />
              <button
                type="button"
                onClick={() => loadAttractions(searchQuery)}
                className="rounded-xl bg-slate-800 px-3 py-1.5 font-medium text-white"
              >
                Search
              </button>
              {(["all", "indoor", "outdoor", "mixed"] as const).map((env) => (
                <button
                  key={env}
                  type="button"
                  onClick={() => setEnvFilter(env)}
                  className={`rounded-xl px-2.5 py-1.5 font-medium ${
                    envFilter === env
                      ? "bg-sky-600 text-white"
                      : "border border-slate-300 text-slate-700"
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredAttractions.map((place) => {
                const isSelected = selectedIds.includes(place.id);
                const isSaved = savedPlaceIds.includes(place.id);
                return (
                  <div
                    key={place.id}
                    onClick={() => toggleAttraction(place.id)}
                    className={`cursor-pointer rounded-xl border p-3 text-xs transition ${
                      isSelected
                        ? "border-sky-500 bg-sky-50/60"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-slate-900">{place.name}</span>
                      <button
                        type="button"
                        onClick={(e) => handleToggleSavePlace(e, place.id)}
                        className="rounded border border-slate-300 px-2 py-0.5 text-[11px]"
                      >
                        {isSaved ? "Saved" : "Save"}
                      </button>
                    </div>
                    <p className="mt-1 text-slate-500">{place.address || place.environment || "Johor"}</p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Packing Checklist ({packedCount}/{allPackingItems.length})
            </h2>
            <form onSubmit={handleAddCustomPacking} className="flex gap-2 text-xs">
              <input
                type="text"
                value={draftItem}
                onChange={(e) => setDraftItem(e.target.value)}
                placeholder="Add item..."
                className="rounded-xl border border-slate-300 px-3 py-1.5"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-800 px-3 py-1.5 font-medium text-white"
              >
                Add
              </button>
            </form>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {allPackingItems.map((item) => (
              <label
                key={item}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5"
              >
                <input
                  type="checkbox"
                  checked={Boolean(packing.checked[item])}
                  onChange={() => togglePackItem(item)}
                />
                <span className={packing.checked[item] ? "line-through text-slate-400" : ""}>
                  {item}
                </span>
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Saved Itineraries ({itineraries.length})
          </h2>
          {loadingTrips ? (
            <p className="text-xs text-slate-500">Loading itineraries...</p>
          ) : itineraries.length === 0 ? (
            <p className="text-xs text-slate-500">No saved trips yet.</p>
          ) : (
            <div className="space-y-2">
              {itineraries.map((trip) => {
                const isBookmarked = savedTripIds.includes(trip.id);
                return (
                  <div
                    key={trip.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTripId(expandedTripId === trip.id ? null : trip.id)
                        }
                        className="font-semibold text-slate-900 underline"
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
                        className="rounded border border-slate-300 px-2.5 py-1"
                      >
                        {isBookmarked ? "Bookmarked" : "Bookmark"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItinerary(trip.id)}
                        className="rounded border border-red-300 px-2.5 py-1 text-red-700"
                      >
                        Delete
                      </button>
                    </div>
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