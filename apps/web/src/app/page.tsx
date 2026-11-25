"use client";

import { useState } from "react";

export default function Home() {
  const [destination, setDestination] = useState("");
  const [travelDate, setTravelDate] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination) return;
    alert(`Checking weather & trip ideas for ${destination} on ${travelDate || "any date"}!`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 to-white text-slate-900">
      {/* Header */}
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <div className="text-xl font-bold tracking-tight text-sky-600">
          WeatherTrip
        </div>
        <nav className="flex gap-6 text-sm font-medium text-slate-600">
          <a href="#features" className="hover:text-sky-600">Features</a>
          <a href="#plan" className="hover:text-sky-600">Plan a Trip</a>
        </nav>
      </header>

      {/* Hero & Search */}
      <main className="mx-auto max-w-4xl px-6 pt-16 pb-24 text-center">
        <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700">
          Smart Weather-First Travel Planner
        </span>
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">
          Plan your trip around the{" "}
          <span className="text-sky-600">perfect forecast.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base text-slate-600">
          Check real-time weather trends, pack smarter, and discover ideal
          activities for your destination before you go.
        </p>

        {/* Search Bar */}
        <form
          onSubmit={handleSearch}
          id="plan"
          className="mx-auto mt-10 flex max-w-2xl flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row"
        >
          <input
            type="text"
            placeholder="Where are you going? (e.g., Langkawi, Tokyo)"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="flex-1 rounded-xl px-4 py-3 text-sm outline-none focus:bg-slate-50"
            required
          />
          <input
            type="date"
            value={travelDate}
            onChange={(e) => setTravelDate(e.target.value)}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-600 outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            className="rounded-xl bg-sky-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-sky-700"
          >
            Check Trip
          </button>
        </form>

        {/* Feature Cards */}
        <div id="features" className="mt-20 grid gap-6 text-left sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h3 className="font-semibold text-slate-900">Forecast Insights</h3>
            <p className="mt-2 text-sm text-slate-600">
              See temperature, rain probability, and UV index for your exact travel dates.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h3 className="font-semibold text-slate-900">Smart Packing List</h3>
            <p className="mt-2 text-sm text-slate-600">
              Get automatic clothing and gear suggestions based on local weather conditions.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h3 className="font-semibold text-slate-900">Activity Matching</h3>
            <p className="mt-2 text-sm text-slate-600">
              Swap outdoor plans for indoor gems automatically if rain is expected.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}