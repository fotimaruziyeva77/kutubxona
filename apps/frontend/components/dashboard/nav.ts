import { Icon, type LucideIcon } from "@/components/ui/icon";

/**
 * Kabinet menyusi — YAGONA manba.
 *
 * Menyu yozuvi va sahifa sarlavhasi bitta tarjima kalitidan olinadi
 * (`DashboardNav.items.<key>`), shuning uchun "Hisob" → "Mening obunam" kabi
 * nomuvofiqlik qaytib kelmaydi. Har rol FAQAT o'z ishini ko'radi: maktab
 * direktorida 5 ta, kutubxonachida 3 ta bo'lim.
 */
export type NavTab = { key: string; href: string };

export type NavItem = {
  key: string;
  href: string;
  icon: LucideIcon;
  /** Bo'lim ichidagi sahifalar — kontent tepasida tab bo'lib chiqadi. */
  tabs?: NavTab[];
};

export type NavGroup = {
  /** Guruh sarlavhasi (`DashboardNav.groups.<key>`); kichik menyuda yo'q. */
  key?: string;
  items: NavItem[];
};

const ITEM = {
  home: { key: "home", href: "", icon: Icon.household },
  stats: { key: "stats", href: "stats", icon: Icon.stats },
  alerts: { key: "alerts", href: "alerts", icon: Icon.bell },
  libraries: { key: "libraries", href: "libraries", icon: Icon.library },
  books: { key: "books", href: "books", icon: Icon.book },
  transactions: { key: "transactions", href: "transactions", icon: Icon.refresh },
  pending: { key: "pending", href: "users/pending", icon: Icon.pending },
  accounts: { key: "accounts", href: "accounts", icon: Icon.shield },
  schools: { key: "schools", href: "school", icon: Icon.school },
  club: { key: "club", href: "club", icon: Icon.club },
  universities: { key: "universities", href: "otm", icon: Icon.university },
  organizations: { key: "organizations", href: "idora", icon: Icon.organization },
  families: { key: "families", href: "family", icon: Icon.family },
  subscriptions: { key: "subscriptions", href: "subscriptions", icon: Icon.document },
  accounting: { key: "accounting", href: "buxgalter", icon: Icon.formula },
  ai: { key: "ai", href: "ai", icon: Icon.sparkle },
  demoRequests: { key: "demoRequests", href: "demo-requests", icon: Icon.checklist },
  myLibrary: { key: "home", href: "muassasa", icon: Icon.household },
  billing: { key: "billing", href: "library/billing", icon: Icon.payment },
} satisfies Record<string, NavItem>;

/**
 * Direktorning "odamlar" bo'limi muassasa turiga bog'liq. Arizalar va klub
 * alohida menyu yozuvi emas — shu bo'lim ichidagi tablar.
 */
function peopleItem(institutionType: string | null): NavItem {
  const pending: NavTab = { key: "pending", href: "users/pending" };
  switch (institutionType) {
    case "MAKTAB":
      return {
        key: "students",
        href: "school",
        icon: Icon.school,
        tabs: [{ key: "students", href: "school" }, pending, { key: "club", href: "club" }],
      };
    case "OTM":
      return {
        key: "universityStudents",
        href: "otm",
        icon: Icon.university,
        tabs: [{ key: "universityStudents", href: "otm" }, pending],
      };
    case "IDORA":
      return {
        key: "employees",
        href: "idora",
        icon: Icon.readers,
        tabs: [{ key: "employees", href: "idora" }, pending],
      };
    default:
      // Mahalla/davlat kutubxonasi yoki turi hali aniqlanmagan muassasa.
      return ITEM.pending;
  }
}

export function getNavGroups(role: string, institutionType: string | null = null): NavGroup[] {
  switch (role) {
    case "SUPER_ADMIN":
      return [
        { key: "general", items: [ITEM.home, ITEM.stats] },
        { key: "libraries", items: [ITEM.libraries, ITEM.books, ITEM.transactions] },
        {
          key: "people",
          items: [
            ITEM.pending,
            ITEM.accounts,
            ITEM.schools,
            ITEM.club,
            ITEM.universities,
            ITEM.organizations,
            ITEM.families,
          ],
        },
        { key: "finance", items: [ITEM.subscriptions, ITEM.accounting] },
        { key: "control", items: [ITEM.alerts, ITEM.ai, ITEM.demoRequests] },
      ];
    case "VILOYAT_ADMIN":
      return [
        { key: "general", items: [ITEM.home, ITEM.stats] },
        { key: "libraries", items: [ITEM.libraries] },
        { key: "people", items: [ITEM.families] },
        { key: "control", items: [ITEM.alerts, ITEM.ai] },
      ];
    case "TUMAN_ADMIN":
      return [
        { key: "general", items: [ITEM.home, ITEM.stats] },
        { key: "libraries", items: [ITEM.libraries] },
        { key: "people", items: [ITEM.pending, ITEM.schools, ITEM.club, ITEM.families] },
        { key: "control", items: [ITEM.alerts, ITEM.ai] },
      ];
    case "MUASSASA_ADMIN":
      return [
        {
          items: [
            ITEM.myLibrary,
            ITEM.books,
            ITEM.transactions,
            peopleItem(institutionType),
            ITEM.billing,
          ],
        },
      ];
    case "KUTUBXONACHI":
      return [{ items: [ITEM.myLibrary, ITEM.transactions, ITEM.books] }];
    case "KLUB_RAHBARI":
      return [{ items: [ITEM.club] }];
    case "BUXGALTER":
      return [{ items: [ITEM.accounting, ITEM.subscriptions] }];
    default:
      return [];
  }
}

/** `/uz-Latn/dashboard/books/1` → `books/1`; bosh sahifa → "". */
export function dashboardPath(pathname: string): string {
  const [, rest = ""] = pathname.split("/dashboard");
  return rest.replace(/^\/|\/$/g, "");
}

const covers = (href: string, path: string) =>
  href === "" ? path === "" : path === href || path.startsWith(`${href}/`);

export function isItemActive(item: NavItem, path: string): boolean {
  return covers(item.href, path) || (item.tabs?.some((tab) => covers(tab.href, path)) ?? false);
}

export function isTabActive(tab: NavTab, path: string): boolean {
  return covers(tab.href, path);
}
