"use client";

import { useState, useEffect } from "react";
import { generateWeatherTrip, TripPlan } from "@/lib/weatherTrip";

type ActivityItem = {
  time: string;
  type: "Outdoor" | "Indoor";
  title: string;
  tip: string;
};

type SavedTrip = {
  id: string;
  savedAt: string;
  style: string;
  plan: TripPlan;
};

const FEATURED_CITIES = [
  {
    name: "Tokyo",
    code: "TYO",
    country: "Japan",
    vibe: "Neon & Shrines",
    image:
      "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1400&q=80",
  },
  {
    name: "Penang",
    code: "PEN",
    country: "Malaysia",
    vibe: "Heritage & Street Food",
    image:
      "https://images.unsplash.com/photo-1596422846543-75c6fc197f07?auto=format&fit=crop&w=1400&q=80",
  },
  {
    name: "Seoul",
    code: "ICN",
    country: "South Korea",
    vibe: "Palaces & Cafes",
    image:
      "https://images.unsplash.com/photo-1538485399081-7191377e8241?auto=format&fit=crop&w=1400&q=80",
  },
  {
    name: "Bali",
    code: "DPS",
    country: "Indonesia",
    vibe: "Cliffs & Temples",
    image:
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1400&q=80",
  },
  {
    name: "London",
    code: "LHR",
    country: "United Kingdom",
    vibe: "Museums & Royal Parks",
    image:
      "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=1400&q=80",
  },
];

const TRAVEL_STYLES = [
  { label: "Balanced", icon: "🧭", multiplier: 1.0 },
  { label: "Adventure", icon: "🏔️", multiplier: 1.25 },
  { label: "Foodie", icon: "🍜", multiplier: 1.1 },
  { label: "Culture", icon: "🏛️", multiplier: 0.95 },
  { label: "Luxury", icon: "🥂", multiplier: 1.85 },
];

function getCityBackdrop(cityName: string): string {
  const lower = cityName.toLowerCase();
  const found = FEATURED_CITIES.find((c) => lower.includes(c.name.toLowerCase()));
  if (found) return found.image;
  if (lower.includes("kuala lumpur") || lower.includes("kl")) {
    return "https://images.unsplash.com/photo-1596422846543-75c6fc197f07?auto=format&fit=crop&w=1600&q=80";
  }
  if (lower.includes("paris")) {
    return "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1600&q=80";
  }
  if (lower.includes("singapore")) {
    return "https://images.unsplash.com/photo-1525625293386-3f8f99389edd?auto=format&fit=crop&w=1600&q=80";
  }
  return "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1600&q=80";
}

function getWeatherBadge(condition: string, rainChance: number) {
  const lower = condition.toLowerCase();
  if (rainChance >= 60 || lower.includes("rain") || lower.includes("storm") || lower.includes("drizzle")) {
    return { emoji: "🌧️", label: "Rainy", accent: "from-sky-500/30 via-blue-900/40 to-slate-950" };
  }
  if (lower.includes("cloud") || lower.includes("overcast") || lower.includes("fog")) {
    return { emoji: "⛅", label: "Cloudy", accent: "from-indigo-500/25 via-slate-800/40 to-slate-950" };
  }
  return { emoji: "☀️", label: "Clear", accent: "from-amber-400/25 via-orange-900/30 to-slate-950" };
}

export default function Home() {
  const [destination, setDestination] = useState("");
  const [daysCount, setDaysCount] = useState(3);
  const [travelStyle, setTravelStyle] = useState("Balanced");
  const [currency, setCurrency] = useState<"MYR" | "USD">("MYR");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tripPlan, setTripPlan] = useState<TripPlan | null>(null);
  const [comparePlan, setComparePlan] = useState<TripPlan | null>(null);
  const [compareCity, setCompareCity] = useState("Tokyo");
  const [comparing, setComparing] = useState(false);

  // Interactive Views
  const [activeTab, setActiveTab] = useState<"itinerary" | "boarding" | "map" | "compare">("itinerary");
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | "all">("all");
  const [checkedPacking, setCheckedPacking] = useState<Record<string, boolean>>({});
  const [customPackingItems, setCustomPackingItems] = useState<string[]>([]);
  const [newPackingInput, setNewPackingInput] = useState("");
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [toastMsg, setToastMsg] = useState("");
  const [liveTime, setLiveTime] = useState("");

  // Add Activity Form
  const [addingDayIdx, setAddingDayIdx] = useState<number | null>(null);
  const [newActTime, setNewActTime] = useState("Afternoon");
  const [newActType, setNewActType] = useState<"Outdoor" | "Indoor">("Outdoor");
  const [newActTitle, setNewActTitle] = useState("");
  const [newActTip, setNewActTip] = useState("");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 2800);
  };

  useEffect(() => {
    const updateClock = () => {
      setLiveTime(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("weathertrip_cockpit_v1");
      if (raw) setSavedTrips(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, []);

  const fetchTrip = async (cityToSearch: string) => {
    if (!cityToSearch.trim()) return;
    setLoading(true);
    setError("");
    setSelectedDayIndex("all");
    setCheckedPacking({});
    setCustomPackingItems([]);

    try {
      const plan = await generateWeatherTrip(cityToSearch.trim(), daysCount);
      setTripPlan(plan);
      setActiveTab("itinerary");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load trip plan.");
      setTripPlan(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetchTrip(destination);
  };

  const handleRunCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compareCity.trim()) return;
    setComparing(true);
    try {
      const plan = await generateWeatherTrip(compareCity.trim(), daysCount);
      setComparePlan(plan);
    } catch {
      showToast("Could not load comparison city.");
    } finally {
      setComparing(false);
    }
  };

  const handleAutoOptimizeRain = () => {
    if (!tripPlan) return;
    let swappedCount = 0;
    const updatedDays = tripPlan.days.map((day) => {
      if (day.rainChance < 45) return day;
      return {
        ...day,
        activities: day.activities.map((act): ActivityItem => {
          if (act.type === "Outdoor") {
            swappedCount++;
            return {
              ...act,
              type: "Indoor",
              title: `Sheltered Alt: ${act.title}`,
              tip: `Auto-switched indoors for ${day.rainChance}% precipitation risk.`,
            };
          }
          return act;
        }),
      };
    });

    setTripPlan({ ...tripPlan, days: updatedDays });
    showToast(
      swappedCount > 0
        ? `☔ Protected ${swappedCount} outdoor activities from rain!`
        : "☀️ All activities already match the forecast!"
    );
  };

  const handleAddActivity = (dayIdx: number, e: React.FormEvent) => {
    e.preventDefault();
    if (!tripPlan || !newActTitle.trim()) return;

    const updatedDays = tripPlan.days.map((day, idx) => {
      if (idx !== dayIdx) return day;
      const newActivity: ActivityItem = {
        time: newActTime,
        type: newActType,
        title: newActTitle.trim(),
        tip: newActTip.trim() || `Custom ${travelStyle.toLowerCase()} stop`,
      };
      return { ...day, activities: [...day.activities, newActivity] };
    });

    setTripPlan({ ...tripPlan, days: updatedDays });
    setNewActTitle("");
    setNewActTip("");
    setAddingDayIdx(null);
    showToast("✨ Added to your itinerary");
  };

  const handleDeleteActivity = (dayIdx: number, actIdx: number) => {
    if (!tripPlan) return;
    const updatedDays = tripPlan.days.map((day, idx) => {
      if (idx !== dayIdx) return day;
      return {
        ...day,
        activities: day.activities.filter((_, i) => i !== actIdx),
      };
    });
    setTripPlan({ ...tripPlan, days: updatedDays });
  };

  const handleToggleActivityType = (dayIdx: number, actIdx: number) => {
    if (!tripPlan) return;
    const updatedDays = tripPlan.days.map((day, idx) => {
      if (idx !== dayIdx) return day;
      return {
        ...day,
        activities: day.activities.map((act, i): ActivityItem =>
          i === actIdx
            ? { ...act, type: act.type === "Outdoor" ? "Indoor" : "Outdoor" }
            : act
        ),
      };
    });
    setTripPlan({ ...tripPlan, days: updatedDays });
  };

  const handleSaveTrip = () => {
    if (!tripPlan) return;
    const entry: SavedTrip = {
      id: `${tripPlan.city}-${Date.now()}`,
      savedAt: new Date().toLocaleDateString(),
      style: travelStyle,
      plan: tripPlan,
    };
    const next = [entry, ...savedTrips.slice(0, 4)];
    setSavedTrips(next);
    try {
      localStorage.setItem("weathertrip_cockpit_v1", JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast(`★ Saved ${tripPlan.city} Boarding Pass!`);
  };

  // Weather & Trip Metrics
  const primaryDay = tripPlan ? tripPlan.days[0] : null;
  const weatherTheme = primaryDay
    ? getWeatherBadge(primaryDay.condition, primaryDay.rainChance)
    : { emoji: "🌤️", label: "Ready", accent: "from-sky-500/20 via-indigo-950/40 to-slate-950" };

  const isRaining = primaryDay
    ? primaryDay.rainChance >= 55 || primaryDay.condition.toLowerCase().includes("rain")
    : false;

  const allPackingItems = tripPlan
    ? Array.from(
        new Set([...tripPlan.days.flatMap((d) => d.packingTips), ...customPackingItems])
      )
    : [];
  const packedCount = allPackingItems.filter((item) => checkedPacking[item]).length;
  const packingProgress =
    allPackingItems.length > 0
      ? Math.round((packedCount / allPackingItems.length) * 100)
      : 0;

  const styleObj = TRAVEL_STYLES.find((s) => s.label === travelStyle) || TRAVEL_STYLES[0];
  const rate = currency === "MYR" ? 1 : 0.22;
  const totalActivities = tripPlan
    ? tripPlan.days.reduce((sum, d) => sum + d.activities.length, 0)
    : 0;
  const estimatedBudget = Math.round(totalActivities * 55 * styleObj.multiplier * rate);

  const avgSuitability = tripPlan
    ? Math.round(
        tripPlan.days.reduce((sum, d) => sum + d.suitabilityScore, 0) /
          tripPlan.days.length
      )
    : 0;

  const visibleDays =
    tripPlan && selectedDayIndex !== "all"
      ? [{ day: tripPlan.days[selectedDayIndex], idx: selectedDayIndex }]
      : tripPlan
      ? tripPlan.days.map((day, idx) => ({ day, idx }))
      : [];

  const cityCode = tripPlan
    ? tripPlan.city.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "TRP"
    : "WTP";

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#060913] text-slate-100 selection:bg-sky-400 selection:text-slate-950">
      {/* Custom Keyframe Animations */}
      <style>{`
        @keyframes rainFall {
          0% { transform: translateY(-100px) rotate(12deg); opacity: 0; }
          40% { opacity: 0.45; }
          100% { transform: translateY(100vh) rotate(12deg); opacity: 0; }
        }
        @keyframes floatSlow {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
        .rain-drop {
          animation: rainFall 1.3s linear infinite;
        }
        .float-badge {
          animation: floatSlow 3.5s ease-in-out infinite;
        }
      `}</style>

      {/* Dynamic Weather-Synced Background Gradient */}
      <div
        className={`pointer-events-none fixed inset-0 bg-gradient-to-b ${weatherTheme.accent} transition-all duration-1000`}
      />

      {/* Animated Rain Overlay when Destination has Rain */}
      {isRaining && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {[8, 18, 29, 41, 53, 64, 76, 88, 94].map((leftPos, idx) => (
            <span
              key={idx}
              style={{
                left: `${leftPos}%`,
                animationDelay: `${idx * 0.18}s`,
                animationDuration: `${1.1 + (idx % 3) * 0.25}s`,
              }}
              className="rain-drop absolute top-0 h-16 w-[1.5px] bg-gradient-to-b from-transparent via-sky-300/60 to-transparent"
            />
          ))}
        </div>
      )}

      {/* Floating Toast */}
      {toastMsg && (
        <div className="fixed right-6 bottom-6 z-50 flex items-center gap-2.5 rounded-2xl border border-sky-400/40 bg-slate-900/90 px-5 py-3 text-xs font-bold text-sky-200 shadow-2xl backdrop-blur-2xl">
          <span className="h-2 w-2 animate-ping rounded-full bg-sky-400" />
          {toastMsg}
        </div>
      )}

      {/* Frosted Glass Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060913]/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <button
            onClick={() => setTripPlan(null)}
            className="flex items-center gap-3 text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 via-cyan-300 to-indigo-500 text-sm font-black text-slate-950 shadow-lg shadow-sky-500/30">
              WT
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black tracking-tight text-white">
                  Weather<span className="text-sky-400">Trip</span>
                </span>
                <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-sky-300">
                  LIVE SKY ENGINE
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Atmospheric Travel Cockpit · {liveTime || "Live"}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-3">
            {savedTrips.length > 0 && (
              <div className="hidden items-center gap-2 md:flex">
                <span className="text-xs text-slate-400">Passes:</span>
                {savedTrips.slice(0, 2).map((st) => (
                  <button
                    key={st.id}
                    onClick={() => {
                      setTripPlan(st.plan);
                      setTravelStyle(st.style);
                      setSelectedDayIndex("all");
                    }}
                    className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-xs font-semibold text-slate-200 transition hover:border-sky-400/50 hover:bg-sky-400/15"
                  >
                    ✈️ {st.plan.city} ({st.plan.days.length}d)
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => setCurrency((c) => (c === "MYR" ? "USD" : "MYR"))}
              className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/15"
            >
              {currency === "MYR" ? "🇲🇾 MYR" : "🇺🇸 USD"}
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-20 mx-auto max-w-7xl px-6 pt-6 pb-24">
        {/* IMMERSIVE SCENIC HERO + FLOATING APPLE WEATHER WIDGET */}
        <section className="relative overflow-hidden rounded-[2.25rem] border border-white/15 shadow-2xl">
          <img
            src={tripPlan ? getCityBackdrop(tripPlan.city) : FEATURED_CITIES[0].image}
            alt="Destination Atmosphere"
            className="h-[510px] w-full object-cover object-center transition-all duration-1000 sm:h-[490px]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/70 to-[#060913]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-transparent to-black/30" />

          <div className="absolute inset-0 flex flex-col justify-between p-7 sm:p-11">
            {/* Top Bar: Travel Vibe Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-1.5 text-xs font-semibold text-sky-200 backdrop-blur-xl">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                Open-Meteo Real-Time Satellite Telemetry
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TRAVEL_STYLES.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setTravelStyle(s.label)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold backdrop-blur-xl transition ${
                      travelStyle === s.label
                        ? "bg-sky-400 text-slate-950 shadow-lg shadow-sky-400/30"
                        : "border border-white/15 bg-black/40 text-slate-200 hover:bg-white/15"
                    }`}
                  >
                    {s.icon} {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Middle Split: Headline + Floating Apple-Style Weather Card */}
            <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
                  {tripPlan ? (
                    <>
                      {tripPlan.city},{" "}
                      <span className="bg-gradient-to-r from-sky-300 to-cyan-200 bg-clip-text text-transparent">
                        {tripPlan.country}
                      </span>
                    </>
                  ) : (
                    <>
                      Travel synced to the{" "}
                      <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-indigo-300 bg-clip-text text-transparent">
                        living sky.
                      </span>
                    </>
                  )}
                </h1>
                <p className="mt-2.5 max-w-xl text-sm text-slate-300 sm:text-base">
                  {tripPlan
                    ? `${tripPlan.days.length}-day adaptive route · ${avgSuitability}% atmospheric comfort · Auto-balanced indoor & outdoor stops.`
                    : "Enter any city on Earth to unlock a weather-reactive itinerary, live boarding pass, and smart packing cockpit."}
                </p>
              </div>

              {/* Floating Frosted Apple Weather Widget */}
              {tripPlan && primaryDay && (
                <div className="float-badge hidden rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-2xl lg:col-span-4 lg:block">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-widest text-sky-300">
                        Day 1 Forecast
                      </p>
                      <p className="mt-0.5 text-3xl font-black text-white">
                        {primaryDay.maxTemp}°C
                      </p>
                      <p className="text-xs text-slate-200">
                        {primaryDay.condition} · Low {primaryDay.minTemp}°C
                      </p>
                    </div>
                    <div className="text-5xl">{weatherTheme.emoji}</div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2.5 text-xs text-slate-200">
                    <span>☔ Rain: {primaryDay.rainChance}%</span>
                    <span className="font-bold text-emerald-300">
                      {primaryDay.suitabilityScore}% Fit
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Glass Search Bar */}
            <form
              onSubmit={handleSearch}
              className="grid grid-cols-1 gap-2.5 rounded-2xl border border-white/20 bg-slate-950/80 p-2.5 backdrop-blur-2xl sm:grid-cols-12"
            >
              <div className="px-3 py-1 sm:col-span-6">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-sky-400">
                  Destination City
                </label>
                <input
                  type="text"
                  placeholder="Where are you flying? (e.g., Tokyo, Penang, London)"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full bg-transparent text-sm font-semibold text-white placeholder-slate-500 outline-none"
                  required
                />
              </div>

              <div className="border-t border-white/10 px-3 py-1 sm:col-span-3 sm:border-t-0 sm:border-l">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-sky-400">
                  Trip Length
                </label>
                <select
                  value={daysCount}
                  onChange={(e) => setDaysCount(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-semibold text-white outline-none"
                >
                  <option value={1} className="bg-slate-900">1 Day Quick Escape</option>
                  <option value={3} className="bg-slate-900">3 Days City Break</option>
                  <option value={5} className="bg-slate-900">5 Days Adventure</option>
                  <option value={7} className="bg-slate-900">7 Days Grand Tour</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="h-full w-full rounded-xl bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400 px-6 py-3 text-sm font-black text-slate-950 shadow-lg shadow-sky-500/25 transition hover:brightness-110 disabled:opacity-50"
                >
                  {loading ? "Syncing Sky..." : "Generate Trip ✈️"}
                </button>
              </div>
            </form>
          </div>
        </section>

        {error && (
          <div className="mt-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-center text-sm font-semibold text-rose-300">
            {error}
          </div>
        )}

        {/* DISCOVERY CARDS (Before Search) */}
        {!tripPlan && (
          <section className="mt-12">
            <div className="flex items-end justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
                  Instant Launchpad
                </span>
                <h2 className="mt-1 text-2xl font-black text-white">
                  Tap a destination to preview its live sky & itinerary
                </h2>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
              {FEATURED_CITIES.map((city) => (
                <button
                  key={city.name}
                  type="button"
                  onClick={() => {
                    setDestination(city.name);
                    fetchTrip(city.name);
                  }}
                  className="group relative h-80 overflow-hidden rounded-3xl border border-white/15 text-left shadow-xl transition duration-300 hover:-translate-y-2 hover:border-sky-400/60"
                >
                  <img
                    src={city.image}
                    alt={city.name}
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-[#060913]/30 to-transparent" />
                  <span className="absolute top-4 left-4 rounded-full border border-white/20 bg-black/50 px-3 py-1 text-[11px] font-black tracking-wider text-sky-300 backdrop-blur-md">
                    {city.code}
                  </span>
                  <div className="absolute right-4 bottom-5 left-4">
                    <p className="text-xs font-semibold text-sky-300">{city.country}</p>
                    <h3 className="text-2xl font-black text-white">{city.name}</h3>
                    <p className="mt-1 text-xs text-slate-300">{city.vibe}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* MAIN TRIP COCKPIT (After Search) */}
        {tripPlan && (
          <div className="mt-9 space-y-8">
            {/* 4 Glass Telemetry Widgets */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Atmospheric Fit
                </span>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-black text-emerald-400">
                    {avgSuitability}%
                  </span>
                  <span className="text-xs text-emerald-300">Comfort Score</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Across {tripPlan.days.length} forecast days
                </p>
              </div>

              <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Estimated Budget
                </span>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-black text-sky-400">
                    {currency === "MYR" ? "RM" : "$"}
                    {estimatedBudget}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {travelStyle} mode · {totalActivities} stops
                </p>
              </div>

              <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Multi-Day Temp Curve
                </span>
                <svg viewBox="0 0 140 36" className="mt-2 h-9 w-full overflow-visible">
                  <polyline
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={tripPlan.days
                      .map((d, i) => {
                        const x =
                          tripPlan.days.length === 1
                            ? 70
                            : (i / (tripPlan.days.length - 1)) * 130 + 5;
                        const y = 32 - Math.min(Math.max((d.maxTemp - 10) * 1.1, 4), 28);
                        return `${x},${y}`;
                      })
                      .join(" ")}
                  />
                </svg>
                <p className="mt-1 text-xs text-slate-400">
                  Peak {Math.max(...tripPlan.days.map((d) => d.maxTemp))}°C
                </p>
              </div>

              <button
                onClick={handleAutoOptimizeRain}
                className="flex flex-col justify-between rounded-3xl border border-amber-400/30 bg-gradient-to-br from-amber-500/20 to-orange-500/10 p-5 text-left transition hover:border-amber-400/60"
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  One-Click Weather Shield
                </span>
                <span className="mt-1.5 text-base font-black text-white">
                  ☔ Auto-Adapt Rainy Days
                </span>
                <span className="mt-1 text-xs text-amber-200/80">
                  Switch wet outdoor plans indoors
                </span>
              </button>
            </div>

            {/* Cockpit Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setActiveTab("itinerary")}
                  className={`rounded-full px-5 py-2.5 text-xs font-extrabold transition ${
                    activeTab === "itinerary"
                      ? "bg-sky-400 text-slate-950 shadow-lg shadow-sky-400/25"
                      : "bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  🗓️ Smart Timeline
                </button>
                <button
                  onClick={() => setActiveTab("boarding")}
                  className={`rounded-full px-5 py-2.5 text-xs font-extrabold transition ${
                    activeTab === "boarding"
                      ? "bg-sky-400 text-slate-950 shadow-lg shadow-sky-400/25"
                      : "bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  🎫 Digital Boarding Pass
                </button>
                <button
                  onClick={() => setActiveTab("map")}
                  className={`rounded-full px-5 py-2.5 text-xs font-extrabold transition ${
                    activeTab === "map"
                      ? "bg-sky-400 text-slate-950 shadow-lg shadow-sky-400/25"
                      : "bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  🗺️ Live City Map
                </button>
                <button
                  onClick={() => setActiveTab("compare")}
                  className={`rounded-full px-5 py-2.5 text-xs font-extrabold transition ${
                    activeTab === "compare"
                      ? "bg-sky-400 text-slate-950 shadow-lg shadow-sky-400/25"
                      : "bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  ⚔️ City Showdown
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveTrip}
                  className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/15"
                >
                  ★ Save Pass
                </button>
                <button
                  onClick={() => window.print()}
                  className="rounded-full bg-white px-4 py-2 text-xs font-black text-slate-950 hover:bg-slate-200"
                >
                  Export PDF
                </button>
              </div>
            </div>

            {/* TAB 1: SMART TIMELINE + PACKING */}
            {activeTab === "itinerary" && (
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-8">
                  {/* Day Selector Pills */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setSelectedDayIndex("all")}
                      className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                        selectedDayIndex === "all"
                          ? "bg-white text-slate-950"
                          : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      All {tripPlan.days.length} Days
                    </button>
                    {tripPlan.days.map((day, idx) => (
                      <button
                        key={day.date}
                        onClick={() => setSelectedDayIndex(idx)}
                        className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                          selectedDayIndex === idx
                            ? "bg-white text-slate-950"
                            : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                        }`}
                      >
                        Day {idx + 1} · {day.maxTemp}°C
                      </button>
                    ))}
                  </div>

                  {/* Day Cards */}
                  {visibleDays.map(({ day, idx }) => {
                    const badge = getWeatherBadge(day.condition, day.rainChance);
                    return (
                      <div
                        key={day.date}
                        className="rounded-3xl border border-white/15 bg-white/[0.04] p-7 backdrop-blur-2xl"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
                          <div className="flex items-center gap-3.5">
                            <span className="text-4xl">{badge.emoji}</span>
                            <div>
                              <span className="text-xs font-extrabold uppercase tracking-widest text-sky-400">
                                Day {idx + 1} · {day.date}
                              </span>
                              <h3 className="mt-0.5 text-xl font-black text-white">
                                {day.condition} ({day.minTemp}°C – {day.maxTemp}°C)
                              </h3>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1 text-xs font-bold text-sky-300">
                              ☔ {day.rainChance}%
                            </span>
                            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-300">
                              {day.suitabilityScore}% Match
                            </span>
                          </div>
                        </div>

                        {/* Visual Timeline Nodes */}
                        <div className="relative mt-6 space-y-4 pl-6 before:absolute before:top-2 before:bottom-2 before:left-2 before:w-[2px] before:bg-gradient-to-b before:from-sky-400 before:via-indigo-400 before:to-transparent">
                          {day.activities.map((act, i) => (
                            <div
                              key={i}
                              className="relative flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/75 p-4 transition hover:border-sky-400/50 sm:flex-row sm:items-center"
                            >
                              {/* Timeline Dot */}
                              <span className="absolute top-6 -left-[21px] h-3 w-3 rounded-full border-2 border-slate-950 bg-sky-400 shadow-sm shadow-sky-400" />

                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                                    {act.time}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleActivityType(idx, i)}
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                                      act.type === "Outdoor"
                                        ? "bg-amber-400/20 text-amber-300 hover:bg-amber-400/30"
                                        : "bg-indigo-400/20 text-indigo-300 hover:bg-indigo-400/30"
                                    }`}
                                  >
                                    {act.type} ⇄
                                  </button>
                                </div>
                                <p className="text-base font-bold text-white">
                                  {act.title}
                                </p>
                                <p className="text-xs text-slate-400">{act.tip}</p>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleDeleteActivity(idx, i)}
                                className="self-end rounded-full px-3 py-1 text-xs font-semibold text-slate-500 transition hover:bg-rose-500/20 hover:text-rose-300 sm:self-center"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>

                        {/* Add Activity Form */}
                        {addingDayIdx === idx ? (
                          <form
                            onSubmit={(e) => handleAddActivity(idx, e)}
                            className="mt-5 space-y-3 rounded-2xl border border-sky-400/30 bg-sky-950/30 p-4"
                          >
                            <div className="text-xs font-bold text-sky-300">
                              Add Custom Stop to Day {idx + 1}
                            </div>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <select
                                value={newActTime}
                                onChange={(e) => setNewActTime(e.target.value)}
                                className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white"
                              >
                                <option value="Morning">Morning</option>
                                <option value="Afternoon">Afternoon</option>
                                <option value="Evening">Evening</option>
                              </select>
                              <select
                                value={newActType}
                                onChange={(e) =>
                                  setNewActType(e.target.value as "Outdoor" | "Indoor")
                                }
                                className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white"
                              >
                                <option value="Outdoor">Outdoor</option>
                                <option value="Indoor">Indoor</option>
                              </select>
                              <input
                                type="text"
                                placeholder="Place or activity..."
                                value={newActTitle}
                                onChange={(e) => setNewActTitle(e.target.value)}
                                className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white"
                                required
                              />
                            </div>
                            <input
                              type="text"
                              placeholder="Optional weather tip or note..."
                              value={newActTip}
                              onChange={(e) => setNewActTip(e.target.value)}
                              className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setAddingDayIdx(null)}
                                className="rounded-full px-4 py-1.5 text-xs font-semibold text-slate-400"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="rounded-full bg-sky-400 px-5 py-1.5 text-xs font-black text-slate-950"
                              >
                                Save Stop
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAddingDayIdx(idx)}
                            className="mt-5 w-full rounded-2xl border border-dashed border-white/20 py-3 text-xs font-bold text-slate-300 transition hover:border-sky-400/60 hover:text-sky-300"
                          >
                            + Add Custom Experience
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Right Sidebar: Smart Packing Checklist */}
                <aside className="lg:col-span-4">
                  <div className="sticky top-24 rounded-3xl border border-white/15 bg-white/[0.04] p-6 backdrop-blur-2xl">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-black text-white">
                        Smart Packing Gear
                      </h3>
                      <span className="rounded-full bg-sky-400/20 px-3 py-0.5 text-xs font-bold text-sky-300">
                        {packedCount}/{allPackingItems.length}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Auto-curated for {tripPlan.city}'s live forecast.
                    </p>

                    <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all"
                        style={{ width: `${packingProgress}%` }}
                      />
                    </div>

                    <div className="mt-5 max-h-80 space-y-2 overflow-y-auto pr-1">
                      {allPackingItems.map((item) => {
                        const isChecked = !!checkedPacking[item];
                        return (
                          <label
                            key={item}
                            className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-xs font-semibold transition ${
                              isChecked
                                ? "border-emerald-500/30 bg-emerald-500/10 text-slate-500 line-through"
                                : "border-white/10 bg-slate-900/70 text-slate-200 hover:border-sky-400/40"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setCheckedPacking((prev) => ({
                                  ...prev,
                                  [item]: !prev[item],
                                }))
                              }
                              className="h-4 w-4 rounded accent-sky-400"
                            />
                            <span>{item}</span>
                          </label>
                        );
                      })}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = newPackingInput.trim();
                        if (!trimmed || allPackingItems.includes(trimmed)) return;
                        setCustomPackingItems((prev) => [...prev, trimmed]);
                        setNewPackingInput("");
                      }}
                      className="mt-4 flex gap-2"
                    >
                      <input
                        type="text"
                        placeholder="Add item (e.g., Power bank)"
                        value={newPackingInput}
                        onChange={(e) => setNewPackingInput(e.target.value)}
                        className="flex-1 rounded-full border border-white/15 bg-slate-900 px-4 py-2 text-xs text-white outline-none focus:border-sky-400"
                      />
                      <button
                        type="submit"
                        className="rounded-full bg-sky-400 px-4 py-2 text-xs font-black text-slate-950"
                      >
                        +
                      </button>
                    </form>
                  </div>
                </aside>
              </div>
            )}

            {/* TAB 2: DIGITAL BOARDING PASS */}
            {activeTab === "boarding" && (
              <div className="mx-auto max-w-3xl">
                <div className="overflow-hidden rounded-[2rem] border border-white/20 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 shadow-2xl">
                  <div className="flex items-center justify-between bg-gradient-to-r from-sky-400 to-indigo-500 px-8 py-4 text-slate-950">
                    <span className="text-xs font-black uppercase tracking-widest">
                      WEATHERTRIP FIRST CLASS PASS
                    </span>
                    <span className="text-xs font-black">
                      {travelStyle.toUpperCase()} EDITION
                    </span>
                  </div>

                  <div className="p-8">
                    <div className="flex flex-wrap items-center justify-between gap-6 border-b border-dashed border-white/20 pb-7">
                      <div>
                        <p className="text-xs font-bold text-slate-400">ORIGIN</p>
                        <p className="text-4xl font-black text-white">KUL</p>
                        <p className="text-xs text-slate-400">Malaysia</p>
                      </div>

                      <div className="flex flex-col items-center">
                        <span className="text-2xl">✈️</span>
                        <span className="mt-1 rounded-full bg-white/10 px-3 py-0.5 text-[11px] font-bold text-sky-300">
                          {tripPlan.days.length} DAYS · {avgSuitability}% SKY FIT
                        </span>
                      </div>

                      <div className="text-right">
                        <p className="text-xs font-bold text-slate-400">DESTINATION</p>
                        <p className="text-4xl font-black text-sky-400">{cityCode}</p>
                        <p className="text-xs text-slate-300">
                          {tripPlan.city}, {tripPlan.country}
                        </p>
                      </div>
                    </div>

                    <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-4">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Start Date
                        </p>
                        <p className="mt-1 text-sm font-bold text-white">
                          {tripPlan.days[0]?.date}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Est. Budget
                        </p>
                        <p className="mt-1 text-sm font-bold text-emerald-400">
                          {currency === "MYR" ? "RM" : "$"}
                          {estimatedBudget}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Activities
                        </p>
                        <p className="mt-1 text-sm font-bold text-white">
                          {totalActivities} Curated Stops
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Packing Status
                        </p>
                        <p className="mt-1 text-sm font-bold text-sky-300">
                          {packingProgress}% Ready
                        </p>
                      </div>
                    </div>

                    <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white/5 p-4">
                      <div className="font-mono text-xs tracking-[0.25em] text-slate-400">
                        |||| ||| || |||| ||| || ||||
                      </div>
                      <button
                        onClick={() => window.print()}
                        className="rounded-full bg-sky-400 px-5 py-2 text-xs font-black text-slate-950"
                      >
                        Print Boarding Pass
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: LIVE CITY MAP */}
            {activeTab === "map" && (
              <div className="rounded-3xl border border-white/15 bg-white/[0.04] p-6 backdrop-blur-2xl">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-black text-white">
                      {tripPlan.city} Interactive Map
                    </h3>
                    <p className="text-xs text-slate-400">
                      Explore neighborhoods and transit corridors.
                    </p>
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${tripPlan.city} ${tripPlan.country}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full bg-sky-400 px-5 py-2 text-xs font-black text-slate-950"
                  >
                    Open Google Maps ↗
                  </a>
                </div>
                <div className="h-[430px] w-full overflow-hidden rounded-2xl border border-white/15">
                  <iframe
                    title="Destination Map"
                    className="h-full w-full border-0 invert-[90%] hue-rotate-180"
                    loading="lazy"
                    src={`https://maps.google.com/maps?q=${encodeURIComponent(
                      `${tripPlan.city}, ${tripPlan.country}`
                    )}&t=&z=12&ie=UTF8&iwloc=&output=embed`}
                  />
                </div>
              </div>
            )}

            {/* TAB 4: CITY SHOWDOWN */}
            {activeTab === "compare" && (
              <div className="rounded-3xl border border-white/15 bg-white/[0.04] p-6 backdrop-blur-2xl sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xl font-black text-white">
                      Destination Weather Showdown
                    </h3>
                    <p className="text-xs text-slate-400">
                      Compare {tripPlan.city} head-to-head with another city.
                    </p>
                  </div>

                  <form onSubmit={handleRunCompare} className="flex gap-2">
                    <input
                      type="text"
                      value={compareCity}
                      onChange={(e) => setCompareCity(e.target.value)}
                      placeholder="Rival city (e.g., Seoul)"
                      className="rounded-full border border-white/15 bg-slate-900 px-4 py-2 text-xs text-white outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      disabled={comparing}
                      className="rounded-full bg-sky-400 px-5 py-2 text-xs font-black text-slate-950"
                    >
                      {comparing ? "Loading..." : "Compare"}
                    </button>
                  </form>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
                  {[tripPlan, comparePlan].map((plan, idx) =>
                    plan ? (
                      <div
                        key={idx}
                        className="overflow-hidden rounded-3xl border border-white/15 bg-slate-900/80"
                      >
                        <img
                          src={getCityBackdrop(plan.city)}
                          alt={plan.city}
                          className="h-36 w-full object-cover"
                        />
                        <div className="p-5">
                          <div className="flex items-center justify-between">
                            <h4 className="text-lg font-black text-white">
                              {plan.city}, {plan.country}
                            </h4>
                            <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-bold text-emerald-300">
                              {Math.round(
                                plan.days.reduce((s, d) => s + d.suitabilityScore, 0) /
                                  plan.days.length
                              )}
                              % Match
                            </span>
                          </div>
                          <div className="mt-4 space-y-2">
                            {plan.days.map((d, i) => (
                              <div
                                key={d.date}
                                className="flex items-center justify-between rounded-xl bg-white/5 px-3.5 py-2 text-xs"
                              >
                                <span className="font-bold text-slate-300">
                                  Day {i + 1} · {d.condition}
                                </span>
                                <span className="font-semibold text-sky-300">
                                  {d.minTemp}°–{d.maxTemp}°C · ☔ {d.rainChance}%
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        key={idx}
                        className="flex items-center justify-center rounded-3xl border border-dashed border-white/15 p-10 text-xs text-slate-400"
                      >
                        Enter a second city above and click “Compare”.
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}