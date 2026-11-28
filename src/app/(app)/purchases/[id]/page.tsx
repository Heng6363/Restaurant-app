import { notFound } from "next/navigation";
import { ArrowLeft, ImageOff, Truck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardTitle, FlagBadges, LinkButton, Notice, PageHeader, StatusBadge, cn } from "@/components/ui";
import { CancelRequestButton, ReviewActions } from "@/components/purchases/ReviewActions";
import { UNIT_KM, formatDateKH, formatKHR, formatPct, formatQty, formatTimeKH, kh, num } from "@/lib/format";
import type { POStatus, Unit } from "@/types/app";

export const metadata = { title: "លម្អិតការបញ្ជាទិញ" };
export const dynamic = "force-dynamic";

interface Item {
  id: string;
  ingredient_id: string;
  requested_qty: number;
  received_qty: number | null;
  unit_price_khr: number | null;
  line_total_khr: number;
  flags: string[];
  ingredients: { name_km: string; unit: Unit } | null;
}
interface PO {
  id: string;
  po_no: number;
  po_date: string;
  status: POStatus;
  total_khr: number;
  flags: string[];
  note: string | null;
  review_note: string | null;
  requested_by: string;
  received_at: string | null;
  reviewed_at: string | null;
  invoice_photo_path: string | null;
  invoice_photo_taken_at: string | null;
  suppliers: { name: string } | null;
  purchase_order_items: Item[];
}
interface Ceiling {
  item_id: string;
  ceiling_price_khr: number | null;
  max_daily_qty: number | null;
}

export default async function PurchaseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ r?: string }>;
}) {
  const profile = await requireRole();
  const { id } = await params;
  const { r } = await searchParams;
  const supabase = await createClient();

  const { data } = await supabase
    .from("purchase_orders")
    .select(
      "id, po_no, po_date, status, total_khr, flags, note, review_note, requested_by, received_at, reviewed_at, invoice_photo_path, invoice_photo_taken_at, suppliers(name), purchase_order_items(id, ingredient_id, requested_qty, received_qty, unit_price_khr, line_total_khr, flags, ingredients(name_km, unit))",
    )
    .eq("id", id)
    .maybeSingle();
  const po = data as unknown as PO | null;
  if (!po) notFound();

  const isOwner = profile.role === "owner";
  const canSeePhoto = isOwner || profile.role === "receiver";

  const [photo, ceilRes] = await Promise.all([
    canSeePhoto && po.invoice_photo_path
      ? supabase.storage.from("invoices").createSignedUrl(po.invoice_photo_path, 60 * 10)
      : Promise.resolve({ data: null }),
    isOwner ? supabase.rpc("po_item_ceilings", { p_po_id: id }) : Promise.resolve({ data: [] }),
  ]);
  const photoUrl = photo.data?.signedUrl ?? null;
  const ceilings = new Map(((ceilRes.data ?? []) as Ceiling[]).map((c) => [c.item_id, c]));

  const received = po.status !== "requested" && po.status !== "cancelled";
  const reviewable = isOwner && (po.status === "received" || po.status === "on_hold");
  const items = [...po.purchase_order_items].sort((a, b) => (b.flags?.length ?? 0) - (a.flags?.length ?? 0));

  return (
    <div className="space-y-5">
      <LinkButton href="/purchases" variant="ghost" className="-ml-2 min-h-0 px-2 py-1 text-sm">
        <ArrowLeft className="h-4 w-4" /> ត្រឡប់
      </LinkButton>
      <PageHeader
        title={`PO #${kh(po.po_no)}`}
        subtitle={`${po.suppliers?.name ?? "មិនទាន់កំណត់អ្នកផ្គត់ផ្គង់"} · ${formatDateKH(po.po_date)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={po.status} />
            <FlagBadges flags={po.flags} />
          </div>
        }
      />

      {r === "on_hold" && (
        <Notice tone="error">វិក្កយបត្រនេះត្រូវបាន <b>ផ្អាក</b> ដោយប្រព័ន្ធ ព្រោះតម្លៃ ឬបរិមាណលើសកម្រិត។ ម្ចាស់ហាងនឹងពិនិត្យ។</Notice>
      )}
      {r === "received" && <Notice tone="success">បានទទួលទំនិញ! កំពុងរង់ចាំម្ចាស់ហាងអនុម័ត។</Notice>}
      {r === "approved" && <Notice tone="success">បានទទួល និងអនុម័តដោយស្វ័យប្រវត្តិ។</Notice>}
      {po.flags?.includes("duplicate_order") && (
        <Notice tone="warn">មានការបញ្ជាទិញមុខទំនិញដដែល ពីអ្នកផ្គត់ផ្គង់ដដែល ក្នុងថ្ងៃដដែល — សូមពិនិត្យថាមិនមែនវិក្កយបត្រស្ទួន។</Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="p-0 md:p-0 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <h2 className="font-semibold">មុខទំនិញ</h2>
            <span className="tabular text-lg font-bold">{received ? formatKHR(po.total_khr) : "—"}</span>
          </div>
          <ul className="divide-y divide-stone-100">
            {items.map((i) => {
              const unit = i.ingredients?.unit ?? "kg";
              const c = ceilings.get(i.id);
              const overPct =
                c?.ceiling_price_khr && i.unit_price_khr ? (num(i.unit_price_khr) / num(c.ceiling_price_khr) - 1) * 100 : null;
              return (
                <li key={i.id} className={cn("px-4 py-3", i.flags?.length ? "bg-rose-50/40" : false)}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{i.ingredients?.name_km ?? "?"}</p>
                    <FlagBadges flags={i.flags} />
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm text-stone-600 sm:grid-cols-4">
                    <span>
                      ស្នើ: <b className="tabular">{formatQty(i.requested_qty)}</b> {UNIT_KM[unit]}
                    </span>
                    <span>
                      ថ្លឹង: <b className="tabular">{formatQty(i.received_qty)}</b> {UNIT_KM[unit]}
                    </span>
                    <span>
                      តម្លៃ: <b className="tabular">{formatKHR(i.unit_price_khr)}</b>
                    </span>
                    <span className="sm:text-right">
                      សរុប: <b className="tabular text-stone-900">{received ? formatKHR(i.line_total_khr) : "—"}</b>
                    </span>
                  </div>
                  {isOwner && c && (
                    <p className="mt-1 text-xs text-stone-500">
                      ពិដាន {formatKHR(c.ceiling_price_khr)}
                      {overPct !== null && (
                        <Badge tone={overPct > 10 ? "red" : overPct > 0 ? "amber" : "green"} className="ml-2">
                          {overPct > 0 ? "+" : ""}
                          {formatPct(overPct)}
                        </Badge>
                      )}
                      {c.max_daily_qty != null && ` · អតិបរមា/ថ្ងៃ ${formatQty(c.max_daily_qty)} ${UNIT_KM[unit]}`}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {po.note && <p className="border-t border-stone-100 px-4 py-3 text-sm text-stone-600">សម្គាល់: {po.note}</p>}
        </Card>

        <div className="space-y-5 lg:col-span-2">
          {po.status === "requested" && (
            <Card>
              <CardTitle>សកម្មភាព</CardTitle>
              <div className="flex flex-wrap gap-2">
                {(profile.role === "receiver" || isOwner) && (
                  <LinkButton href={`/purchases/${po.id}/receive`}>
                    <Truck className="h-4 w-4" /> ថ្លឹង & ថតវិក្កយបត្រ
                  </LinkButton>
                )}
                {(po.requested_by === profile.id || isOwner) && <CancelRequestButton poId={po.id} />}
              </div>
            </Card>
          )}

          {reviewable && (
            <Card className="ring-2 ring-amber-300">
              <CardTitle sub="ពិនិត្យរូបវិក្កយបត្រ និងតម្លៃធៀបពិដាន">ការអនុម័ត</CardTitle>
              <ReviewActions poId={po.id} onHold={po.status === "on_hold"} />
            </Card>
          )}

          {received && canSeePhoto && (
            <Card>
              <CardTitle sub={po.invoice_photo_taken_at ? `ថតម៉ោង ${formatTimeKH(po.invoice_photo_taken_at)}` : undefined}>
                រូបវិក្កយបត្រ
              </CardTitle>
              {photoUrl ? (
                <a href={photoUrl} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoUrl} alt="វិក្កយបត្រ" className="max-h-[28rem] w-full rounded-xl bg-stone-100 object-contain" />
                </a>
              ) : (
                <div className="flex items-center gap-2 text-sm text-stone-500">
                  <ImageOff className="h-4 w-4" /> គ្មានរូប
                </div>
              )}
            </Card>
          )}

          {(po.received_at || po.reviewed_at) && (
            <Card className="space-y-1 text-sm text-stone-600">
              {po.received_at && <p>ទទួលនៅ: {formatTimeKH(po.received_at)}</p>}
              {po.reviewed_at && <p>ពិនិត្យនៅ: {formatTimeKH(po.reviewed_at)}</p>}
              {po.review_note && <p>មតិម្ចាស់: {po.review_note}</p>}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
