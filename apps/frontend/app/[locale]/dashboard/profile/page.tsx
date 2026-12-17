"use client";

/**
 * Xodim profili (admin, direktor, kutubxonachi, ...).
 *
 * NEGA ALOHIDA: ilgari kabinetdagi profil tugmasi kitobxon sahifasiga
 * (`/profile`) olib borardi — direktorga "1-daraja", yillik kitob maqsadi
 * chiqardi, roli esa hech qayerda yozilmasdi va kabinet menyusi yo'qolardi.
 * Xodim o'zi ham kitob o'qisa, kitoblari o'sha sahifada qoladi (pastdagi havola).
 */

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { usersApi } from "@/lib/api/users";
import { useAuthStore } from "@/store/auth.store";
import { DashboardPage, PageHeader, Panel } from "@/components/dashboard/ui";
import { ReaderSettings } from "@/components/reader/ReaderSettings";
import { ErrorState } from "@/components/ui/error-state";
import { PageSpinner } from "@/components/ui/spinner";
import { Icon, ICON_SIZE } from "@/components/ui/icon";

interface Me {
  id: string;
  name: string;
  phone: string;
  role: string;
}

export default function StaffProfilePage() {
  const t = useTranslations("StaffProfile");
  const nav = useTranslations("DashboardNav");
  const locale = useLocale();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [toast, setToast] = useState<string | null>(null);

  const { data: me, isLoading, isError, refetch } = useQuery({
    queryKey: ["staff-profile"],
    queryFn: async () => (await usersApi.getMe()).data as Me,
    enabled: !!accessToken,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  // Menyu pastidagi ism ham darhol yangilansin.
  const onNameSaved = (name: string) => {
    const { user, setUser } = useAuthStore.getState();
    if (user) setUser({ ...user, name });
    void refetch();
  };

  return (
    <DashboardPage>
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}

      <PageHeader icon={Icon.reader} title={nav("profile")} subtitle={t("subtitle")} />

      {isError ? (
        <ErrorState message={t("loadError")} onRetry={() => void refetch()} />
      ) : isLoading || !me ? (
        <PageSpinner />
      ) : (
        <>
          <Panel>
            <dl className="grid gap-5 sm:grid-cols-3">
              {[
                { label: t("name"), value: me.name },
                { label: t("role"), value: nav(`roles.${me.role}`) },
                { label: t("phone"), value: me.phone },
              ].map(({ label, value }) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-1 break-words text-base font-semibold text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <ReaderSettings
            name={me.name}
            staff
            onNameSaved={onNameSaved}
            onToast={showToast}
          />

          <Link
            href={`/${locale}/profile`}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-600 hover:underline"
          >
            <Icon.book aria-hidden="true" size={ICON_SIZE.sm} />
            {t("myReading")}
          </Link>
        </>
      )}
    </DashboardPage>
  );
}
