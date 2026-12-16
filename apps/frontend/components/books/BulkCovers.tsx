"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { getBooks, updateBook, type Book } from "@/lib/api/libraries";
import { fileToCoverDataUrl, nameKey } from "@/lib/cover-image";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Icon, ICON_SIZE } from "@/components/ui/icon";

type Row = {
  id: string;
  fileName: string;
  preview: string;
  bookId: string;
  state: "ready" | "saved" | "failed" | "bad";
};

/** Fondning hammasi kerak: fayl nomi istalgan kitobga mos kelishi mumkin. */
async function fetchAllBooks(libraryId: string): Promise<Book[]> {
  const all: Book[] = [];
  for (let page = 1; page <= 50; page++) {
    const r = await getBooks({ libraryId, page, limit: 200, lite: true });
    all.push(...r.data);
    if (r.data.length === 0 || all.length >= r.total) break;
  }
  return all;
}

/** ISBN yoki nom bo'yicha AYNAN moslik. Ikki kitobga mos kelsa — tanlanmaydi. */
export function matchBook(fileName: string, books: Pick<Book, "id" | "isbn" | "title">[]): string {
  const key = nameKey(fileName);
  if (!key) return "";
  const byIsbn = books.filter((b) => b.isbn && nameKey(b.isbn) === key);
  if (byIsbn.length === 1) return byIsbn[0].id;
  const byTitle = books.filter((b) => nameKey(b.title) === key);
  return byTitle.length === 1 ? byTitle[0].id : "";
}

export function BulkCovers({
  libraryId,
  onClose,
  onSaved,
}: {
  libraryId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("BooksPanel.bulkCovers");
  const inputRef = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const query = useQuery({
    queryKey: ["books", "bulk-covers", libraryId],
    queryFn: () => fetchAllBooks(libraryId),
  });
  const books = useMemo(() => query.data ?? [], [query.data]);
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const add = async (files: File[]) => {
    setBusy(true);
    setDone(false);
    const used = new Set(rows.map((r) => r.bookId).filter(Boolean));
    for (const file of files) {
      const row: Row = {
        id: crypto.randomUUID(),
        fileName: file.name,
        preview: "",
        bookId: "",
        state: "bad",
      };
      try {
        row.preview = await fileToCoverDataUrl(file);
        row.state = "ready";
        const hit = matchBook(file.name, books);
        if (hit && !used.has(hit)) {
          row.bookId = hit;
          used.add(hit);
        }
      } catch {
        // Ochilmagan fayl ro'yxatda "bad" holatida ko'rinadi.
      }
      if (!alive.current) return;
      setRows((prev) => [...prev, row]);
    }
    setBusy(false);
  };

  const counts = new Map<string, number>();
  rows.forEach((r) => r.bookId && counts.set(r.bookId, (counts.get(r.bookId) ?? 0) + 1));
  const isDuplicate = (r: Row) => !!r.bookId && (counts.get(r.bookId) ?? 0) > 1;
  const pending = rows.filter(
    (r) => (r.state === "ready" || r.state === "failed") && r.bookId && !isDuplicate(r),
  );

  const save = async () => {
    setBusy(true);
    let savedAny = false;
    for (const r of pending) {
      let state: Row["state"] = "saved";
      try {
        await updateBook(r.bookId, { coverUrl: r.preview });
        savedAny = true;
      } catch {
        state = "failed";
      }
      if (alive.current) setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, state } : x)));
    }
    if (savedAny) onSaved();
    if (!alive.current) return;
    setBusy(false);
    setDone(true);
  };

  const ok = rows.filter((r) => r.state === "saved").length;
  const bad = rows.filter((r) => r.state === "failed").length;

  return (
    <Modal
      open
      title={t("title")}
      onClose={onClose}
      maxWidth="max-w-2xl"
      footer={
        <>
          {done && (
            <span role="status" className="self-center text-xs text-slate-600 sm:mr-auto">
              {t("done", { ok, bad })}
            </span>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            {t("close")}
          </Button>
          <Button type="button" onClick={save} isLoading={busy} disabled={busy || pending.length === 0}>
            {t("start", { count: pending.length })}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{t("hint")}</p>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void add(files);
        }}
      />
      <Button
        type="button"
        variant="outline"
        className="mt-4 gap-1.5"
        isLoading={query.isPending}
        disabled={busy || !query.isSuccess}
        onClick={() => inputRef.current?.click()}
      >
        <Icon.add aria-hidden="true" size={ICON_SIZE.sm} />
        {t("pick")}
      </Button>
      {query.isError && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {t("loadError")}
        </p>
      )}

      <ul className="mt-4 divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-3">
            <div className="flex h-[72px] w-12 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-sunken">
              {r.preview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.preview} alt="" className="max-h-full max-w-full" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-slate-500">{r.fileName}</p>
              {r.state === "bad" ? (
                <p className="mt-1 text-sm text-red-700">{t("badImage")}</p>
              ) : (
                <select
                  aria-label={`${t("choose")}: ${r.fileName}`}
                  value={r.bookId}
                  disabled={busy || r.state === "saved"}
                  onChange={(e) => {
                    const bookId = e.target.value;
                    setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, bookId } : x)));
                  }}
                  className="mt-1 h-10 w-full rounded-md border border-line-strong bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-surface-sunken"
                >
                  <option value="">{t("choose")}</option>
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} — {b.author}
                    </option>
                  ))}
                </select>
              )}
              {isDuplicate(r) ? (
                <p className="mt-1 text-xs text-red-700">{t("duplicate")}</p>
              ) : r.state === "saved" ? (
                <p className="mt-1 text-xs font-medium text-green-700">{t("saved")}</p>
              ) : r.state === "failed" ? (
                <p className="mt-1 text-xs text-red-700">{t("failed")}</p>
              ) : r.state === "ready" && byId.get(r.bookId)?.coverUrl ? (
                <p className="mt-1 text-xs text-slate-500">{t("replace")}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
