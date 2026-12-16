import { contentBox, nameKey } from "../cover-image";

/** w×h rasm: fon `bg`, ichida (x,y,bw,bh) to'rtburchak `fg` rangda. */
function img(w: number, h: number, bg: number, fg: number, x: number, y: number, bw: number, bh: number) {
  const d = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const c = i >= x && i < x + bw && j >= y && j < y + bh ? fg : bg;
      d.fill(c, (j * w + i) * 4, (j * w + i) * 4 + 3);
    }
  return d;
}

describe("contentBox", () => {
  it("oq hoshiyani qirqadi", () => {
    expect(contentBox(img(100, 100, 255, 40, 20, 5, 60, 90), 100, 100)).toEqual({ x: 20, y: 5, w: 60, h: 90 });
  });
  it("burchaklari har xil bo'lsa — muqovaga tegmaydi", () => {
    expect(contentBox(img(100, 100, 255, 40, 0, 0, 50, 50), 100, 100)).toEqual({ x: 0, y: 0, w: 100, h: 100 });
  });
  it("oq fonli, kichik yozuvli muqovani qirqmaydi", () => {
    expect(contentBox(img(100, 100, 255, 40, 45, 45, 10, 10), 100, 100)).toEqual({ x: 0, y: 0, w: 100, h: 100 });
  });
  it("bir xil rangli rasm — o'zgarmaydi", () => {
    expect(contentBox(img(50, 80, 10, 10, 0, 0, 0, 0), 50, 80)).toEqual({ x: 0, y: 0, w: 50, h: 80 });
  });
});

describe("nameKey", () => {
  it("apostrof turi, belgi, registr va kengaytma farqini yo'qotadi", () => {
    expect(nameKey("O‘tkan kunlar.JPG")).toBe(nameKey("o'tkan  kunlar"));
    expect(nameKey("978-9943-887-90-9.png")).toBe("9789943887909");
  });
  it("nomdagi nuqta kengaytma emas: 'Python 3.11' saqlanadi", () => {
    expect(nameKey("Python 3.11")).toBe("python311");
  });
});
