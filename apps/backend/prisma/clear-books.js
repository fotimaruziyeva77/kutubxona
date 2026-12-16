/**
 * Kutubxona fondini tozalash — server uchun. deploy/clear-books.sh ishga tushiradi.
 *
 *   LIBRARY_CODE=LIB-SCH-07002-001 SCOPE=sample node prisma/clear-books.js          # faqat ko'rsatadi
 *   LIBRARY_CODE=LIB-SCH-07002-001 SCOPE=sample APPLY=1 node prisma/clear-books.js  # o'chiradi
 *
 * SCOPE:
 *   sample — faqat bitta fayldan yuklangan ro'yxat (ISBN 9789943000… bilan boshlanadi);
 *   all    — kutubxonadagi barcha kitoblar.
 *
 * Berish/qaytarish tarixi yoki broni bor kitob HECH QACHON o'chirilmaydi:
 * tarix Reading Index va audit uchun kerak (books.service.ts remove() bilan bir xil qoida).
 */
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const SAMPLE_ISBN = "9789943000";

async function main() {
  const code = (process.env.LIBRARY_CODE || "").trim();
  const scope = (process.env.SCOPE || "").trim();
  if (!["sample", "all"].includes(scope)) throw new Error("SCOPE=sample yoki SCOPE=all bo'lishi kerak");
  const library = await prisma.library.findFirst({ where: { code }, select: { id: true, name: true } });
  if (!library) throw new Error(`Kutubxona topilmadi: ${code || "(kod berilmadi)"}`);

  const where = {
    libraryId: library.id,
    ...(scope === "sample" ? { isbn: { startsWith: SAMPLE_ISBN } } : {}),
  };
  const books = await prisma.book.findMany({
    where,
    select: {
      id: true, title: true, author: true, totalCount: true, availableCount: true,
      _count: { select: { transactions: true } },
    },
    orderBy: { title: "asc" },
  });
  const locked = books.filter((b) => b._count.transactions > 0 || b.totalCount !== b.availableCount);
  const free = books.filter((b) => !locked.includes(b));
  const copies = (list) => list.reduce((n, b) => n + b.totalCount, 0);

  console.log(`\nKutubxona: ${library.name} (${code})`);
  for (const b of free) console.log(`  - ${b.title} — ${b.author} (${b.totalCount} nusxa)`);
  console.log(`\nO'chiriladi: ${free.length} nom, ${copies(free)} nusxa`);
  if (locked.length) {
    console.log(`Qoladi (berish tarixi bor): ${locked.map((b) => b.title).join(", ")}`);
  }
  if (process.env.APPLY !== "1") {
    console.log("\nHali hech narsa o'chirilmadi.");
    return;
  }
  // Ro'yxat ko'rsatilgandan keyin berilgan kitob o'chib ketmasin — shart qayta tekshiriladi.
  const { count, fund } = await prisma.$transaction(async (tx) => {
    const del = await tx.book.deleteMany({
      where: { id: { in: free.map((b) => b.id) }, transactions: { none: {} } },
    });
    const agg = await tx.book.aggregate({ where: { libraryId: library.id }, _sum: { totalCount: true } });
    const fundCount = agg._sum.totalCount ?? 0;
    await tx.library.update({ where: { id: library.id }, data: { fundCount } });
    return { count: del.count, fund: fundCount };
  });
  console.log(`\nO'chirildi: ${count} nom. Fondda qoldi: ${fund} nusxa.`);
}

main()
  .catch((e) => {
    console.error("XATO: " + e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
