/**
 * Muqova rasmini yuklashga tayyorlaydi (brauzerda, serversiz):
 *  1. bir xil rangli chet (do'kon rasmlaridagi oq/kulrang hoshiya) qirqiladi;
 *  2. balandligi 900 px gacha kichrayadi;
 *  3. JPEG data-URL bo'ladi (~200 KB gacha) — `Book.coverUrl` ustuniga yoziladi.
 */
const MAX_H = 900;
const MAX_W = 700;
const MAX_CHARS = 280_000; // base64 ~ 210 KB
const TOLERANCE = 18;

/** Chetdagi bir xil rangli hoshiyadan ichkaridagi to'rtburchakni topadi. */
export function contentBox(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): { x: number; y: number; w: number; h: number } {
  const full = { x: 0, y: 0, w, h };
  const px = (x: number, y: number) => (y * w + x) * 4;
  const near = (a: number, b: number) =>
    Math.abs(data[a] - data[b]) <= TOLERANCE &&
    Math.abs(data[a + 1] - data[b + 1]) <= TOLERANCE &&
    Math.abs(data[a + 2] - data[b + 2]) <= TOLERANCE;
  const bg = px(0, 0);
  // To'rt burchak bir xil bo'lmasa — bu fon emas, muqovaning o'zi.
  if (![px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)].every((c) => near(bg, c))) return full;
  const rowIsBg = (y: number) => {
    let off = 0;
    for (let x = 0; x < w; x++) if (!near(bg, px(x, y))) off++;
    return off <= w * 0.01;
  };
  const colIsBg = (x: number) => {
    let off = 0;
    for (let y = 0; y < h; y++) if (!near(bg, px(x, y))) off++;
    return off <= h * 0.01;
  };
  let top = 0, bottom = h - 1, left = 0, right = w - 1;
  while (top < bottom && rowIsBg(top)) top++;
  while (bottom > top && rowIsBg(bottom)) bottom--;
  while (left < right && colIsBg(left)) left++;
  while (right > left && colIsBg(right)) right--;
  const box = { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
  // Juda kichik qoldi — dizaynning o'zi shunday (mas. oq muqova), tegmaymiz.
  return box.w < w * 0.3 || box.h < h * 0.3 ? full : box;
}

export async function fileToCoverDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Rasmni yuklab bo'lmadi"));
      el.src = url;
    });
    const make = (w: number, h: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("canvas mavjud emas");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";
      return { canvas, ctx };
    };
    // Hoshiyani kichik nusxada izlaymiz — telefon surati (12 MP) ham tez.
    const k = Math.min(1, 600 / Math.max(img.naturalWidth, img.naturalHeight));
    const sw = Math.max(1, Math.round(img.naturalWidth * k));
    const sh = Math.max(1, Math.round(img.naturalHeight * k));
    const probe = make(sw, sh);
    probe.ctx.drawImage(img, 0, 0, sw, sh);
    const box = contentBox(probe.ctx.getImageData(0, 0, sw, sh).data, sw, sh);

    const cw = box.w / k;
    const ch = box.h / k;
    const scale = Math.min(1, MAX_H / ch, MAX_W / cw);
    const out = make(Math.round(cw * scale), Math.round(ch * scale));
    out.ctx.drawImage(img, box.x / k, box.y / k, cw, ch, 0, 0, out.canvas.width, out.canvas.height);

    let q = 0.86;
    let dataUrl = out.canvas.toDataURL("image/jpeg", q);
    while (dataUrl.length > MAX_CHARS && q > 0.45) {
      q -= 0.08;
      dataUrl = out.canvas.toDataURL("image/jpeg", q);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Solishtirish uchun: apostrof, belgi va katta-kichik harf farqi yo'qoladi. */
export function nameKey(v: string): string {
  return v
    .replace(/\.[a-z0-9]{3,4}$/i, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}
