
-- ============================================================
-- ClimaTrip database alignment
-- ============================================================

-- 1. ATTRACTIONS
-- Create the table if it does not already exist.

CREATE TABLE IF NOT EXISTS public.attractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    poi_code TEXT UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    state_or_territory TEXT NOT NULL,
    address TEXT,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    categories TEXT[] NOT NULL DEFAULT '{}',
    environment TEXT NOT NULL,
    weather_considerations TEXT[] NOT NULL DEFAULT '{}',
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

-- Align existing attraction columns.
ALTER TABLE public.attractions
    ADD COLUMN IF NOT EXISTS district TEXT;

ALTER TABLE public.attractions
    ALTER COLUMN description DROP NOT NULL,
    ALTER COLUMN address DROP NOT NULL,
    ALTER COLUMN entrance_fee DROP NOT NULL,
    ALTER COLUMN entrance_fee DROP DEFAULT;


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


-- 4. ACCOMMODATIONS
-- Add the agreed columns. Existing values are preserved.

ALTER TABLE public.accommodations
    ADD COLUMN IF NOT EXISTS address TEXT,
    ADD COLUMN IF NOT EXISTS check_in_time TIME,
    ADD COLUMN IF NOT EXISTS check_out_time TIME;

-- Backfill address from the old columns if they still exist.
-- This block also works when those old columns have already been removed.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'accommodations'
          AND column_name = 'address_street'
    ) AND EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'accommodations'
          AND column_name = 'address_city'
    ) THEN
        EXECUTE $sql$
            UPDATE public.accommodations
            SET address = CASE
                WHEN NULLIF(BTRIM(address_street), '') IS NULL
                    THEN NULLIF(BTRIM(address_city), '')
                WHEN NULLIF(BTRIM(address_city), '') IS NULL
                    THEN NULLIF(BTRIM(address_street), '')
                WHEN LOWER(BTRIM(address_street)) =
                     LOWER(BTRIM(address_city))
                    THEN BTRIM(address_street)
                WHEN POSITION(
                    LOWER(BTRIM(address_city))
                    IN LOWER(BTRIM(address_street))
                ) > 0
                    THEN BTRIM(address_street)
                ELSE CONCAT_WS(
                    ', ',
                    NULLIF(BTRIM(address_street), ''),
                    NULLIF(BTRIM(address_city), '')
                )
            END
            WHERE address IS NULL
        $sql$;
    END IF;
END $$;

-- Remove columns that are no longer part of the accommodation structure.

ALTER TABLE public.accommodations
    DROP COLUMN IF EXISTS name_en,
    DROP COLUMN IF EXISTS opening_hours,
    DROP COLUMN IF EXISTS rooms,
    DROP COLUMN IF EXISTS beds,
    DROP COLUMN IF EXISTS address_street,
    DROP COLUMN IF EXISTS address_city;


-- 5. ROW LEVEL SECURITY

ALTER TABLE public.attractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attraction_operating_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attraction_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accommodations ENABLE ROW LEVEL SECURITY;

-- Recreate read-only policies.

DROP POLICY IF EXISTS "Enable read access for all users"
    ON public.attractions;

CREATE POLICY "Enable read access for all users"
    ON public.attractions
    FOR SELECT
    TO anon, authenticated
    USING (true);


DROP POLICY IF EXISTS "Enable read access for all users"
    ON public.attraction_operating_hours;

CREATE POLICY "Enable read access for all users"
    ON public.attraction_operating_hours
    FOR SELECT
    TO anon, authenticated
    USING (true);


DROP POLICY IF EXISTS "Enable read access for all users"
    ON public.attraction_sources;

CREATE POLICY "Enable read access for all users"
    ON public.attraction_sources
    FOR SELECT
    TO anon, authenticated
    USING (true);


DROP POLICY IF EXISTS "Anyone can view accommodations"
    ON public.accommodations;

CREATE POLICY "Anyone can view accommodations"
    ON public.accommodations
    FOR SELECT
    TO anon, authenticated
    USING (true);


-- 6. PUBLIC API PERMISSIONS
-- Allow anonymous and authenticated users to read only.
-- Existing backend/service-role permissions are not changed.

REVOKE ALL PRIVILEGES
    ON TABLE public.attractions,
             public.attraction_operating_hours,
             public.attraction_sources,
             public.accommodations
    FROM anon, authenticated;

GRANT SELECT
    ON TABLE public.attractions,
             public.attraction_operating_hours,
             public.attraction_sources,
             public.accommodations
    TO anon, authenticated;
