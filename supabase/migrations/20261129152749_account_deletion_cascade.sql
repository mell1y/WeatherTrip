ALTER TABLE public.ai_usage
ADD CONSTRAINT ai_usage_user_id_fkey
FOREIGN KEY (user_id)
REFERENCES auth.users(id)
ON DELETE CASCADE;