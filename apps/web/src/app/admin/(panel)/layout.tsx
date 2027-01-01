import Link from "next/link";
import { adminHasRole } from "@/core/admin/roles";
import { requireAdmin } from "@/core/admin/session";
import type { AdminRole } from "@/generated/prisma/client";
import { logoutAction } from "../login/actions";
import { NavLink } from "./NavLink";

type NavItem = { href: string; label: string; min: AdminRole };

const NAV: { title: string | null; items: NavItem[] }[] = [
  {
    title: null,
    items: [
      { href: "/admin", label: "ภาพรวม", min: "ADMIN" },
    ],
  },
  {
    title: "ผู้เล่นและบัญชี",
    items: [
      { href: "/admin/users", label: "ผู้เล่น", min: "ADMIN" },
      { href: "/admin/trades", label: "ซื้อขาย ID", min: "ADMIN" },
      { href: "/admin/fraud", label: "Fraud Review", min: "ADMIN" },
    ],
  },
  {
    title: "เกม",
    items: [
      { href: "/admin/sync", label: "ซิงก์เกม", min: "ADMIN" },
      { href: "/admin/item-db", label: "Item DB", min: "ADMIN" },
      { href: "/admin/item-collection", label: "สมุดสะสม", min: "ADMIN" },
      { href: "/admin/mob-spawn", label: "มอนตามแมพ", min: "ADMIN" },
      { href: "/admin/world-map", label: "แผนที่โลก", min: "ADMIN" },
    ],
  },
  {
    title: "เติมเงินและร้านค้า",
    items: [
      { href: "/admin/credits", label: "เติมเครดิต", min: "ADMIN" },
      { href: "/admin/shop", label: "แพ็กเติมเงิน", min: "ADMIN" },
      { href: "/admin/shop/purchases", label: "รายการซื้อแพ็ก", min: "ADMIN" },
      { href: "/admin/shop/cash", label: "แพ็ก CC", min: "ADMIN" },
    ],
  },
  {
    title: "ภารกิจและรางวัล",
    items: [
      { href: "/admin/quests", label: "ภารกิจ / แต้ม", min: "ADMIN" },
      { href: "/admin/milestones", label: "Milestones", min: "ADMIN" },
      { href: "/admin/tiers", label: "Reward Tiers", min: "ADMIN" },
    ],
  },
  {
    title: "เว็บไซต์",
    items: [
      { href: "/admin/news", label: "ข่าวสาร", min: "EDITOR" },
      { href: "/admin/settings", label: "ตั้งค่าเว็บ", min: "ADMIN" },
    ],
  },
  {
    title: "แอดมินและบันทึก",
    items: [
      { href: "/admin/admins", label: "บัญชีแอดมิน", min: "SUPER_ADMIN" },
      { href: "/admin/audit", label: "Audit Log", min: "ADMIN" },
      { href: "/admin/logins", label: "ประวัติเข้าระบบ", min: "ADMIN" },
    ],
  },
];

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  // Each page and action also checks its own role; this only builds the menu.
  const admin = await requireAdmin("EDITOR", { allowPasswordChange: true });
  const nav = admin.mustChangePassword
    ? []
    : NAV.map((g) => ({ ...g, items: g.items.filter((n) => adminHasRole(admin.role, n.min)) })).filter((g) => g.items.length);
  const paths = nav.flatMap((g) => g.items.map((n) => n.href));

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex flex-col border-b border-line bg-bg-raised md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:border-r md:border-b-0 md:border-line-strong">
        <div className="p-4 md:border-b md:border-line">
          <Link href={adminHasRole(admin.role, "ADMIN") ? "/admin" : "/admin/news"} className="font-semibold text-gilded">
            PANDORA · Admin
          </Link>
          <p className="mt-1 truncate text-xs text-faint">
            {admin.displayName} · {admin.role}
          </p>
        </div>
        <nav className="flex gap-1 overflow-x-auto overscroll-contain px-2 pb-3 [scrollbar-color:var(--line-strong)_transparent] [scrollbar-width:thin] md:min-h-0 md:flex-1 md:flex-col md:overflow-y-auto md:py-3">
          {nav.map((g) => (
            <div key={g.title ?? "top"} role="group" aria-label={g.title ?? undefined} className="flex shrink-0 items-center gap-1 md:mb-3 md:flex-col md:items-stretch md:gap-0">
              {g.title && (
                <p aria-hidden className="border-l border-line py-1 pr-1 pl-3 text-xs font-semibold whitespace-nowrap text-gold md:border-l-0 md:pb-1.5">
                  {g.title}
                </p>
              )}
              {g.items.map((n) => (
                <NavLink key={n.href} href={n.href} all={paths}>
                  {n.label}
                </NavLink>
              ))}
            </div>
          ))}
          <Link href="/th" className="rounded-md px-3 py-2 text-sm whitespace-nowrap text-faint hover:text-text">
            ← กลับหน้าเว็บ
          </Link>
        </nav>
        <div className="flex gap-1 px-2 pb-3 md:flex-col md:border-t md:border-line md:pt-3">
          <NavLink href="/admin/account" all={paths}>
            เปลี่ยนรหัสผ่าน
          </NavLink>
          <form action={logoutAction}>
            <button type="submit" className="w-full rounded-md px-3 py-2 text-left text-sm whitespace-nowrap text-ember hover:bg-ember/10">
              ออกจากระบบ
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
