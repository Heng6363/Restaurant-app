import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { ReceiveForm, type ReceiveLine } from "@/components/purchases/ReceiveForm";
import { formatDateKH, kh } from "@/lib/format";
import type { Ingredient, Supplier, Unit } from "@/types/app";

export const metadata = { title: "ទទួលទំនិញ" };
export const dynamic = "force-dynamic";

export default async function ReceivePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("receiver", "owner");
  const { id } = await params;
  const supabase = await createClient();

  const [poRes, sup, ing] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("id, po_no, po_date, status, supplier_id, note, purchase_order_items(ingredient_id, requested_qty, ingredients(name_km, unit))")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("suppliers").select("id, name").eq("is_active", true).order("name"),
    supabase.from("ingredients").select("id, code, name_km, category, unit").eq("is_active", true).order("name_km"),
  ]);

  const po = poRes.data as
    | {
        id: string;
        po_no: number;
        po_date: string;
        status: string;
        supplier_id: string | null;
        note: string | null;
        purchase_order_items: { ingredient_id: string; requested_qty: number; ingredients: { name_km: string; unit: Unit } | null }[];
      }
    | null;
  if (!po) notFound();
  if (po.status !== "requested") redirect(`/purchases/${id}`);

  const lines: ReceiveLine[] = po.purchase_order_items.map((i) => ({
    ingredient_id: i.ingredient_id,
    name_km: i.ingredients?.name_km ?? "?",
    unit: i.ingredients?.unit ?? "kg",
    requested_qty: Number(i.requested_qty),
  }));

  return (
    <div>
      <PageHeader title={`ទទួលទំនិញ · PO #${kh(po.po_no)}`} subtitle={`${formatDateKH(po.po_date)}${po.note ? " · " + po.note : ""}`} />
      <ReceiveForm
        poId={po.id}
        suppliers={(sup.data ?? []) as Supplier[]}
        ingredients={(ing.data ?? []) as Ingredient[]}
        initialSupplierId={po.supplier_id}
        lines={lines}
      />
    </div>
  );
}
