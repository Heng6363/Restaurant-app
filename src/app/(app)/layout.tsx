import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BottomNav, MobileHeader, Sidebar } from "@/components/layout/AppShell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!profile.is_active) redirect("/pending");

  const supabase = await createClient();
  const { data: settings } = await supabase.from("app_settings").select("shop_name").eq("id", 1).maybeSingle();
  const shopName = (settings?.shop_name as string | undefined) ?? "ហាងរបស់ខ្ញុំ";

  return (
    <div className="min-h-dvh md:flex">
      <Sidebar role={profile.role} name={profile.full_name} shopName={shopName} />
      <div className="min-w-0 flex-1">
        <MobileHeader role={profile.role} name={profile.full_name} shopName={shopName} />
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-4 md:px-8 md:pb-12 md:pt-8">{children}</main>
      </div>
      <BottomNav role={profile.role} />
    </div>
  );
}
