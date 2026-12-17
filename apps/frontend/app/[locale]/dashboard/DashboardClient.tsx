"use client";

// Plan 05-02 Task 3 (STAT-02) — SSR-prefetch qilingan statistikani `useQuery`
// `initialData` sifatida iste'mol qiluvchi klient komponenti.
//
// DIZAYN QAYTA ISHLANDI (DESIGN.md): emoji + gradient + rangli soya o'rniga
// lucide ikonkalari, yumshoq kartalar va motion kirish animatsiyasi. Bu panel
// har kuni administratorlar oldida turadi — u tinch, o'qishga qulay va bir
// qarashda tushunarli bo'lishi kerak.

import { useQuery } from "@tanstack/react-query";
import { fmtNumber } from "@/lib/format";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { apiClient } from "@/lib/api-client";
import { responseErrorMessage } from "@/lib/api-error";
import { useAuthStore } from "@/store/auth.store";
import { getViloyatlar, getTumanlar } from "@/lib/api/geo";
import { Icon, ICON_SIZE, type LucideIcon } from "@/components/ui/icon";
import { ALERT_TYPE_LABELS } from "@/lib/alert-types.const";
import { SkeletonStatGrid } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import {
  BarRow,
  DashboardPage,
  PageHeader,
  Panel,
  StatCard,
  StatGrid,
} from "@/components/dashboard/ui";

type NationalStats = {
  users: { total: number; active30d: number; newThisMonth: number; byGender: Record<string, number> };
  libraries: { total: number; byType: Record<string, number> };
  books: { total: number; available: number };
  transactions: { thisMonth: number; lastMonth: number; returned: number; growth: number };
  readingIndex: { national: number };
};

type Alert = {
  id: string;
  scope: string;
  issueType: string;
  severity: string;
  analysis: string;
  recommendation: string;
  createdAt: string;
};

async function fetchNationalStats(): Promise<NationalStats> {
  const res = await apiClient("/admin/stats/national");
  if (!res.ok) throw new Error(await responseErrorMessage(res));
  return res.json();
}

async function fetchAlerts(): Promise<Alert[]> {
  const res = await apiClient("/admin/alerts?limit=5");
  if (!res.ok) return [];
  return res.json();
}

// RBAC geo-scoping (Audit 2026-06) — /admin/stats/national SUPER_ADMIN-only.
// VILOYAT/TUMAN adminlar o'z hududini /admin/stats/viloyat|tuman/:id orqali oladi.
type ScopedStats = {
  libraries: number;
  users: number;
  transactions30d?: number;
  transactionsThisMonth?: number;
  readingIndex: number;
  activeAlerts?: number;
};

async function fetchScopedStats(url: string): Promise<ScopedStats> {
  const res = await apiClient(url);
  if (!res.ok) throw new Error(await responseErrorMessage(res));
  return res.json();
}

const fmt = (n: number) => fmtNumber(n);

const LIBRARY_TYPES = ["GOV", "SCH", "UNI", "ORG", "MAH"];

const SEV_STYLE: Record<string, { wrap: string; icon: LucideIcon; tone: string }> = {
  HIGH: { wrap: "bg-red-50 border-red-200", icon: Icon.warning, tone: "text-red-600" },
  MEDIUM: { wrap: "bg-amber-50 border-amber-200", icon: Icon.warning, tone: "text-accent-600" },
  LOW: { wrap: "bg-blue-50 border-brand-200", icon: Icon.info, tone: "text-brand-600" },
};

export default function DashboardClient({ initialStats }: { initialStats: NationalStats | null }) {
  const locale = useLocale();
  const t = useTranslations("DashboardHome");
  const nav = useTranslations("DashboardNav.items");
  const { user } = useAuthStore();
  const role = user?.role ?? "";
  const scopeKind: "national" | "viloyat" | "tuman" =
    role === "VILOYAT_ADMIN" ? "viloyat" : role === "TUMAN_ADMIN" ? "tuman" : "national";
  const myViloyatId = user?.address?.viloyatId ?? "";
  const myTumanId = user?.address?.tumanId ?? "";

  const {
    data: stats,
    isLoading: statsLoading,
    isError: statsError,
    error: statsErr,
    refetch: refetchStats,
    isFetching: statsFetching,
  } = useQuery({
    queryKey: ["national-stats"],
    queryFn: fetchNationalStats,
    staleTime: 300_000,
    enabled: scopeKind === "national",
    initialData: initialStats ?? undefined,
  });

  const {
    data: scoped,
    isLoading: scopedLoading,
    isError: scopedError,
    error: scopedErr,
    refetch: refetchScoped,
    isFetching: scopedFetching,
  } = useQuery({
    queryKey: ["home-scoped-stats", scopeKind, myViloyatId, myTumanId],
    queryFn: () =>
      fetchScopedStats(
        scopeKind === "viloyat"
          ? `/admin/stats/viloyat/${myViloyatId}`
          : `/admin/stats/tuman/${myTumanId}`,
      ),
    enabled:
      (scopeKind === "viloyat" && !!myViloyatId) ||
      (scopeKind === "tuman" && !!myTumanId),
    staleTime: 300_000,
  });

  const { data: viloyatList = [] } = useQuery({
    queryKey: ["dash-viloyat-list"],
    queryFn: getViloyatlar,
    enabled: scopeKind !== "national",
    staleTime: 60 * 60 * 1000,
  });
  const { data: tumanList = [] } = useQuery({
    queryKey: ["dash-tuman-list", myViloyatId],
    queryFn: () => getTumanlar(myViloyatId),
    enabled: scopeKind === "tuman" && !!myViloyatId,
    staleTime: 60 * 60 * 1000,
  });

  // ── Tier admin uchun hududiy bosh panel ──
  if (scopeKind !== "national") {
    const regionName =
      scopeKind === "viloyat"
        ? viloyatList.find((v) => v.id === myViloyatId)?.name
        : tumanList.find((t) => t.id === myTumanId)?.name;
    return (
      <ScopedHome
        locale={locale}
        scopeKind={scopeKind}
        regionName={regionName}
        data={scoped}
        loading={scopedLoading}
        isError={scopedError}
        errorMessage={(scopedErr as Error)?.message}
        onRetry={() => refetchScoped()}
        isRetrying={scopedFetching}
      />
    );
  }

  const txGrowth = stats?.transactions.growth ?? 0;
  const linkLabel = (key: string) => (key === "top100" ? t("top100") : nav(key));

  return (
    <DashboardPage>
      <PageHeader
        title={nav("home")}
        subtitle={t("subtitleNational")}
        icon={Icon.household}
        action={
          <FullStatsLink locale={locale} />
        }
      />

      {statsLoading && !initialStats ? (
        <SkeletonStatGrid count={4} />
      ) : statsError ? (
        <ErrorState
          message={(statsErr as Error)?.message ?? t("loadError")}
          onRetry={() => refetchStats()}
          isRetrying={statsFetching}
        />
      ) : (
        <>
          <StatGrid cols={4}>
            <StatCard
              icon={Icon.readers}
              label={t("readers")}
              value={stats ? fmt(stats.users.total) : "—"}
              sub={stats ? t("readersActive", { count: fmt(stats.users.active30d) }) : undefined}
            />
            <StatCard
              icon={Icon.library}
              label={t("libraries")}
              value={stats ? fmt(stats.libraries.total) : "—"}
              sub={stats ? t("booksAvailable", { count: fmt(stats.books.available) }) : undefined}
            />
            <StatCard
              icon={Icon.refresh}
              label={t("txThisMonth")}
              value={stats ? fmt(stats.transactions.thisMonth) : "—"}
              trend={txGrowth}
              sub={txGrowth !== 0 ? t("vsLastMonth") : undefined}
            />
            <StatCard
              icon={Icon.index}
              label={t("readingIndex")}
              value={stats ? stats.readingIndex.national : "—"}
              sub={t("readingIndexSub")}
            />
          </StatGrid>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Kutubxona tiplari */}
            {stats?.libraries.byType && (
              <Panel title={t("byType")} icon={Icon.library}>
                <div className="space-y-3">
                  {stats.libraries.total === 0 && (
                    <p className="text-sm text-slate-500">{t("noLibraries")}</p>
                  )}
                  {Object.entries(stats.libraries.byType).map(([type, count]) => {
                    const pct = stats.libraries.total > 0
                      ? Math.round((count / stats.libraries.total) * 100) : 0;
                    return (
                      <BarRow
                        key={type}
                        label={LIBRARY_TYPES.includes(type) ? t(`types.${type}`) : type}
                        value={fmt(count)}
                        pct={pct}
                      />
                    );
                  })}
                </div>
              </Panel>
            )}

            {/* Gender taqsimoti */}
            {stats?.users.byGender && (
              <Panel title={t("gender")} icon={Icon.readers}>
                <div className="space-y-4">
                  {[
                    { key: "MALE", label: t("male"), color: "bg-brand-500" },
                    { key: "FEMALE", label: t("female"), color: "bg-pink-500" },
                  ].map(({ key, label, color }) => {
                    const count = stats.users.byGender[key] ?? 0;
                    const total = (stats.users.byGender.MALE ?? 0) + (stats.users.byGender.FEMALE ?? 0);
                    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                    return (
                      <BarRow
                        key={key}
                        label={label}
                        value={`${pct}% · ${fmt(count)}`}
                        pct={pct}
                        color={color}
                      />
                    );
                  })}
                </div>
                <div className="mt-4 flex justify-between border-t border-line pt-4 text-sm">
                  <span className="text-slate-500">{t("newThisMonth")}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-green-600">
                    <Icon.trendUp aria-hidden="true" size={ICON_SIZE.xs} />
                    {fmt(stats.users.newThisMonth)}
                  </span>
                </div>
              </Panel>
            )}

            {/* Tezkor havolalar */}
            <Panel title={t("quickLinks")} icon={Icon.sparkle}>
              <div className="space-y-1.5">
                {QUICK_LINKS.map((link) => (
                  <QuickLink key={link.href} locale={locale} {...link} label={linkLabel(link.name)} />
                ))}
              </div>
            </Panel>
          </div>
        </>
      )}

      <AlertsBlock locale={locale} />
    </DashboardPage>
  );
}

// ── Tier admin (VILOYAT/TUMAN) hududiy bosh panel ──
function ScopedHome({
  locale,
  scopeKind,
  regionName,
  data,
  loading,
  isError,
  errorMessage,
  onRetry,
  isRetrying,
}: {
  locale: string;
  scopeKind: "viloyat" | "tuman";
  regionName?: string;
  data: ScopedStats | undefined;
  loading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const t = useTranslations("DashboardHome");
  const nav = useTranslations("DashboardNav.items");
  const linkLabel = (key: string) => (key === "top100" ? t("top100") : nav(key));
  const tx = data?.transactions30d ?? data?.transactionsThisMonth ?? 0;
  return (
    <DashboardPage>
      <PageHeader
        title={nav("home")}
        subtitle={t("subtitleRegion")}
        icon={Icon.household}
        badge={
          regionName
            ? { label: regionName, sub: scopeKind === "tuman" ? t("scopeTuman") : t("scopeViloyat") }
            : undefined
        }
        action={
          <FullStatsLink locale={locale} />
        }
      />

      {loading && !data ? (
        <SkeletonStatGrid count={4} />
      ) : isError ? (
        <ErrorState
          message={errorMessage ?? t("loadError")}
          onRetry={onRetry}
          isRetrying={isRetrying}
        />
      ) : (
        <StatGrid cols={4}>
          <StatCard icon={Icon.readers} label={t("readers")} value={data ? fmt(data.users) : "—"} />
          <StatCard icon={Icon.library} label={t("libraries")} value={data ? fmt(data.libraries) : "—"} sub={t("active")} />
          <StatCard icon={Icon.refresh} label={scopeKind === "tuman" ? t("txThisMonth") : t("tx30d")} value={data ? fmt(tx) : "—"} />
          <StatCard icon={Icon.index} label={t("readingIndex")} value={data ? data.readingIndex : "—"} sub={t("readingIndexSub")} />
        </StatGrid>
      )}

      <Panel title={t("quickLinks")} icon={Icon.sparkle}>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {SCOPED_QUICK_LINKS.map((link) => (
            <QuickLink key={link.href} locale={locale} {...link} label={linkLabel(link.name)} />
          ))}
        </div>
      </Panel>

      <AlertsBlock locale={locale} />
    </DashboardPage>
  );
}

function FullStatsLink({ locale }: { locale: string }) {
  const t = useTranslations("DashboardHome");
  return (
    <Link
      href={`/${locale}/dashboard/stats`}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 motion-reduce:active:scale-100"
    >
      {t("fullStats")}
      <Icon.next aria-hidden="true" size={ICON_SIZE.sm} />
    </Link>
  );
}

function AlertsBlock({ locale }: { locale: string }) {
  const t = useTranslations("DashboardHome");
  const { data: alerts = [] } = useQuery({
    queryKey: ["smart-alerts"],
    queryFn: fetchAlerts,
    staleTime: 60_000,
  });
  if (alerts.length === 0) return null;
  return (
    <Panel
      title={t("activeAlerts")}
      icon={Icon.bell}
      badge={String(alerts.length)}
      action={
        <Link
          href={`/${locale}/dashboard/alerts`}
          className="text-xs font-medium text-brand-600 hover:underline"
        >
          {t("all")}
        </Link>
      }
    >
      <div className="space-y-2">
        {alerts.slice(0, 3).map((alert) => {
          const sv = SEV_STYLE[alert.severity] ?? SEV_STYLE.LOW;
          const SvIcon = sv.icon;
          return (
            <div
              key={alert.id}
              className={`flex items-start gap-3 rounded-lg border p-3 ${sv.wrap}`}
            >
              <SvIcon aria-hidden="true" size={ICON_SIZE.sm} strokeWidth={2} className={`mt-0.5 shrink-0 ${sv.tone}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">
                  {/* Xom enum ("RI_DROPPED") o'rniga tayyor o'zbekcha yorliq;
                      xaritada bo'lmagan yangi tur o'qilishi mumkin matnga
                      yumshatiladi. */}
                  {ALERT_TYPE_LABELS[alert.issueType]?.uz
                    ?? alert.issueType.replace(/_/g, " ").toLowerCase().replace(/^./, (c: string) => c.toUpperCase())}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">{alert.analysis}</p>
              </div>
              <span className="ml-auto shrink-0 text-xs text-slate-400">
                {new Date(alert.createdAt).toLocaleDateString("uz-UZ")}
              </span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function QuickLink({
  locale,
  href,
  icon: LinkIcon,
  label,
}: {
  locale: string;
  href: string;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <Link
      href={`/${locale}/${href}`}
      className="group flex items-center gap-3 rounded-lg border border-line bg-white p-3 transition-colors hover:border-line-strong hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
        <LinkIcon aria-hidden="true" size={ICON_SIZE.sm} strokeWidth={1.75} />
      </span>
      <span className="text-sm font-medium text-slate-700 group-hover:text-brand-600">
        {label}
      </span>
      <Icon.next
        aria-hidden="true"
        size={ICON_SIZE.sm}
        className="ml-auto text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600"
      />
    </Link>
  );
}

// `name` — DashboardNav.items kaliti (menyudagi nom bilan bir xil).
const QUICK_LINKS: { name: string; href: string; icon: LucideIcon }[] = [
  { name: "libraries", href: "dashboard/libraries", icon: Icon.library },
  { name: "transactions", href: "dashboard/transactions", icon: Icon.refresh },
  { name: "pending", href: "dashboard/users/pending", icon: Icon.pending },
  { name: "accounts", href: "dashboard/accounts", icon: Icon.shield },
  { name: "top100", href: "top", icon: Icon.trophy },
];

const SCOPED_QUICK_LINKS: { name: string; href: string; icon: LucideIcon }[] = [
  { name: "libraries", href: "dashboard/libraries", icon: Icon.library },
  { name: "families", href: "dashboard/family", icon: Icon.family },
  { name: "alerts", href: "dashboard/alerts", icon: Icon.bell },
  { name: "top100", href: "top", icon: Icon.trophy },
];
