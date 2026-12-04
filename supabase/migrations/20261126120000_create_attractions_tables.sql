
-- ============================================================
-- ClimaTrip baseline: attraction tables
-- Must run before 20261127143000_create_user_tables.sql
-- ============================================================

-- 1. ATTRACTIONS

CREATE TABLE IF NOT EXISTS public.attractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    poi_code TEXT UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    state_or_territory TEXT NOT NULL,
    address TEXT,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    categories TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
    environment TEXT NOT NULL,
    weather_considerations TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
    entrance_fee NUMERIC,
    spending_min NUMERIC,
    spending_max NUMERIC,
    fee_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    district TEXT,

    CONSTRAINT johor_only
        CHECK (state_or_territory = 'Johor'),

    CONSTRAINT attractions_environment_check
        CHECK (environment IN ('indoor', 'outdoor', 'mixed')),

    CONSTRAINT valid_categories
        CHECK (
            categories <@ ARRAY[
                'Nature',
                'Adventure & Outdoor',
                'Wildlife & Animals',
                'Water & Beaches',
                'Culture & Heritage',
                'Religious Sites',
                'Entertainment',
                'Shopping',
                'Food & Dining',
                'Relaxation & Wellness'
            ]::TEXT[]
        ),

    CONSTRAINT valid_spending_range
        CHECK (
            spending_min IS NULL
            OR spending_max IS NULL
            OR spending_min <= spending_max
        ),

    CONSTRAINT valid_weather_considerations
        CHECK (
            weather_considerations <@ ARRAY[
                'rain',
                'high_temperature',
                'strong_wind',
                'thunderstorm'
            ]::TEXT[]
        )
);


-- 2. ATTRACTION OPERATING HOURS

CREATE TABLE IF NOT EXISTS public.attraction_operating_hours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attraction_id UUID NOT NULL
        REFERENCES public.attractions(id) ON DELETE CASCADE,
    days TEXT[] NOT NULL,
    open_time TIME,
    close_time TIME,
    is_closed BOOLEAN NOT NULL DEFAULT false,
    notes TEXT,

    CONSTRAINT valid_operating_hours
        CHECK (
            (is_closed = true AND open_time IS NULL AND close_time IS NULL)
            OR
            (is_closed = false AND open_time IS NOT NULL AND close_time IS NOT NULL)
        )
);


-- 3. ATTRACTION SOURCES

CREATE TABLE IF NOT EXISTS public.attraction_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attraction_id UUID NOT NULL
        REFERENCES public.attractions(id) ON DELETE CASCADE,
    source_name TEXT NOT NULL,
    source_url TEXT NOT NULL,
    last_verified_at DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 4. ROW LEVEL SECURITY

ALTER TABLE public.attractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attraction_operating_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attraction_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable read access for all users"
    ON public.attractions
    FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Enable read access for all users"
    ON public.attraction_operating_hours
    FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Enable read access for all users"
    ON public.attraction_sources
    FOR SELECT
    TO anon, authenticated
    USING (true);


-- 5. PUBLIC READ-ONLY PERMISSIONS

GRANT SELECT
    ON TABLE public.attractions,
             public.attraction_operating_hours,
             public.attraction_sources
    TO anon, authenticated;
