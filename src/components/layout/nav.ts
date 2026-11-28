import { Boxes, ChefHat, LayoutDashboard, Settings, ShoppingCart, type LucideIcon } from "lucide-react";
import type { Role } from "@/types/app";

export interface NavItem {
  href: string;
  label: string; // ខ្លី (Bottom nav)
  long: string; // វែង (Sidebar)
  icon: LucideIcon;
  roles: Role[];
}

const ALL: Role[] = ["kitchen", "receiver", "owner"];

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "សង្ខេប", long: "ផ្ទាំងសង្ខេប", icon: LayoutDashboard, roles: ALL },
  { href: "/purchases", label: "បញ្ជាទិញ", long: "បញ្ជាទិញ & វិក្កយបត្រ", icon: ShoppingCart, roles: ALL },
  { href: "/production", label: "លក់ & ឆ្នាំង", long: "ការលក់ & រូបមន្តឆ្នាំង", icon: ChefHat, roles: ALL },
  { href: "/stock", label: "ស្តុក", long: "រាប់ស្តុក & ភាពលម្អៀង", icon: Boxes, roles: ["receiver", "owner"] },
  { href: "/settings", label: "កំណត់", long: "ការកំណត់", icon: Settings, roles: ["owner"] },
];

export function navFor(role: Role) {
  return NAV.filter((n) => n.roles.includes(role));
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}
