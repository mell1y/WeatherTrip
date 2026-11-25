"use client";

import { useState } from "react";
import { generateWeatherTrip, TripPlan } from "@/lib/weatherTrip";

export default function Home() {
  const [destination, setDestination] = useState("");
  const [daysCount, setDaysCount] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tripPlan, setTripPlan] = useState<TripPlan | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination.trim()) return;

    setLoading(true);
    setError("");
    try {
      const plan = await generateWeatherTrip(destination.trim(), daysCount);
      setTripPlan(plan);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load trip plan.");
      setTripPlan(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 to-white text-slate-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <div className="text-xl font-bold tracking-tight text-sky-600">WeatherTrip</div>
        <span className="text-xs font-medium text-slate-500">Live Forecast Itinerary Engine</span>
      </header>

      <main className="mx-auto max-w-4xl px-6 pt-10 pb-24">
        <div className="text-center">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700">
            Weather-Aware Travel Planner
          </span>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">
            Plan your trip around the <span className="text-sky-600">real forecast.</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-base text-slate-600">
            Enter any city to get a personalized itinerary automatically matched to daily weather conditions.
          </p>
        </div>

        {/* Search Form */}
        <form
          onSubmit={handleSearch}
          className="mx-auto mt-8 flex max-w-2xl flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row"
        >
          <input
            type="text"
            placeholder="Destination city (e.g., Penang, Tokyo, London)"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="flex-1 rounded-xl px-4 py-3 text-sm outline-none focus:bg-slate-50"
            required
          />
          <select
            value={daysCount}
            onChange={(e) => setDaysCount(Number(e.target.value))}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none"
          >
            <option value={1}>1 Day</option>
            <option value={3}>3 Days</option>
            <option value={5}>5 Days</option>
            <option value={7}>7 Days</option>
          </select>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-sky-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-50"
          >
            {loading ? "Analyzing..." : "Generate Itinerary"}
          </button>
        </form>

        {error && (
          <div className="mx-auto mt-6 max-w-2xl rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Generated Trip Results */}
        {tripPlan && (
          <div className="mt-12 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  {tripPlan.city}, {tripPlan.country}
                </h2>
                <p className="text-sm text-slate-500">
                  {tripPlan.days.length}-Day Weather-Matched Itinerary
                </p>
              </div>
            </div>

            {tripPlan.days.map((day, idx) => (
              <div
                key={day.date}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                {/* Day Header & Weather Summary */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-sky-600">
                      Day {idx + 1} • {day.date}
                    </span>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">
                      {day.condition} ({day.minTemp}°C – {day.maxTemp}°C)
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                      Rain Chance: {day.rainChance}%
                    </span>
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                      {day.suitabilityScore}% Weather Match
                    </span>
                  </div>
                </div>

                {/* Activities */}
                <div className="mt-4 space-y-3">
                  {day.activities.map((act, i) => (
                    <div
                      key={i}
                      className="flex flex-col justify-between gap-2 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-500">{act.time}</span>
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                              act.type === "Outdoor"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-indigo-100 text-indigo-800"
                            }`}
                          >
                            {act.type}
                          </span>
                        </div>
                        <p className="mt-1 font-semibold text-slate-900">{act.title}</p>
                        <p className="text-xs text-slate-600">{act.tip}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Packing Tips */}
                <div className="mt-4 flex flex-wrap items-center gap-2 pt-2">
                  <span className="text-xs font-semibold text-slate-500">Smart Packing:</span>
                  {day.packingTips.map((tip, i) => (
                    <span
                      key={i}
                      className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs text-sky-800"
                    >
                      {tip}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}