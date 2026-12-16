"use client";

import { useCallback, useRef } from "react";
import { useTranslations } from "next-intl";
import { Icon, ICON_SIZE } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { useBarcodeCamera } from "./useBarcodeCamera";

/** Bitta ISBN'ni o'qib yopiladigan skaner (kitob formasi). Ketma-ketlik uchun — BatchScan. */
export function IsbnBarcodeScanner({
  onDetected,
  onClose,
}: {
  onDetected: (code: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("BooksPanel.scanner");
  const done = useRef(false);
  const { videoRef, error, ready, restart } = useBarcodeCamera({
    onCode: useCallback(
      (code: string) => {
        if (done.current) return;
        done.current = true;
        navigator.vibrate?.(80);
        onDetected(code);
      },
      [onDetected],
    ),
  });

  return (
    <div className="space-y-2 rounded-xl border border-line bg-slate-950 p-2">
      <div className="relative overflow-hidden rounded-lg bg-black">
        <video ref={videoRef} playsInline muted className="aspect-video w-full object-cover" />
        {ready && !error && <BarcodeFrame />}
        {error && <CameraProblem error={error} onRetry={restart} />}
      </div>
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="flex items-center gap-1.5 text-xs text-slate-300">
          <Icon.info aria-hidden="true" size={ICON_SIZE.xs} />
          {t("hint")}
        </p>
        <Button type="button" size="sm" variant="secondary" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </div>
  );
}

/** Shtrix-kodni joylash uchun ramka. */
export function BarcodeFrame() {
  return (
    <div className="pointer-events-none absolute inset-x-[12%] top-1/2 h-24 -translate-y-1/2 rounded-md border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
      <div className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-red-500/80" />
    </div>
  );
}

export function CameraProblem({
  error,
  onRetry,
}: {
  error: "denied" | "unsupported" | "stopped";
  onRetry: () => void;
}) {
  const t = useTranslations("BooksPanel.scanner");
  return (
    <div
      role="alert"
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-sm text-white"
    >
      {t(error)}
      <Button type="button" size="sm" variant="secondary" onClick={onRetry}>
        {t("retry")}
      </Button>
    </div>
  );
}
