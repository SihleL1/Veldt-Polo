import { DualRepo } from "./dualRepo";
import type { AppRepo } from "./repo";

/**
 * Repository selector. Seamless dual-mode with Supabase and demo fallback.
 */
export const repo: AppRepo = new DualRepo();

export const isDemoMode = (): boolean => repo.mode === "demo";

/** Label shown on anything computed from the demonstration dataset. */
export const DEMO_TAG = "Demonstration data";

export { resetDemoDb, DEMO_PASSWORD, listDemoUsers } from "./demo/demoRepo";
export { isSupabaseConfigured, SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabase/client";
export type { AppRepo } from "./repo";
