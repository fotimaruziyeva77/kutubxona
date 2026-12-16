/**
 * BookCover — 3D kitob muqovasi.
 *
 * MUAMMO: fondda 200+ kitob bor, birortasida ham `coverUrl` yo'q. Muqovasiz
 * ro'yxat "ma'lumotlar jadvali" bo'lib ko'rinadi va hech kimni kitob olishga
 * undamaydi — o'quvchi uchun esa aynan MUQOVA tanlash omili.
 *
 * NEGA TASHQI SERVIS EMAS (Open Library / Google Books):
 *  • Demo ISBN'lari haqiqiy emas — javob 404 bo'lardi va kartalar bo'sh qolardi.
 *  • Platforma PWA va 2G/oflayn rejimda ishlashi kerak — har bir kartaga
 *    tashqi so'rov qishloq maktabida sahifani o'ldiradi.
 *  • Ishlab chiqarish CSP'si tashqi rasm hostlarini bloklaydi.
 *
 * YECHIM: `coverUrl` bo'lsa — o'sha rasm. Bo'lmasa — sarlavhadan
 * DETERMINISTIK tarzda haqiqiy nashriyot muqovasiga o'xshash kompozitsiya
 * chiziladi: janrga bog'langan uch bosqichli gradient "san'at", muallif,
 * katta harfli sarlavha, janr yorlig'i va nashriyot belgisi.
 *
 * Oq matn doim to'q janr rangida turadi (kontrast >= 4.5:1). Matn o'lchami
 * muqova eniga bog'liq (container query), shuning uchun telefondagi kichik
 * kartada ham sarlavha o'qiladi.
 */

export type BookCoverSize = "xs" | "sm" | "md" | "lg";

const SIZE: Record<BookCoverSize, { wrap: string; depth: number }> = {
  // xs — zich jadval qatorlari (fond boshqaruvi): 40 px, 3D'siz.
  xs: { wrap: "w-10", depth: 0 },
  sm: { wrap: "w-14", depth: 0 },
  md: { wrap: "w-full", depth: 14 },
  lg: { wrap: "w-full", depth: 20 },
};

/**
 * Janr → uch bosqichli gradient. Haqiqiy nashriyot seriyalaridagidek
 * "ufq" kompozitsiyasi: tepa — osmon, o'rta — yorug'lik, past — yer.
 */
const GENRE_ART: Record<string, [string, string, string]> = {
  Roman: ["#1e3a8a", "#93bbfd", "#e8eefb"],
  "Tarixiy roman": ["#7c2d12", "#f59e0b", "#fde68a"],
  Qissa: ["#1e40af", "#6096fa", "#dbe8fe"],
  Hikoya: ["#1e40af", "#93bbfd", "#eff5ff"],
  Doston: ["#78350f", "#d97706", "#fef3c7"],
  "She'riyat": ["#831843", "#ec4899", "#fce7f3"],
  Drama: ["#4c1d95", "#a78bfa", "#ede9fe"],
  Tarix: ["#713f12", "#ca8a04", "#fef9c3"],
  Falsafa: ["#1c1917", "#78716c", "#e7e5e4"],
  Psixologiya: ["#065f46", "#34d399", "#d1fae5"],
  "Shaxsiy rivojlanish": ["#0c4a6e", "#38bdf8", "#e0f2fe"],
  Biznes: ["#0f172a", "#475569", "#e2e8f0"],
  Moliya: ["#14532d", "#4ade80", "#dcfce7"],
  Biografiya: ["#3f3f46", "#a1a1aa", "#f4f4f5"],
  "Bolalar adabiyoti": ["#c2410c", "#fb923c", "#ffedd5"],
  Sarguzasht: ["#155e75", "#22d3ee", "#cffafe"],
  Fantastika: ["#4338ca", "#818cf8", "#e0e7ff"],
  Triller: ["#450a0a", "#dc2626", "#fee2e2"],
  Distopiya: ["#1c1917", "#57534e", "#d6d3d1"],
  Satira: ["#854d0e", "#eab308", "#fef9c3"],
  Komediya: ["#a16207", "#facc15", "#fefce8"],
  Esse: ["#374151", "#9ca3af", "#f3f4f6"],
  Nasr: ["#1e3a8a", "#60a5fa", "#dbeafe"],
  default: ["#1e3a8a", "#6096fa", "#e8eefb"],
};

const PROSE = new Set(["Roman", "Qissa", "Hikoya", "Nasr"]);
/** To'q ranglar: oq matn bilan kontrast kamida 7:1. */
const PROSE_ART: [string, string, string][] = [
  ["#1e3a8a", "#93bbfd", "#e8eefb"],
  ["#14532d", "#4ade80", "#dcfce7"],
  ["#7f1d1d", "#f87171", "#fee2e2"],
  ["#134e4a", "#2dd4bf", "#ccfbf1"],
  ["#4c1d95", "#a78bfa", "#ede9fe"],
  ["#78350f", "#f59e0b", "#fef3c7"],
  ["#1f2937", "#9ca3af", "#f3f4f6"],
];

/**
 * Barqaror hash — bir xil matn har doim bir xil son beradi.
 * `Math.random()` ATAYLAB ishlatilmaydi: SSR va klient boshqa muqova
 * chizsa React hydration daraxti mos kelmasdi.
 */
function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h << 5) - h + input.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

export function BookCover({
  title,
  author,
  genre,
  coverUrl,
  size = "md",
  className = "",
}: {
  title: string;
  author?: string | null;
  genre?: string | null;
  coverUrl?: string | null;
  size?: BookCoverSize;
  className?: string;
}) {
  const cfg = SIZE[size];

  // Haqiqiy muqova bor — o'shani ko'rsatamiz.
  // `next/image` EMAS: `coverUrl` ixtiyoriy tashqi/MinIO manzil bo'lishi
  // mumkin va uni `next.config` domenlar ro'yxatiga oldindan yozib bo'lmaydi.
  if (coverUrl) {
    return (
      <div
        className={`${cfg.wrap} aspect-[2/3] shrink-0 overflow-hidden rounded-r-md rounded-l-sm bg-surface-sunken shadow-md ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
      </div>
    );
  }

  const seed = hashString(`${title}|${author ?? ""}`);
  // Badiiy nasr (roman, qissa, hikoya) fondning katta qismi: bitta rang
  // berilsa butun javon bir xil ko'rinadi. Shuning uchun rang nomdan tanlanadi.
  const art = PROSE.has(genre ?? "")
    ? PROSE_ART[seed % PROSE_ART.length]
    : GENRE_ART[genre ?? ""] ?? PROSE_ART[seed % PROSE_ART.length];
  const spineTone = art[0];

  // ── Mayda o'lcham: 3D siz, faqat kompozitsiya ────────────────────────
  if (cfg.depth === 0) {
    return (
      <div
        className={`${cfg.wrap} relative aspect-[2/3] shrink-0 overflow-hidden rounded-r-md rounded-l-sm shadow-md ${className}`}
        style={{
          backgroundColor: spineTone,
        }}
        aria-hidden="true"
      >
        <span className="absolute inset-x-0 bottom-0 h-1/3 opacity-30" style={{ backgroundColor: art[1] }} />
        <span className="absolute inset-y-0 left-0 w-[7%] bg-black/25" />
        <span className="absolute inset-y-0 left-[7%] w-px bg-white/25" />
      </div>
    );
  }

  // ── Kitob ────────────────────────────────────────────────────────────
  // Matn o'lchami muqova ENIGA bog'liq (cqw): kartada ham, katta sahifada
  // ham bir xil nisbatda o'qiladi. Oq matn to'q janr rangida turadi.
  const layout = Math.floor(seed / 7) % 3;
  // Eng uzun so'z bir qatorga sig'ishi shart ("Boburnom-a" bo'lib bo'linmasin).
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  const len = title.length;
  const titleSize =
    longest > 12 ? "text-[8.5cqw]"
    : longest > 8 || len > 22 ? "text-[10.5cqw]"
    : len > 10 ? "text-[12cqw]"
    : "text-[14cqw]";

  return (
    <div
      className={`${cfg.wrap} book-flat relative aspect-[2/3] overflow-hidden rounded-l-sm rounded-r-md shadow-md ${className}`}
      aria-hidden="true"
      style={{ containerType: "inline-size", backgroundColor: spineTone }}
    >
      {/* Janr bezagi: uch xil kompozitsiya, sarlavhadan tanlanadi */}
      {layout === 0 && (
        <span
          className="absolute -right-[30%] -top-[18%] aspect-square w-[95%] rounded-full opacity-30"
          style={{ backgroundColor: art[1] }}
        />
      )}
      {layout === 1 && (
        <span className="absolute inset-x-0 bottom-0 h-[30%] opacity-30" style={{ backgroundColor: art[1] }} />
      )}
      {layout === 2 && (
        <span
          className="absolute -bottom-[24%] -left-[24%] aspect-square w-[90%] rounded-full border-[7cqw] opacity-30"
          style={{ borderColor: art[1] }}
        />
      )}
      {/* Koreshka */}
      <span className="absolute inset-y-0 left-0 w-[6%] bg-black/25" />
      <span className="absolute inset-y-0 left-[6%] w-px bg-white/20" />

      <div className="relative flex h-full flex-col py-[11%] pl-[15%] pr-[9%] text-white">
        {author && <p className="line-clamp-2 text-[7.5cqw] font-medium leading-tight text-white/85">{author}</p>}
        <p className={`mt-[9cqw] line-clamp-5 break-words font-bold leading-[1.12] ${titleSize}`}>{title}</p>
        <span className="mt-[7cqw] block h-[1.4cqw] w-[18cqw] rounded-full" style={{ backgroundColor: art[1] }} />
        {genre && <p className="mt-auto truncate text-[7cqw] font-medium text-white/85">{genre}</p>}
      </div>
    </div>
  );
}
