/**
 * Hamma kutubxonani o'chirish (boshqatdan yaratish uchun) — deploy/clear-libraries.sh ishga tushiradi.
 *
 *   node prisma/clear-libraries.js          # faqat ko'rsatadi
 *   APPLY=1 node prisma/clear-libraries.js  # o'chiradi
 *
 * O'chadi: kutubxonalar, kitoblari, berish/bron tarixi, obunalari va kutubxonaga
 * bog'langan muassasalar (bo'limlari, tadbirlari bilan). Foydalanuvchilar QOLADI,
 * faqat muassasaga bog'lanishi uziladi.
 * To'lov yoki klub bo'lsa — hech narsa o'chirilmaydi: ular alohida qaror talab qiladi.
 */
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const USER_LINKS = ["schoolId", "universityId", "organizationId"];
const BY_INSTITUTION = ["schoolRating", "department", "bookCorner", "readingHour", "profBook", "orgRating"];

async function main() {
  const libraries = await prisma.library.findMany({
    select: { id: true, code: true, name: true, status: true },
    orderBy: { code: "asc" },
  });
  if (!libraries.length) {
    console.log("Kutubxona yo'q, o'chiradigan narsa topilmadi.");
    return;
  }
  const libs = { in: libraries.map((l) => l.id) };
  const institutions = await prisma.institution.findMany({ where: { libraryId: libs }, select: { id: true } });
  const insts = { in: institutions.map((i) => i.id) };
  const linked = { OR: USER_LINKS.map((f) => ({ [f]: insts })) };

  const [books, fund, loans, out, users, payments, clubs] = await Promise.all([
    prisma.book.count({ where: { libraryId: libs } }),
    prisma.book.aggregate({ where: { libraryId: libs }, _sum: { totalCount: true } }),
    prisma.bookTransaction.count({ where: { book: { libraryId: libs } } }),
    prisma.bookTransaction.count({ where: { book: { libraryId: libs }, status: "BORROWED" } }),
    prisma.user.findMany({ where: linked, select: { name: true, role: true } }),
    prisma.payment.count({ where: { invoice: { subscription: { libraryId: libs } } } }),
    prisma.club.count({ where: { institutionId: insts } }),
  ]);

  console.log("\nO'chiriladigan kutubxonalar:");
  for (const l of libraries) console.log(`  - ${l.code}  ${l.name}  [${l.status}]`);
  console.log(`\nKitoblar: ${books} nom, ${fund._sum.totalCount ?? 0} nusxa`);
  console.log(`Berish va bron tarixi: ${loans} ta yozuv (hozir kitobxon qo'lida: ${out} ta kitob)`);
  console.log("Akkauntlar o'chmaydi. Muassasadan uziladi:");
  for (const u of users) console.log(`  - ${u.name} (${u.role})`);
  if (!users.length) console.log("  (yo'q)");
  if (payments || clubs) {
    throw new Error(`to'lov (${payments}) yoki klub (${clubs}) bor. Hech narsa o'chirilmadi.`);
  }
  if (process.env.APPLY !== "1") {
    console.log("\nHali hech narsa o'chirilmadi.");
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.bookTransfer.deleteMany({ where: { OR: [{ fromLibraryId: libs }, { toLibraryId: libs }] } });
      await tx.bookTransaction.deleteMany({ where: { book: { libraryId: libs } } });
      await tx.book.deleteMany({ where: { libraryId: libs } });
      await tx.invoice.deleteMany({ where: { subscription: { libraryId: libs } } });
      await tx.subscription.deleteMany({ where: { libraryId: libs } });
      for (const model of BY_INSTITUTION) await tx[model].deleteMany({ where: { institutionId: insts } });
      for (const f of USER_LINKS) await tx.user.updateMany({ where: { [f]: insts }, data: { [f]: null } });
      await tx.institution.deleteMany({ where: { id: insts } });
      await tx.library.deleteMany({ where: { id: libs } });
    },
    { timeout: 60_000 },
  );
  console.log(`\nO'chirildi: ${libraries.length} ta kutubxona, ${books} nom kitob. Endi yangisini yaratishingiz mumkin.`);
}

main()
  .catch((e) => {
    console.error("XATO: " + e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
