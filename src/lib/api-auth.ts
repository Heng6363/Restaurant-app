import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * សម្រាប់ Vercel Cron (Authorization: Bearer CRON_SECRET)
 * និង Supabase Database Webhook (x-webhook-secret: CRON_SECRET)
 */
export function hasCronSecret(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const header = req.headers.get("x-webhook-secret") ?? "";
  return safeEqual(bearer, secret) || safeEqual(header, secret);
}

export function unauthorized(msg = "unauthorized") {
  return NextResponse.json({ ok: false, error: msg }, { status: 401 });
}

/** API សម្រាប់ម្ចាស់ហាង (ផ្អែកលើ session cookie) */
export async function requireOwnerApi() {
  const profile = await getProfile();
  if (!profile || !profile.is_active || profile.role !== "owner") {
    return { profile: null, response: NextResponse.json({ ok: false, error: "មានតែម្ចាស់ហាងប៉ុណ្ណោះ" }, { status: 403 }) };
  }
  return { profile, response: null };
}

export function errorJson(e: unknown, status = 500) {
  return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });
}
