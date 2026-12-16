import Dexie, { type Table } from "dexie";

/**
 * Ketma-ket skanerlash: shtrix-kodlar ro'yxatga yig'iladi, oxirida birdan
 * saqlanadi. Bu fayl — mantiq va qurilmadagi qoralama; ekran BatchScan.tsx da.
 */
export type ScanRow = {
  isbn: string;
  title: string;
  author: string;
  genre: string;
  lang: string;
  pages: number;
  year: number;
  coverUrl: string;
  description: string;
  copies: number;
  /** searching — qidirilmoqda; found/missing — natija; failed — aloqa bo'lmadi. */
  lookup: "searching" | "found" | "missing" | "failed";
  /** Tartib: oxirgi skaner qilingan tepada turadi. */
  at: number;
  /**
   * Saqlashga yuborilishidan OLDIN fondda nechta nusxa bo'lgani. To'lgan bo'lsa —
   * so'rov ketgan, javobi noma'lum: qayta yuborishdan oldin fond tekshiriladi,
   * aks holda bitta kitob ikki marta qo'shilib qolardi.
   */
  baseline?: number;
  /** O'sha so'rovda yuborilgan nusxalar soni (keyin yana skaner qilingan bo'lishi mumkin). */
  sent?: number;
  error?: string;
};

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  const sum = [...code].reduce((acc, ch, i) => acc + Number(ch) * (i % 2 === 0 ? 1 : 3), 0);
  return sum % 10 === 0;
}

/** Qo'lda/USB-skanerda kiritilgan ISBN-10/13 → ISBN-13. Kitob ISBN'i bo'lmasa — null. */
export function toIsbn13(raw: string): string | null {
  const s = raw.replace(/[-\s]/g, "").toUpperCase();
  if (/^97[89]/.test(s) && isValidEan13(s)) return s;
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((acc, ch, i) => acc + (ch === "X" ? 10 : Number(ch)) * (10 - i), 0);
    if (sum % 11 !== 0) return null;
    const body = "978" + s.slice(0, 9);
    for (let d = 0; d < 10; d++) if (isValidEan13(body + d)) return body + d;
  }
  return null;
}

/**
 * Kamera bitta kitobni sekundiga bir necha marta o'qiydi. Kod kadrdan
 * `gapMs` davomida yo'qolmaguncha u o'sha bitta kitob hisoblanadi.
 */
export function createRepeatGuard(gapMs = 2500) {
  const seen = new Map<string, number>();
  return (code: string, now: number): boolean => {
    const last = seen.get(code);
    seen.set(code, now);
    return last === undefined || now - last > gapMs;
  };
}

export function addScan(rows: ScanRow[], isbn: string, now: number): ScanRow[] {
  const old = rows.find((r) => r.isbn === isbn);
  const row: ScanRow = old
    ? { ...old, copies: old.copies + 1, at: now }
    : {
        isbn, title: "", author: "", genre: "", lang: "uz", pages: 0, year: 0,
        coverUrl: "", description: "", copies: 1, lookup: "searching", at: now,
      };
  return [row, ...rows.filter((r) => r.isbn !== isbn)];
}

export type LookupData = Partial<
  Pick<ScanRow, "title" | "author" | "genre" | "lang" | "pages" | "year" | "coverUrl" | "description">
> | null;

/** Topilgan ma'lumot faqat BO'SH maydonni to'ldiradi: qo'lda yozilgani o'zgarmaydi. */
export function applyLookup(row: ScanRow, d: LookupData): ScanRow {
  if (!d?.title) return { ...row, lookup: "missing" };
  return {
    ...row,
    title: row.title || d.title,
    author: row.author || d.author || "",
    genre: row.genre || d.genre || "",
    lang: d.lang || row.lang,
    pages: row.pages || d.pages || 0,
    year: row.year || d.year || 0,
    coverUrl: row.coverUrl || d.coverUrl || "",
    description: row.description || d.description || "",
    lookup: "found",
  };
}

export const isReady = (r: ScanRow) => !!r.title.trim() && !!r.author.trim();

/**
 * Javobi noma'lum qolgan so'rovni fonddagi hozirgi nusxalar (`have`) bilan
 * solishtiradi. Yetib borgan bo'lsa yuborilgan nusxalar ayriladi; hech narsa
 * qolmasa — null (qator to'liq saqlangan).
 */
export function settle(r: ScanRow, have: number): ScanRow | null {
  if (r.baseline === undefined) return r;
  const sent = r.sent ?? r.copies;
  const left = have >= r.baseline + sent ? r.copies - sent : r.copies;
  return left > 0 ? { ...r, copies: left, baseline: undefined, sent: undefined } : null;
}

/**
 * `object-cover` bilan ko'rsatilgan videoda ekrandagi ramkaga mos keladigan
 * asl piksellar. Barcha o'lchamlar video qutisiga nisbatan.
 */
export function guideToSource(
  video: { w: number; h: number },
  box: { w: number; h: number },
  guide: { x: number; y: number; w: number; h: number },
) {
  const scale = Math.max(box.w / video.w, box.h / video.h);
  const offX = (video.w * scale - box.w) / 2;
  const offY = (video.h * scale - box.h) / 2;
  return {
    x: (guide.x + offX) / scale,
    y: (guide.y + offY) / scale,
    w: guide.w / scale,
    h: guide.h / scale,
  };
}

// ── Qoralama: telefon o'chsa yoki sahifa yopilsa ham ro'yxat yo'qolmaydi ────
type DraftRow = ScanRow & { libraryId: string };

class ScanDraftDB extends Dexie {
  rows!: Table<DraftRow, [string, string]>;
  constructor() {
    super("sifat-scan-draft");
    this.version(1).stores({ rows: "[libraryId+isbn], libraryId" });
  }
}
let db: ScanDraftDB | null = null;
const draftDb = () => (db ??= new ScanDraftDB());

export async function loadDraft(libraryId: string): Promise<ScanRow[]> {
  try {
    const rows = await draftDb().rows.where("libraryId").equals(libraryId).toArray();
    return rows
      .sort((a, b) => b.at - a.at)
      .map((r) => {
        const row: ScanRow & { libraryId?: string } = { ...r };
        delete row.libraryId;
        return row;
      });
  } catch {
    return []; // maxfiy oyna: IndexedDB yopiq — qoralamasiz ishlaydi
  }
}

/** Faqat o'zgargan qatorlar yoziladi (har birida 200 KB gacha muqova bor). */
export async function syncDraft(libraryId: string, prev: ScanRow[], next: ScanRow[]): Promise<void> {
  const before = new Map(prev.map((r) => [r.isbn, r]));
  const after = new Set(next.map((r) => r.isbn));
  const put = next.filter((r) => before.get(r.isbn) !== r).map((r) => ({ ...r, libraryId }));
  const del = prev.filter((r) => !after.has(r.isbn)).map((r): [string, string] => [libraryId, r.isbn]);
  try {
    await draftDb().transaction("rw", draftDb().rows, async () => {
      if (del.length) await draftDb().rows.bulkDelete(del);
      if (put.length) await draftDb().rows.bulkPut(put);
    });
  } catch {
    /* yuqoridagi sabab */
  }
}
