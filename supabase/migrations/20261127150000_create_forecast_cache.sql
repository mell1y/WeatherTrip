
CREATE TABLE IF NOT EXISTS public.forecast_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    latitude NUMERIC(9,6) NOT NULL,
    longitude NUMERIC(9,6) NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'Asia/Kuala_Lumpur',

    forecast_data JSONB NOT NULL,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '1 hour'),

    CONSTRAINT forecast_cache_location_unique
        UNIQUE (latitude, longitude, timezone),

    CONSTRAINT forecast_cache_latitude_check
        CHECK (latitude BETWEEN -90 AND 90),

    CONSTRAINT forecast_cache_longitude_check
        CHECK (longitude BETWEEN -180 AND 180),

    CONSTRAINT forecast_cache_data_check
        CHECK (jsonb_typeof(forecast_data) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_forecast_cache_expires_at
ON public.forecast_cache (expires_at);

ALTER TABLE public.forecast_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read forecast cache"
ON public.forecast_cache;

CREATE POLICY "Anyone can read forecast cache"
ON public.forecast_cache
FOR SELECT
TO anon, authenticated
USING (true);

GRANT SELECT ON public.forecast_cache TO anon, authenticated;
