"use client";

import { logoutToHome, isLoggingOut } from "@/lib/logout";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/auth.store";
import { refreshAccessToken } from "@/lib/api/client";
import { hasAuthHintCookie } from "@/lib/auth-cookie";
// Plan 05-04 Task 4 (NOTIF-02 frontend) — silently register the caller's FCM
// token on dashboard mount IF Notification.permission === 'granted'. NEVER
// auto-prompts; explicit flow lives in lib/fcm-client.ts for a later UI.
import { FcmTokenRegistrar } from "@/components/fcm/FcmTokenRegistrar";
import { SystemUpdateBanner } from "@/components/admin/SystemUpdateBanner";
import { LocaleThemeControl } from "@/components/LocaleThemeControl";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Icon, ICON_SIZE } from "@/components/ui/icon";
import { LogoMark, Wordmark } from "@/components/brand/Logo";
import { EASE_MODAL } from "@/lib/motion";
import {
  dashboardPath,
  getNavGroups,
  isItemActive,
  isTabActive,
  type NavItem,
} from "@/components/dashboard/nav";

// Guruhlar shundan ko'p yozuvli menyuda yig'iladigan bo'ladi (super admin);
// kichik menyu doim to'liq ochiq turadi.
const COLLAPSE_FROM = 10;

// Faqat shu (xodim/admin) rollar admin dashboardida ishlaydi. KITOBXON
// (oddiy kitobxon/o'quvchi) va DOKON_OPERATOR bu yerga TEGISHLI EMAS — ular
// o'z sahifalariga yo'naltiriladi (profil / do'kon CRM). Bu darvoza barcha
// /dashboard/* sahifalarini bir joyda himoyalaydi (frontend RBAC qatlami;
// backend allaqachon har endpointni @Roles bilan tekshiradi).
const DASHBOARD_ROLES = [
  "SUPER_ADMIN",
  "VILOYAT_ADMIN",
  "TUMAN_ADMIN",
  "MUASSASA_ADMIN",
  "KUTUBXONACHI",
  "KLUB_RAHBARI",
  "BUXGALTER",
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, accessToken } = useAuthStore();
  const role = user?.role ?? "";
  const t = useTranslations("DashboardNav");

  const handleLogout = async () => {
    await logoutToHome(locale);
  };

  // C11: zustand/persist localStorage'dan SINXRON qayta tiklanadi, lekin SSR
  // markup har doim boshlang'ich ("kirilmagan") holat bilan chiziladi. Shu
  // sabab redirect qarorini faqat mountdan keyin (store hidratlangach)
  // qabul qilamiz — aks holda hydration mismatch yoki yolg'on redirect
  // bo'ladi. Hidratsiyagacha minimal yuklash holati ko'rsatiladi.
  const reduce = useReducedMotion();
  const [hydrated, setHydrated] = useState(false);
  // Mobil sidebar (drawer) holati — kichik ekranda hamburger bilan ochiladi.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Foydalanuvchi qo'lda ochgan/yopgan menyu guruhlari (kalit → ochiqmi).
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setHydrated(true);
  }, []);

  // Sahifa o'zgarganda mobil drawer yopiladi.
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!hydrated) return;

    // H16: access token endi HECH QAYERDA persist qilinmaydi (XSS himoyasi).
    // Hard reload'dan keyin in-memory token bo'lmaydi — lekin `sl_auth`
    // cookie tirik sessiya borligiga ishora qilsa, redirect QILMASDAN bitta
    // silent refresh (single-flight, lib/api/client.ts) bilan tokenni qayta
    // olamiz. Muvaffaqiyatda setTokens isAuthenticated'ni true qiladi va bu
    // effect qayta ishlab guard'dan o'tadi; muvaffaqiyatsizlikda markaziy
    // logout yo'li cookie'ni tozalaydi va effect login'ga yo'naltiradi.
    if (!accessToken && hasAuthHintCookie()) {
      refreshAccessToken().catch(() => {
        // Markaziy yo'l (doRefresh) logout + redirect'ni AYNAN BIR MARTA
        // bajargan; bu yerda qo'shimcha harakat shart emas.
      });
      return;
    }

    if (!isAuthenticated) {
      if (isLoggingOut()) return;
      // Middleware `sl_auth` cookie orqali allaqachon gate qiladi, lekin bu
      // faqat UX to'sig'i — cookie qo'lda yasalishi mumkin. Bu yerda store
      // holatiga tayangan ikkinchi qatlam: kirilmagan bo'lsa login'ga.
      router.replace(
        `/${locale}/login?next=${encodeURIComponent(pathname)}`
      );
      return;
    }

    // Rol darvozasi: dashboard faqat xodim/admin rollari uchun. KITOBXON yoki
    // DOKON_OPERATOR noto'g'ri kelib qolsa (URL/eski link), o'z profiliga
    // yo'naltiramiz — admin panelini ko'rmaydi. role bo'sh (hali yuklanmagan)
    // bo'lsa tegmaymiz: noaniqlikda yolg'on redirect bermaymiz.
    if (role && !DASHBOARD_ROLES.includes(role)) {
      router.replace(`/${locale}/profile`);
    }
  }, [hydrated, isAuthenticated, accessToken, role, locale, pathname, router]);

  // Rol hali yo'q (anonim yoki profil yuklanmagan) bo'lsa menyu bo'sh qoladi.
  // MUASSASA_ADMIN menyusi muassasa turiga mos quriladi (/users/me →
  // institutionType): maktab direktori idora/OTM bo'limlarini ko'rmaydi.
  const path = dashboardPath(pathname);
  const groups = getNavGroups(role, user?.institutionType ?? null);
  const activeItem = groups.flatMap((g) => g.items).find((item) => isItemActive(item, path));
  const collapsible = groups.reduce((n, g) => n + g.items.length, 0) >= COLLAPSE_FROM;

  if (!hydrated || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-surface-muted flex items-center justify-center">
        <p className="text-sm text-slate-400">{t("loading")}</p>
      </div>
    );
  }

  // Rol darvozasi (render): noto'g'ri rol (KITOBXON/DOKON_OPERATOR) dashboard
  // kontentini umuman ko'rmaydi — useEffect yo'naltirgunча "yo'naltirilmoqda".
  if (role && !DASHBOARD_ROLES.includes(role)) {
    return (
      <div className="min-h-screen bg-surface-muted flex items-center justify-center">
        <p className="text-sm text-slate-400">{t("redirecting")}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Plan 05-04 Task 4 — silent FCM registrar (renders nothing). */}
      <FcmTokenRegistrar />

      <div className="md:flex">
        {/* Mobil backdrop — drawer ochiq bo'lsa */}
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 z-40 bg-black/40 md:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-hidden
            />
          )}
        </AnimatePresence>

        {/* Sidebar — mobil drawer (siljiydi), desktopda doimiy ustun */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-line flex flex-col transform transition-transform duration-200 ease-out md:sticky md:top-0 md:h-screen md:z-auto md:w-56 md:translate-x-0 md:shrink-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="p-4 border-b border-line flex items-center justify-between">
            <Link href={`/${locale}`} onClick={() => setSidebarOpen(false)} className="flex items-center gap-2.5">
              <LogoMark size={28} className="shrink-0" />
              <Wordmark className="text-base" />
              <span className="text-xs font-medium text-slate-400">{t("adminTag")}</span>
            </Link>
            <button
              onClick={() => setSidebarOpen(false)}
              aria-label={t("close")}
              className="md:hidden p-1 text-slate-400 hover:text-slate-700"
            >
              <Icon.close aria-hidden="true" size={ICON_SIZE.md} />
            </button>
          </div>

          <nav aria-label={t("menu")} className="flex-1 space-y-3 overflow-y-auto p-3">
            {groups.map((group, index) => {
              const links = group.items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  label={t(`items.${item.key}`)}
                  href={`/${locale}/dashboard${item.href ? `/${item.href}` : ""}`}
                  active={item === activeItem}
                  animate={!reduce}
                  onNavigate={() => setSidebarOpen(false)}
                />
              ));
              if (!group.key) return <div key="main" className="space-y-0.5">{links}</div>;
              const key = group.key;
              const title = t(`groups.${key}`);
              if (!collapsible) {
                return (
                  <div key={key} className="space-y-0.5">
                    <p className="px-3 pb-1 text-xs font-medium text-slate-400">{title}</p>
                    {links}
                  </div>
                );
              }
              // Joriy sahifa guruhi va birinchi ikki guruh ochiq turadi;
              // qo'lda bosilsa — foydalanuvchi tanlovi ustun.
              const hasActive = activeItem ? group.items.includes(activeItem) : false;
              const open = groupOpen[key] ?? (hasActive || index < 2);
              return (
                <div key={key}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setGroupOpen((prev) => ({ ...prev, [key]: !open }))}
                    className="flex min-h-9 w-full items-center justify-between rounded-lg px-3 text-xs font-medium text-slate-500 transition-colors hover:bg-surface-muted hover:text-slate-800"
                  >
                    {title}
                    <Icon.next
                      aria-hidden="true"
                      size={ICON_SIZE.xs}
                      className={`transition-transform ${open ? "rotate-90" : ""}`}
                    />
                  </button>
                  {open && <div className="mt-0.5 space-y-0.5">{links}</div>}
                </div>
              );
            })}
          </nav>

          <div className="p-3 border-t border-line">
            <Link
              href={`/${locale}/dashboard/profile`}
              onClick={() => setSidebarOpen(false)}
              className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-slate-500 hover:bg-surface-muted transition"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <Icon.reader aria-hidden="true" size={ICON_SIZE.sm} />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-semibold text-slate-900 truncate">
                  {user?.name ?? t("profile")}
                </span>
                <span className="text-xs text-slate-400 truncate">
                  {DASHBOARD_ROLES.includes(role) ? t(`roles.${role}`) : ""}
                </span>
              </span>
            </Link>

            <button
              onClick={handleLogout}
              className="mt-1 w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 transition"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <Icon.logout aria-hidden="true" size={ICON_SIZE.sm} />
              </span>
              {t("logout")}
            </button>
          </div>
        </aside>

        {/* Main ustun — yuqorida til/tema paneli (suzuvchi EMAS, top-bar ichida
            — endi sahifa tugmalarini bosmaydi). Chap tomonда mobil hamburger. */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-white border-b border-line px-4 h-14">
            <div className="flex items-center gap-3 md:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                aria-label={t("menu")}
                className="-ml-1 p-2 text-slate-700 hover:bg-surface-sunken rounded-lg"
              >
                <Icon.menu aria-hidden="true" size={ICON_SIZE.lg} />
              </button>
              <Link href={`/${locale}`} className="flex items-center gap-2.5">
                <LogoMark size={28} className="shrink-0" />
                <Wordmark className="text-base" />
                <span className="text-xs font-medium text-slate-400">{t("adminTag")}</span>
              </Link>
            </div>
            {/* Desktopda chap bo'sh — control o'ngga suriladi */}
            <div className="hidden md:block" />
            <LocaleThemeControl inline />
          </header>
          {role === "SUPER_ADMIN" && <SystemUpdateBanner />}
          {/* <main> ildiz layoutda bor — ikkinchisi skrinriderni chalg'itardi */}
          <div className="flex-1 overflow-x-hidden">
            {/* Bo'lim ichidagi sahifalar (masalan O'quvchilar → Arizalar →
                Jadidlar izidan) — DashboardPage bilan bir xil kenglikda. */}
            {activeItem?.tabs && (
              <nav
                aria-label={t("sectionTabs")}
                className="mx-auto flex max-w-6xl gap-5 overflow-x-auto border-b border-line px-4 pt-3 sm:px-6"
              >
                {activeItem.tabs.map((tab) => {
                  const active = isTabActive(tab, path);
                  return (
                    <Link
                      key={tab.href}
                      href={`/${locale}/dashboard/${tab.href}`}
                      aria-current={active ? "page" : undefined}
                      className={`-mb-px flex min-h-11 shrink-0 items-center border-b-2 text-sm font-medium transition-colors ${
                        active
                          ? "border-brand-600 text-brand-700"
                          : "border-transparent text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {t(`items.${tab.key}`)}
                    </Link>
                  );
                })}
              </nav>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function NavLink({
  item,
  label,
  href,
  active,
  animate,
  onNavigate,
}: {
  item: NavItem;
  label: string;
  href: string;
  active: boolean;
  animate: boolean;
  onNavigate: () => void;
}) {
  const ItemIcon = item.icon;
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
        active
          ? "text-brand-700"
          : "text-slate-600 hover:bg-surface-muted hover:text-slate-900"
      }`}
    >
      {/* Faol fon ALOHIDA qatlam va `layoutId` bilan — bo'limlar orasida
          o'tganda indikator sakramasdan siljiydi. */}
      {active && (
        <motion.span
          layoutId={animate ? "nav-active" : undefined}
          transition={EASE_MODAL}
          aria-hidden="true"
          className="absolute inset-0 rounded-lg bg-blue-50"
        />
      )}
      <ItemIcon
        aria-hidden="true"
        size={ICON_SIZE.md}
        strokeWidth={active ? 2.2 : 1.75}
        className="relative shrink-0"
      />
      <span className="relative leading-snug">{label}</span>
    </Link>
  );
}
