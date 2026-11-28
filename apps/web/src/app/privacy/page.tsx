export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-12 text-slate-800">
      <article className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-sm">
        <a href="/" className="text-sm font-medium text-sky-600 hover:underline">
          ← Back to WeatherTrip
        </a>

        <h1 className="mt-6 text-3xl font-bold">Privacy Policy</h1>
        <p className="mt-2 text-sm text-slate-500">
          WeatherTrip project privacy notice
        </p>

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-semibold">1. Information We Process</h2>
          <p>
            WeatherTrip processes information needed to generate weather-aware
            travel itineraries. This may include destination details, itinerary
            information, activity preferences and weather forecast data.
          </p>
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="text-xl font-semibold">2. How Information Is Used</h2>
          <p>
            Information is used to assess activity suitability, generate
            recommendations, check weather conditions and support itinerary
            explanations.
          </p>
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="text-xl font-semibold">3. AI Features and Third-Party Services</h2>
          <p>
            WeatherTrip uses Google's Gemini AI service to generate explanations
            about itineraries and weather suitability. When an AI explanation
            is requested, the user's question and relevant itinerary, forecast
            and suitability information are sent to the AI service.
          </p>
          <p>
            WeatherTrip filters specified private fields from the itinerary
            context before sending it to the AI service. Users should avoid
            including passwords, financial details or other sensitive personal
            information in their questions.
          </p>
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="text-xl font-semibold">4. AI Usage Records</h2>
          <p>
            Authenticated user IDs and request timestamps are recorded for
            AI usage control. The service limits AI requests to five per user
            within a rolling one-hour period.
          </p>
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="text-xl font-semibold">5. Security</h2>
          <p>
            AI service credentials are kept on the server side and are not
            intended to be exposed in the client application. Privacy filtering
            is applied to specified fields before itinerary context is sent
            for AI processing.
          </p>
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="text-xl font-semibold">6. Third-Party Data Handling</h2>
          <p>
            WeatherTrip relies on external services for certain features,
            including AI-generated explanations. Those services may process
            information according to their own privacy policies and terms.
          </p>
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="text-xl font-semibold">7. Important Notice</h2>
          <p>
            WeatherTrip is a project application. This notice describes its
            current intended data handling and should be reviewed and updated
            before public release to include the project operator's contact
            details, applicable data retention practices and complete
            third-party service disclosures.
          </p>
        </section>

        <p className="mt-10 border-t border-slate-200 pt-5 text-xs text-slate-500">
          WeatherTrip — Privacy and AI Transparency
        </p>
      </article>
    </main>
  );
}
