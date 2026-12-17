import { getNavGroups, dashboardPath, isItemActive, type NavItem } from "@/components/dashboard/nav";

const LOCALES = ["uz-Latn", "uz-Cyrl", "ru", "kaa"];
const ROLES = [
  "SUPER_ADMIN", "VILOYAT_ADMIN", "TUMAN_ADMIN", "MUASSASA_ADMIN",
  "KUTUBXONACHI", "KLUB_RAHBARI", "BUXGALTER",
];
const items = (role: string, type: string | null = null): NavItem[] =>
  getNavGroups(role, type).flatMap((g) => g.items);

describe("kabinet menyusi", () => {
  it("maktab direktorida 5 ta, kutubxonachida 3 ta bo'lim", () => {
    expect(items("MUASSASA_ADMIN", "MAKTAB").map((i) => i.key)).toEqual([
      "home", "books", "transactions", "students", "billing",
    ]);
    expect(items("KUTUBXONACHI").map((i) => i.key)).toEqual(["home", "transactions", "books"]);
  });

  it("super admin menyusi 5 guruhga bo'lingan, sahifa takrorlanmaydi", () => {
    expect(getNavGroups("SUPER_ADMIN").map((g) => g.key)).toEqual([
      "general", "libraries", "people", "finance", "control",
    ]);
    const hrefs = items("SUPER_ADMIN").map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("noma'lum yoki bo'sh rolga menyu berilmaydi", () => {
    expect(getNavGroups("")).toEqual([]);
    expect(getNavGroups("KITOBXON")).toEqual([]);
  });

  it("arizalar va klub — o'quvchilar bo'limining tablari; aniq bitta bo'lim faol", () => {
    const nav = items("MUASSASA_ADMIN", "MAKTAB");
    for (const url of ["school", "users/pending", "club", "club/1/debate/2"]) {
      const active = nav.filter((i) => isItemActive(i, dashboardPath(`/ru/dashboard/${url}`)));
      expect(active.map((i) => i.key)).toEqual(["students"]);
    }
    expect(dashboardPath("/uz-Latn/dashboard")).toBe("");
    const home = items("SUPER_ADMIN").filter((i) => isItemActive(i, ""));
    expect(home.map((i) => i.key)).toEqual(["home"]);
  });

  it.each(LOCALES)("%s: har bo'lim, tab va guruh nomi tarjima qilingan", (locale) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DashboardNav: m } = require(`../../messages/panels/dashboardNav.${locale}.json`);
    for (const role of ROLES) {
      for (const type of ["MAKTAB", "OTM", "IDORA", null]) {
        for (const group of getNavGroups(role, type)) {
          if (group.key) expect(m.groups[group.key]).toBeTruthy();
          for (const item of group.items) {
            expect(m.items[item.key]).toBeTruthy();
            for (const tab of item.tabs ?? []) expect(m.items[tab.key]).toBeTruthy();
          }
        }
      }
    }
  });
});
