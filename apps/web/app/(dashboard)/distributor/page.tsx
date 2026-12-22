import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "@heroui/react";

import {
  AdminTableCard,
  AdminTableEmpty,
} from "@/components/admin/admin-table-card";
import { StatCard } from "@/components/admin/stat-card";
import { DistributorRecentTransactionsTable } from "@/components/distributor/distributor-recent-transactions-table";
import { apiGet } from "@/lib/api";
import { formatInr } from "@/lib/format-money";

export default async function DistributorOverviewPage() {
  const {
    balance,
    assignedRetailersCount,
    activeRetailersCount,
    pendingRetailersCount,
    totalNetworkVolume,
    totalNetworkRecharges,
    todaysNetworkVolume,
    successCount,
    totalResolved,
    successRate,
    walletTrend,
    retailersTrend,
    networkVolumeTrend,
    successRateTrend,
    recentLedger,
  } = await apiGet<{
    balance: number;
    assignedRetailersCount: number;
    activeRetailersCount: number;
    pendingRetailersCount: number;
    totalNetworkVolume: number;
    totalNetworkRecharges: number;
    todaysNetworkVolume: number;
    successCount: number;
    totalResolved: number;
    successRate: number;
    walletTrend: number | null;
    retailersTrend: number | null;
    networkVolumeTrend: number | null;
    successRateTrend: number | null;
    recentLedger: {
      id: string;
      createdAt: string;
      operator: string;
      targetPhone: string;
      amount: number;
      status: string;
      rechargerName: string;
      rechargerRole: string;
      rechargerDistributorId: string | null;
    }[];
  }>("/api/web/distributor/overview");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Overview
        </h1>
        <p className="mt-1 text-sm text-muted">
          Your wallet, retailer network, and recent activity
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          description="Available for routing"
          icon={Wallet}
          title="Wallet balance"
          trendPercent={walletTrend}
          value={formatInr(balance)}
        />
        <StatCard
          description={`${activeRetailersCount} active · ${pendingRetailersCount} pending approval`}
          highlight={pendingRetailersCount > 0 ? "danger" : "default"}
          icon={Users}
          title="Retailers"
          trendPercent={retailersTrend}
          value={String(assignedRetailersCount)}
        />
        <StatCard
          description={`${formatInr(todaysNetworkVolume)} today · ${totalNetworkRecharges.toLocaleString("en-IN")} successful`}
          icon={Activity}
          title="Recharge volume"
          trendPercent={networkVolumeTrend}
          value={formatInr(totalNetworkVolume)}
        />
        <StatCard
          description={`${successCount} of ${totalResolved} recharges today`}
          icon={CheckCircle2}
          title="Success rate"
          trendPercent={successRateTrend}
          value={`${successRate}%`}
        />
      </div>

      <AdminTableCard
        description="Latest activity from your wallet and your retailers."
        headerAction={
          <Link
            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium"
            href="/distributor/ledger"
          >
            View all
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        }
        title="Recent transactions"
      >
        {recentLedger.length === 0 ? (
          <AdminTableEmpty message="No recent transactions yet." />
        ) : (
          <DistributorRecentTransactionsTable rows={recentLedger} />
        )}
      </AdminTableCard>
    </div>
  );
}
