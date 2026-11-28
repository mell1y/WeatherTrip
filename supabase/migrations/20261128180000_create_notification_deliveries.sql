CREATE TABLE public.notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  itinerary_id UUID NOT NULL REFERENCES public.itineraries(id) ON DELETE CASCADE,
  attraction_id UUID NOT NULL REFERENCES public.attractions(id) ON DELETE CASCADE,
  activity_date DATE NOT NULL,
  forecast_time TIMESTAMPTZ NOT NULL,
  suitability_score INTEGER NOT NULL,
  reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, itinerary_id, attraction_id, activity_date, forecast_time)
);

CREATE INDEX notification_deliveries_user_id_idx
ON public.notification_deliveries(user_id);

ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notification deliveries"
ON public.notification_deliveries FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

GRANT SELECT ON public.notification_deliveries TO authenticated;
