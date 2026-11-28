import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Role } from "@/types/app";

/** profile របស់អ្នកប្រើបច្ចុប្បន្ន (cache ក្នុង request តែមួយ) */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, phone, role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  return (data as Profile | null) ?? null;
});

/**
 * ទាមទារ login + គណនីសកម្ម + role (បើបញ្ជាក់)។
 * សំខាន់: នេះគ្រាន់តែជា UX — សុវត្ថិភាពពិតប្រាកដគឺ RLS នៅ Database។
 */
export async function requireRole(...roles: Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!profile.is_active) redirect("/pending");
  if (roles.length > 0 && !roles.includes(profile.role)) redirect("/dashboard");
  return profile;
}
