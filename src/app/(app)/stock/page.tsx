import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";

export default async function StockIndex() {
  const profile = await requireRole("receiver", "owner");
  redirect(profile.role === "owner" ? "/stock/variance" : "/stock/count");
}
