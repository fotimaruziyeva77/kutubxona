import {
  addScan,
  applyLookup,
  createRepeatGuard,
  guideToSource,
  settle,
  toIsbn13,
  type ScanRow,
} from "../scan-batch";

const A = "9789910330285";
const B = "9780306406157";
const row = (p: Partial<ScanRow> = {}): ScanRow => ({
  ...addScan([], A, 1)[0],
  title: "Men hechman",
  author: "Alisher Ravshan",
  ...p,
});

describe("toIsbn13", () => {
  it("chiziqchali ISBN-13 va ISBN-10 ni qabul qiladi", () => {
    expect(toIsbn13("978-9910-330-28-5")).toBe(A);
    expect(toIsbn13("0-306-40615-2")).toBe(B);
  });
  it("nazorat raqami xato yoki kitob bo'lmagan kodni rad etadi", () => {
    expect(toIsbn13("9789910330284")).toBeNull();
    expect(toIsbn13("0306406153")).toBeNull();
    expect(toIsbn13("4006381333931")).toBeNull(); // to'g'ri EAN-13, lekin kitob emas
  });
});

describe("ro'yxat", () => {
  it("kadrda turgan kitob bir marta, olib qayta ko'rsatilgani yana sanaladi", () => {
    const guard = createRepeatGuard(2500);
    expect([0, 1000, 3000, 5000].map((t) => guard(A, t))).toEqual([true, false, false, false]);
    expect(guard(A, 8000)).toBe(true);
  });
  it("takror skaner nusxani oshiradi va tepaga chiqaradi", () => {
    const list = addScan(addScan(addScan([], A, 1), B, 2), A, 3);
    expect(list.map((r) => [r.isbn, r.copies])).toEqual([
      [A, 2],
      [B, 1],
    ]);
  });
  it("topilgan ma'lumot qo'lda yozilganini o'zgartirmaydi", () => {
    expect(applyLookup(row({ author: "" }), { title: "Boshqa", author: "X" })).toMatchObject({
      title: "Men hechman",
      author: "X",
      lookup: "found",
    });
    expect(applyLookup(row(), null).lookup).toBe("missing");
  });
});

describe("settle: javobsiz qolgan so'rov", () => {
  it("yetib borgan bo'lsa qator tugaydi, bormagan bo'lsa qayta yuboriladi", () => {
    expect(settle(row({ copies: 2, baseline: 1, sent: 2 }), 3)).toBeNull();
    expect(settle(row({ copies: 2, baseline: 1, sent: 2 }), 1)).toMatchObject({
      copies: 2,
      baseline: undefined,
    });
  });
  it("keyin qo'shilgan nusxalar yo'qolmaydi ham, ikki marta ham yozilmaydi", () => {
    expect(settle(row({ copies: 3, baseline: 0, sent: 2 }), 2)?.copies).toBe(1);
  });
});

it("guideToSource: object-cover qirqimini hisobga oladi", () => {
  // 720×1280 tik video 300×400 qutida: masshtab 300/720, tepadan-pastdan 160 px kesiladi
  const s = guideToSource({ w: 720, h: 1280 }, { w: 300, h: 400 }, { x: 0, y: 0, w: 300, h: 400 });
  expect(s.x).toBeCloseTo(0);
  expect(s.y).toBeCloseTo(160);
  expect(s.w).toBeCloseTo(720);
  expect(s.h).toBeCloseTo(960);
});
