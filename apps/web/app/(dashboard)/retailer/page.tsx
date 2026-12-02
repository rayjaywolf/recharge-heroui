import { Activity, ArrowRight, CheckCircle2, TrendingUp, Wallet } from "lucide-react";
import { Link, Table } from "@heroui/react";

import {
  AdminTableCard,
  AdminTableEmpty,
} from "@/components/admin/admin-table-card";
import { StatCard } from "@/components/admin/stat-card";
import { TransactionStatusChip } from "@/components/admin/transaction-status-chip";
import { Money } from "@/components/money";
import { formatInr } from "@/lib/format-money";
import { apiGet } from "@/lib/api";
import { operatorLabel, targetPhoneLabel } from "@/lib/transaction-label";
import { formatTableDateTime } from "@/lib/utils";

export default async function RetailerOverviewPage() {
  const {
    balance,
    totalVolume,
    totalRecharges,
    todaysVolume,
    totalEarnings,
    todaysEarnings,
    successCount,
    totalResolved,
    successRate,
    walletTrend,
    volumeTrend,
    successRateTrend,
    earningsTrend,
    recentLedger,
  } = await apiGet<{
    balance: number;
    totalVolume: number;
    totalRecharges: number;
    todaysVolume: number;
    totalEarnings: number;
    todaysEarnings: number;
    successCount: number;
    totalResolved: number;
    successRate: number;
    walletTrend: number | null;
    volumeTrend: number | null;
    successRateTrend: number | null;
    earningsTrend: number | null;
    recentLedger: {
      id: string;
      createdAt: string;
      operator: string;
      targetPhone: string;
      amount: number;
      status: string;
    }[];
  }>("/api/web/retailer/overview");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Overview
        </h1>
        <p className="mt-1 text-sm text-muted">
          Your wallet, recharge activity, and latest transactions.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          description="Available for recharges"
          icon={Wallet}
          title="Wallet balance"
          trendPercent={walletTrend}
          value={formatInr(balance)}
        />
        <StatCard
          description={`${formatInr(todaysVolume)} today · ${String(totalRecharges)} successful`}
          icon={Activity}
          title="Recharge volume"
          trendPercent={volumeTrend}
          value={formatInr(totalVolume)}
        />
        <StatCard
          description={`${successCount} of ${totalResolved} recharges today`}
          icon={CheckCircle2}
          title="Success rate"
          trendPercent={successRateTrend}
          value={`${successRate}%`}
        />
        <StatCard
          description={`${formatInr(todaysEarnings, { fractionDigits: 2 })} today`}
          icon={TrendingUp}
          title="Total earnings"
          trendPercent={earningsTrend}
          value={formatInr(totalEarnings, { fractionDigits: 2 })}
        />
      </div>

      <AdminTableCard
        description="Your latest recharge activity."
        headerAction={
          <Link
            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium"
            href="/retailer/ledger"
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
          <Table>
            <Table.ScrollContainer>
              <Table.Content aria-label="Recent transactions" className="min-w-[560px]">
                <Table.Header>
                  <Table.Column isRowHeader>Time</Table.Column>
                  <Table.Column>Type</Table.Column>
                  <Table.Column>Phone</Table.Column>
                  <Table.Column>Amount</Table.Column>
                  <Table.Column>Status</Table.Column>
                </Table.Header>
                <Table.Body>
                  {recentLedger.map((tx) => (
                    <Table.Row key={tx.id} className="whitespace-nowrap">
                      <Table.Cell className="whitespace-nowrap text-sm text-muted">
                        {formatTableDateTime(tx.createdAt)}
                      </Table.Cell>
                      <Table.Cell className="font-medium">
                        {operatorLabel(tx.operator)}
                      </Table.Cell>
                      <Table.Cell className="font-mono text-sm text-muted">
                        {targetPhoneLabel(tx.targetPhone)}
                      </Table.Cell>
                      <Table.Cell className="font-semibold">
                        <Money amount={tx.amount} />
                      </Table.Cell>
                      <Table.Cell>
                        <TransactionStatusChip status={tx.status} />
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        )}
      </AdminTableCard>
    </div>
  );
}
