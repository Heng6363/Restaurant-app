import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { RequestForm } from "@/components/purchases/RequestForm";
import type { Ingredient, Supplier } from "@/types/app";

export const metadata = { title: "ស្នើសុំបញ្ជាទិញ" };

export default async function NewPurchasePage() {
  const profile = await requireRole();
  const supabase = await createClient();
  const [ing, sup] = await Promise.all([
    supabase.from("ingredients").select("id, code, name_km, category, unit").eq("is_active", true).order("name_km"),
    supabase.from("suppliers").select("id, name").eq("is_active", true).order("name"),
  ]);

  return (
    <div>
      <PageHeader title="ស្នើសុំបញ្ជាទិញ" subtitle="វាយបរិមាណដែលត្រូវការ (ទុកទទេ = មិនទិញ)" />
      <RequestForm
        role={profile.role}
        ingredients={(ing.data ?? []) as Ingredient[]}
        suppliers={(sup.data ?? []) as Supplier[]}
      />
    </div>
  );
}
