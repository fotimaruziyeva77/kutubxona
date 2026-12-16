"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { createBook, getAllBooks, lookupIsbn } from "@/lib/api/libraries";
import { fileToCoverDataUrl } from "@/lib/cover-image";
import {
  addScan,
  applyLookup,
  createRepeatGuard,
  guideToSource,
  isReady,
  loadDraft,
  settle,
  syncDraft,
  toIsbn13,
  type ScanRow,
} from "@/lib/scan-batch";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Icon, ICON_SIZE } from "@/components/ui/icon";
import { BarcodeFrame, CameraProblem } from "./IsbnBarcodeScanner";
import { useBarcodeCamera } from "./useBarcodeCamera";

const SAVE_TIMEOUT_MS = 30_000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errorInfo = (err: unknown) => {
  const res = (err as { response?: { status?: number; data?: { message?: string | string[] } } })?.response;
  const raw = res?.data?.message;
  return { status: res?.status, message: Array.isArray(raw) ? raw.join(", ") : raw };
};

/** Server "juda tez" desa (429) — kutib qayta urinadi: katta partiyada bu oddiy hol. */
async function patient<T>(run: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await run();
    } catch (err) {
      if (errorInfo(err).status !== 429 || i >= 5) throw err;
      await wait(15_000);
    }
  }
}

const inputClass =
  "h-10 w-full rounded-md border border-line-strong bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-surface-sunken";

/** Ketma-ket skanerlash: kamera ochiq turadi, kitoblar ro'yxatga yig'iladi, oxirida birdan saqlanadi. */
export function BatchScan({
  libraryId,
  libraryName,
  onClose,
  onSaved,
}: {
  libraryId: string;
  libraryName?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("BooksPanel.batchScan");
  const [rows, setRows] = useState<ScanRow[]>([]);
  const rowsRef = useRef<ScanRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [restored, setRestored] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [lastScan, setLastScan] = useState("");
  const [manual, setManual] = useState("");
  const [editing, setEditing] = useState<string[]>([]);
  const [coverFor, setCoverFor] = useState("");
  const alive = useRef(true);
  const guard = useRef(createRepeatGuard());
  const audio = useRef<AudioContext | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const fileForRef = useRef("");

  const commit = useCallback(
    (fn: (prev: ScanRow[]) => ScanRow[]) => {
      const prev = rowsRef.current;
      const next = fn(prev);
      rowsRef.current = next;
      setRows(next);
      return syncDraft(libraryId, prev, next);
    },
    [libraryId],
  );
  const patch = useCallback(
    (isbn: string, fn: (r: ScanRow) => ScanRow) =>
      commit((prev) => prev.map((r) => (r.isbn === isbn ? fn(r) : r))),
    [commit],
  );

  const lookup = useCallback(
    async (isbn: string) => {
      void patch(isbn, (r) => ({ ...r, lookup: "searching" }));
      try {
        const data = await patient(() => lookupIsbn(isbn));
        if (alive.current) void patch(isbn, (r) => applyLookup(r, data));
      } catch {
        if (alive.current) void patch(isbn, (r) => ({ ...r, lookup: "failed" }));
      }
    },
    [patch],
  );

  useEffect(() => {
    alive.current = true;
    let current = true;
    const retryFailed = () =>
      rowsRef.current.filter((r) => r.lookup === "failed").forEach((r) => void lookup(r.isbn));
    void loadDraft(libraryId).then((draft) => {
      if (!current) return;
      rowsRef.current = draft;
      setRows(draft);
      setRestored(draft.length);
      setLoaded(true);
      draft
        .filter((r) => r.lookup === "searching" || r.lookup === "failed")
        .forEach((r) => void lookup(r.isbn));
    });
    window.addEventListener("online", retryFailed);
    return () => {
      current = false;
      alive.current = false;
      window.removeEventListener("online", retryFailed);
    };
  }, [libraryId, lookup]);

  useEffect(
    () => () => {
      void audio.current?.close().catch(() => undefined);
      audio.current = null;
    },
    [],
  );

  const beep = (ok: boolean) => {
    navigator.vibrate?.(ok ? 80 : [60, 60, 60]);
    try {
      const ctx = (audio.current ??= new AudioContext());
      void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = ok ? 1200 : 300;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (ok ? 0.1 : 0.25));
    } catch {
      /* ovoz bo'lmasa ham skanerlash ishlayveradi */
    }
  };

  const add = (raw: string) => {
    const isbn = toIsbn13(raw);
    if (!isbn) {
      beep(false);
      setLastScan("");
      setNotice({ ok: false, text: t("notBook") });
      return false;
    }
    const isNew = !rowsRef.current.some((r) => r.isbn === isbn);
    void commit((prev) => addScan(prev, isbn, Date.now()));
    beep(true);
    setNotice(null);
    setLastScan(isbn);
    if (isNew) void lookup(isbn);
    return true;
  };

  const { videoRef, error, ready, restart } = useBarcodeCamera({
    scanning: loaded && !saving && !coverFor,
    onCode: (code) => {
      if (guard.current(code, Date.now())) add(code);
    },
  });

  const setCover = async (isbn: string, image: Blob) => {
    try {
      const coverUrl = await fileToCoverDataUrl(image);
      void patch(isbn, (r) => ({ ...r, coverUrl }));
      setNotice(null);
    } catch {
      setNotice({ ok: false, text: t("coverError") });
    }
  };

  const askCover = (isbn: string) => {
    if (ready && !error) {
      setCoverFor(isbn);
    } else {
      // Kamera yo'q (noutbuk, ruxsat berilmagan) — tayyor rasm tanlanadi.
      fileForRef.current = isbn;
      fileRef.current?.click();
    }
  };

  const takeCover = async () => {
    const video = videoRef.current;
    const box = boxRef.current?.getBoundingClientRect();
    const guideBox = guideRef.current?.getBoundingClientRect();
    if (!video?.videoWidth || !box || !guideBox) return;
    const src = guideToSource(
      { w: video.videoWidth, h: video.videoHeight },
      { w: box.width, h: box.height },
      { x: guideBox.left - box.left, y: guideBox.top - box.top, w: guideBox.width, h: guideBox.height },
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(src.w);
    canvas.height = Math.round(src.h);
    canvas.getContext("2d")?.drawImage(video, src.x, src.y, src.w, src.h, 0, 0, canvas.width, canvas.height);
    const isbn = coverFor;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
    setCoverFor("");
    if (blob) await setCover(isbn, blob);
  };

  const save = async () => {
    setSaving(true);
    setLastScan("");
    setCoverFor("");
    setNotice(null);
    let saved = 0;
    let copies = 0;
    let failed = 0;
    try {
      const fund = new Map(
        (await patient(() => getAllBooks(libraryId))).map((b) => [b.isbn.replace(/[-\s]/g, ""), b.totalCount]),
      );
      const queue = rowsRef.current
        .filter((r) => isReady(r) || r.baseline !== undefined)
        .map((r) => r.isbn)
        .reverse();
      for (const isbn of queue) {
        if (!alive.current) break;
        const have = fund.get(isbn) ?? 0;
        const before = rowsRef.current.find((r) => r.isbn === isbn);
        if (!before) continue;
        // Oldingi urinish javobsiz qolgan bo'lsa — u fondga yetib borganmi?
        const row = settle(before, have);
        if (!row) {
          await commit((prev) => prev.filter((r) => r.isbn !== isbn));
          saved++;
          copies += before.copies;
          continue;
        }
        if (!isReady(row)) {
          await patch(isbn, () => row);
          continue;
        }
        // "Yuborildi" belgisi so'rovdan OLDIN qurilmaga yoziladi.
        await patch(isbn, () => ({ ...row, baseline: have, sent: row.copies, error: undefined }));
        try {
          await patient(() =>
            createBook(
              {
                isbn,
                title: row.title.trim(),
                author: row.author.trim(),
                genre: row.genre,
                lang: row.lang,
                pages: row.pages,
                year: row.year,
                coverUrl: row.coverUrl,
                description: row.description,
                totalCount: row.copies,
                libraryId,
              },
              SAVE_TIMEOUT_MS,
            ),
          );
          await commit((prev) => prev.filter((r) => r.isbn !== isbn));
          saved++;
          copies += row.copies;
        } catch (err) {
          failed++;
          const { status, message } = errorInfo(err);
          // Server aniq rad etdi — fond o'zgarmagan, belgi olib tashlanadi.
          const rejected = status !== undefined && status < 500;
          await patch(isbn, (r) => ({
            ...r,
            error: (rejected && message) || t("rowFailed"),
            ...(rejected ? { baseline: undefined, sent: undefined } : {}),
          }));
          if (status === undefined) break; // aloqa yo'q — qolganlarini ham kutib o'tirmaymiz
        }
      }
      setNotice({
        ok: failed === 0,
        text: failed
          ? t("partly", { saved, left: rowsRef.current.length })
          : t("done", { saved, copies }),
      });
    } catch {
      setNotice({ ok: false, text: t("offline") });
    }
    setRestored(0);
    if (saved) onSaved();
    setSaving(false);
  };

  const readyCount = rows.filter((r) => isReady(r) || r.baseline !== undefined).length;
  const total = rows.reduce((n, r) => n + r.copies, 0);
  const incomplete = rows.length - readyCount;
  const coverRow = rows.find((r) => r.isbn === coverFor);
  // Nom keyinroq topiladi — yozuv qatordan olinadi, shunda o'zi yangilanadi.
  const lastRow = rows.find((r) => r.isbn === lastScan);
  const message =
    notice ??
    (lastRow
      ? { ok: true, text: t("added", { title: lastRow.title || lastRow.isbn, count: lastRow.copies }) }
      : null);

  return (
    <Modal
      open
      title={t("title")}
      onClose={() => {
        if (!saving) onClose();
      }}
      maxWidth="max-w-2xl"
      footer={
        <>
          <p className="self-center text-xs text-slate-600 sm:mr-auto">
            {t("summary", { titles: rows.length, copies: total })}
            {incomplete > 0 && (
              <span className="text-accent-700"> · {t("incomplete", { count: incomplete })}</span>
            )}
          </p>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            {t("close")}
          </Button>
          <Button
            type="button"
            onClick={() => void save()}
            isLoading={saving}
            disabled={saving || readyCount === 0}
          >
            {t("save", { count: readyCount })}
          </Button>
        </>
      }
    >
      <div className="sticky -top-4 z-10 -mx-6 -mt-4 border-b border-line bg-white px-6 pb-3 pt-4">
        <div
          ref={boxRef}
          className={`relative mx-auto overflow-hidden rounded-lg bg-black ${
            coverFor ? "aspect-[3/4] h-[46dvh] max-w-full" : "h-[26dvh] min-h-[150px] w-full"
          }`}
        >
          <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
          {ready && !error && !coverFor && !saving && <BarcodeFrame />}
          {ready && !error && coverFor && (
            <div
              ref={guideRef}
              className="pointer-events-none absolute left-1/2 top-1/2 aspect-[2/3] h-[90%] -translate-x-1/2 -translate-y-1/2 rounded border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]"
            />
          )}
          {error && <CameraProblem error={error} onRetry={restart} />}
        </div>

        {coverFor ? (
          <div className="mt-2 space-y-2">
            <p className="text-center text-sm text-slate-600">
              {t("coverHint", { title: coverRow?.title || coverFor })}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setCoverFor("")}>
                {t("cancel")}
              </Button>
              <Button type="button" className="flex-1 gap-1.5" onClick={() => void takeCover()}>
                <Icon.camera aria-hidden="true" size={ICON_SIZE.sm} />
                {t("shoot")}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p
              role="status"
              className={`mt-2 min-h-5 text-sm ${
                message ? `font-medium ${message.ok ? "text-green-700" : "text-red-700"}` : "text-slate-600"
              }`}
            >
              {message?.text ?? (restored > 0 ? t("restored", { count: restored }) : t("hint"))}
            </p>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (manual.trim() && add(manual)) setManual("");
              }}
            >
              <input
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                autoComplete="off"
                disabled={saving || !loaded}
                aria-label={t("manual")}
                placeholder={t("manual")}
                className={inputClass}
              />
              <Button type="submit" variant="outline" disabled={saving || !loaded || !manual.trim()}>
                {t("add")}
              </Button>
            </form>
          </>
        )}
      </div>

      {libraryName && <p className="mt-3 truncate text-xs text-slate-500">{t("into", { name: libraryName })}</p>}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void setCover(fileForRef.current, file);
        }}
      />

      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const searching = r.lookup === "searching";
          const form = !searching && (r.lookup !== "found" || !r.author.trim() || editing.includes(r.isbn));
          return (
            <li key={r.isbn} className="flex gap-3 py-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => askCover(r.isbn)}
                aria-label={`${t("cover")}: ${r.title || r.isbn}`}
                className="flex h-[84px] w-14 shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded border border-line bg-surface-sunken text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                {r.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.coverUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <>
                    <Icon.camera aria-hidden="true" size={ICON_SIZE.md} />
                    <span className="text-[11px] leading-tight">{t("cover")}</span>
                  </>
                )}
              </button>
              <div className="min-w-0 flex-1 space-y-2">
                {form ? (
                  <>
                    {r.lookup !== "found" && !isReady(r) && (
                      <p className="text-xs text-accent-700">
                        {t(r.lookup === "failed" ? "lookupFailed" : "missing")}
                      </p>
                    )}
                    {(
                      [
                        ["title", t("bookTitle")],
                        ["author", t("author")],
                      ] as const
                    ).map(([key, label]) => (
                      <input
                        key={key}
                        value={r[key]}
                        disabled={saving}
                        aria-label={`${label}: ${r.isbn}`}
                        placeholder={label}
                        onChange={(e) => {
                          const value = e.target.value;
                          // Yozayotganda forma yopilib qolmasin (muallifning birinchi harfidan keyin).
                          setEditing((list) => (list.includes(r.isbn) ? list : [...list, r.isbn]));
                          void patch(r.isbn, (x) => ({ ...x, [key]: value }));
                        }}
                        className={inputClass}
                      />
                    ))}
                  </>
                ) : (
                  <div className="flex items-start gap-1">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-slate-900">
                        {searching ? t("searching") : r.title}
                      </p>
                      <p className="text-sm text-slate-600">{r.author}</p>
                    </div>
                    {!searching && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={saving}
                        aria-label={`${t("edit")}: ${r.title}`}
                        onClick={() => setEditing((list) => [...list, r.isbn])}
                      >
                        <Icon.edit aria-hidden="true" size={ICON_SIZE.sm} />
                      </Button>
                    )}
                  </div>
                )}
                {r.error && <p className="text-xs text-red-700">{r.error}</p>}
                <div className="flex items-center gap-1">
                  <span className="mr-auto truncate text-xs tabular-nums text-slate-500">{r.isbn}</span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    disabled={saving || r.copies <= 1}
                    aria-label={`${t("less")}: ${r.title || r.isbn}`}
                    onClick={() => void patch(r.isbn, (x) => ({ ...x, copies: Math.max(1, x.copies - 1) }))}
                  >
                    −
                  </Button>
                  <span className="w-8 text-center text-sm font-semibold tabular-nums" data-testid="copies">
                    {r.copies}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    disabled={saving}
                    aria-label={`${t("more")}: ${r.title || r.isbn}`}
                    onClick={() => void patch(r.isbn, (x) => ({ ...x, copies: x.copies + 1 }))}
                  >
                    +
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={saving}
                    aria-label={`${t("remove")}: ${r.title || r.isbn}`}
                    onClick={() => {
                      if (coverFor === r.isbn) setCoverFor("");
                      void commit((prev) => prev.filter((x) => x.isbn !== r.isbn));
                    }}
                  >
                    <Icon.delete aria-hidden="true" size={ICON_SIZE.sm} />
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {loaded && rows.length === 0 && (
        <p className="py-6 text-center text-sm text-slate-500">{t("empty")}</p>
      )}
    </Modal>
  );
}
