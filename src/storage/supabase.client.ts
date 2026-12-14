import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import type { OffersDatabase } from "./offers/offer.repository.ts";

function requiredEnv(name: "SUPABASE_URL" | "SUPABASE_SERVICE_ROLE_KEY"): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} must be set to run collection with Supabase.`);
  }
  return value;
}

export function createSupabaseClient(): SupabaseClient<OffersDatabase> {
  if (existsSync(".env")) {
    loadEnvFile(".env");
  }
  return createClient<OffersDatabase>(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    db: { schema: "public" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
