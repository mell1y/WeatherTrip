import dotenv from "dotenv";
import { resolve } from "node:path";
import { createApiClient } from "./client";

dotenv.config({ path: resolve(process.cwd(), ".env") });

export const supabase = createApiClient(
  process.env.SUPABASE_URL ?? "",
  process.env.SUPABASE_ANON_KEY ?? ""
);