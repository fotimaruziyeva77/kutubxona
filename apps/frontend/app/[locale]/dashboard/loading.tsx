import { DashboardPage } from "@/components/dashboard/ui";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Bo'lim ochilayotgandagi holat — HAMMA kabinet sahifalari uchun bitta.
 *
 * Shu sabab bu yerda faqat har sahifada bor narsa chiziladi: sarlavha va
 * kontent o'rni, haqiqiy sahifa bilan bir xil kenglikda. Ilgari grafik va
 * jadval shakli ko'rsatilardi — grafigi yo'q sahifalarda "boshqa sahifa"
 * chaqnab, keyin butun ekran sakrardi.
 */
export default function DashboardLoading() {
  return (
    <DashboardPage>
      <div className="flex items-start gap-3" aria-busy="true">
        <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="space-y-2 pt-1">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <Skeleton className="h-40 w-full rounded-xl" />
    </DashboardPage>
  );
}
