CREATE TABLE IF NOT EXISTS public.accommodations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    osm_id TEXT NOT NULL UNIQUE,
    name TEXT,
    name_en TEXT,
    accommodation_type TEXT NOT NULL
        CHECK (accommodation_type IN (
            'hotel',
            'guest_house',
            'chalet',
            'apartment',
            'motel'
        )),
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    opening_hours TEXT,
    rooms TEXT,
    beds TEXT,
    address_street TEXT,
    address_city TEXT,
    district TEXT,
    state TEXT DEFAULT 'Johor',
    source TEXT DEFAULT 'OpenStreetMap',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accommodations_type
    ON public.accommodations (accommodation_type);

CREATE INDEX IF NOT EXISTS idx_accommodations_location
    ON public.accommodations (latitude, longitude);

ALTER TABLE public.accommodations ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.accommodations TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view accommodations"
    ON public.accommodations;

CREATE POLICY "Anyone can view accommodations"
    ON public.accommodations
    FOR SELECT
    TO anon, authenticated
    USING (true);