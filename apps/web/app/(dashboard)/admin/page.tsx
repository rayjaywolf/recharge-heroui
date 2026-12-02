import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Wallet,
} from "lucide-react";
import { Link } from "@heroui/react";

import {
  AdminRecentTransactionsTable,
  type AdminRecentTransactionRow,
} from "@/components/admin/admin-recent-transactions-table";
import { AdminTableCard } from "@/components/admin/admin-table-card";
import { LedgerRefreshPendingButton } from "@/components/distributor/ledger-refresh-pending-button";
import { StatCard } from "@/components/admin/stat-card";
import { formatInr } from "@/lib/format-money";
import { apiGet } from "@/lib/api";

export default async function AdminOverviewPage() {
  const {
    totalLiability,
    todaysVolume,
    pendingTransactions,
    successRate,
    balanceTrend,
    volumeTrend,
    pendingTrend,
    successRateTrend,
    recentLedger,
  } = await apiGet<{
    totalLiability: number;
    todaysVolume: number;
    pendingTransactions: number;
    successRate: number;
    balanceTrend: number | null;
    volumeTrend: number | null;
    pendingTrend: number | null;
    successRateTrend: number | null;
    recentLedger: AdminRecentTransactionRow[];
  }>("/api/web/admin/overview");

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Overview
          </h1>
          <p className="mt-1 text-sm text-muted">
            Today's analytics and overview of the platform
          </p>
        </div>
        <LedgerRefreshPendingButton endpoint="/api/admin/sync-pending" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Wallet}
          title="Balance"
          trendPercent={balanceTrend}
          value={formatInr(totalLiability)}
        />
        <StatCard
          icon={ArrowRightLeft}
          title="Volume"
          trendPercent={volumeTrend}
          value={formatInr(todaysVolume)}
        />
        <StatCard
          highlight={pendingTransactions > 5 ? "danger" : "default"}
          icon={pendingTransactions > 5 ? AlertCircle : Clock}
          title="Pending transactions"
          trendPercent={pendingTrend}
          value={String(pendingTransactions)}
        />
        <StatCard
          icon={CheckCircle2}
          title="Success rate"
          trendPercent={successRateTrend}
          value={`${successRate}%`}
        />
      </div>

      <AdminTableCard
        headerAction={
          <Link
            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium"
            href="/admin/transactions"
          >
            View all
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        }
        title="Recent transactions"
      >
        <AdminRecentTransactionsTable rows={recentLedger} />
      </AdminTableCard>
    </div>
  );
}
