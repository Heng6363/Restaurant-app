import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import { getProfile } from "@/lib/auth";
import { SignOutButton } from "./SignOutButton";

export default async function PendingPage() {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.is_active) redirect("/dashboard");

  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-stone-200">
        <Clock className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <h1 className="text-lg font-bold">រង់ចាំការអនុម័ត</h1>
        <p className="mt-2 text-sm text-stone-600">
          គណនី <b>{profile.full_name}</b> ត្រូវបានបង្កើតរួចហើយ។ សូមឱ្យម្ចាស់ហាងបើកសិទ្ធិ និងកំណត់តួនាទីរបស់អ្នក
          នៅក្នុង «ការកំណត់ → បុគ្គលិក»។
        </p>
        <div className="mt-5">
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}
