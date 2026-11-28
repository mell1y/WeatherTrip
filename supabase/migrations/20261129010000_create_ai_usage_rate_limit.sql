CREATE TABLE IF NOT EXISTS public.ai_usage (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.try_consume_ai_request(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_count integer;
    v_oldest timestamptz;
    v_now timestamptz := pg_catalog.now();
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'User ID is required';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(p_user_id::text, 0)
    );

    SELECT count(*), min(created_at)
    INTO v_count, v_oldest
    FROM public.ai_usage
    WHERE user_id = p_user_id
      AND created_at > v_now - interval '1 hour';

    IF v_count >= 5 THEN
        RETURN pg_catalog.jsonb_build_object(
            'allowed', false,
            'remaining', 0,
            'retry_after_seconds',
            GREATEST(
                1,
                CEIL(EXTRACT(EPOCH FROM (
                    v_oldest + interval '1 hour' - v_now
                )))::integer
            )
        );
    END IF;

    INSERT INTO public.ai_usage (user_id, created_at)
    VALUES (p_user_id, v_now);

    RETURN pg_catalog.jsonb_build_object(
        'allowed', true,
        'remaining', 4 - v_count
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.try_consume_ai_request(uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.try_consume_ai_request(uuid)
TO service_role;

