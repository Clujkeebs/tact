import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../env";

/**
 * Email one-time-code auth through Supabase.
 *
 * We deliberately use the 6-digit OTP flow instead of magic links: no redirect
 * URL to configure, no PKCE verifier cookie, and it works identically from a
 * phone, a CLI, or a preview deployment. Supabase sends the email (configure SMTP
 * in the dashboard for production volume).
 */

export interface SupabaseAuthUser {
  id: string;
  email: string;
}

function client() {
  const config = supabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function supabaseAuthAvailable(): boolean {
  return supabaseConfig() !== null;
}

export async function requestEmailCode(email: string): Promise<{ ok: boolean; message: string }> {
  const supabase = client();
  if (!supabase) {
    return { ok: false, message: "Supabase auth is not configured." };
  }
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { shouldCreateUser: true },
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Code sent. Check your inbox." };
}

export async function verifyEmailCode(
  email: string,
  code: string,
): Promise<{ ok: true; user: SupabaseAuthUser } | { ok: false; message: string }> {
  const supabase = client();
  if (!supabase) return { ok: false, message: "Supabase auth is not configured." };
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: code.trim(),
    type: "email",
  });
  if (error) return { ok: false, message: error.message };
  const user = data.user;
  if (!user?.id || !user.email) return { ok: false, message: "Could not verify that code." };
  return { ok: true, user: { id: user.id, email: user.email } };
}
