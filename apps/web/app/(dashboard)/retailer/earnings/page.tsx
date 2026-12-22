
import {
  AdminTableCard,
  AdminTableEmpty,
} from "@/components/admin/admin-table-card";
import { EarningsDownloadButton } from "@/components/admin/earnings-download-button";
import { EarningsFilterBar } from "@/components/admin/earnings-filter-bar";
import { StatCard } from "@/components/admin/stat-card";
import { RetailerEarningsTable } from "@/components/retailer/retailer-earnings-table";
import { formatInr } from "@/lib/format-money";
import { fetchRetailerEarnings } from "@/lib/retailer-earnings-query";
import {
  getPageItemRange,
  searchParamsToQueryString,
} from "@/lib/table-pagination";

import { TablePagination } from "@/components/admin/table-pagination";
import { toLedgerQueryString } from "@repo/shared/ledger-query-params";

function pickSearchParams(
  resolved: { [key: string]: string | string[] | undefined },
) {
  return {
    status: resolved.status as string | undefined,
    operator: resolved.operator as string | undefined,
    search: resolved.search as string | undefined,
    dateFrom: resolved.dateFrom as string | undefined,
    dateTo: resolved.dateTo as string | undefined,
    sort: resolved.sort as string | undefined,
    page: resolved.page as string | undefined,
  };
}

export default async function RetailerEarningsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const resolvedParams = await searchParams;
  const query = pickSearchParams(resolvedParams);
  const { rows, status, sort, stats, totalCount, page, pageSize } =
    await fetchRetailerEarnings(query, { paginate: true });

  const queryParams = searchParamsToQueryString({
    status: status !== "ALL" ? status : undefined,
    operator:
      query.operator && query.operator !== "ALL" ? query.operator : undefined,
    search: query.search?.trim() || undefined,
    dateFrom: query.dateFrom || undefined,
    dateTo: query.dateTo || undefined,
    sort: sort !== "date_desc" ? sort : undefined,
  });
  const { start, end } = getPageItemRange(page, totalCount, pageSize);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Earnings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Commissions from your successful recharges.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total earnings"
          trendPercent={stats.earningsTrend}
          value={formatInr(stats.totalEarnings, { fractionDigits: 2 })}
        />
        <StatCard
          title="Today's earnings"
          trendPercent={stats.todaysEarningsTrend}
          value={formatInr(stats.todaysEarnings, { fractionDigits: 2 })}
        />
        <StatCard
          title="Recharge volume"
          trendPercent={stats.volumeTrend}
          value={formatInr(stats.totalVolume, { fractionDigits: 0 })}
        />
        <StatCard
          title="Today's volume"
          trendPercent={stats.todaysVolumeTrend}
          value={formatInr(stats.todaysVolume, { fractionDigits: 0 })}
        />
      </div>

      <EarningsFilterBar
        basePath="/retailer/earnings"
        initialDateFrom={query.dateFrom || ""}
        initialDateTo={query.dateTo || ""}
        initialOperator={query.operator || "ALL"}
        initialSearch={query.search || ""}
        initialSort={sort}
        initialStatus={status}
        variant="distributor"
      />

      <AdminTableCard
        description={
          totalCount > 0
            ? `Showing ${start}–${end} of ${totalCount} matching transactions.`
            : "Adjust filters to find earning transactions."
        }
        headerAction={
          <EarningsDownloadButton
            exportPath={`/api/web/retailer/earnings${toLedgerQueryString(query, { exportAll: true })}`}
            fileName="retailer-earnings"
            variant="retailer"
          />
        }
        title="Your earnings"
      >
        {rows.length === 0 ? (
          <AdminTableEmpty message="No earnings recorded yet." />
        ) : (
          <RetailerEarningsTable rows={rows} />
        )}
        <TablePagination
          basePath="/retailer/earnings"
          page={page}
          queryParams={queryParams}
          totalCount={totalCount}
        />
      </AdminTableCard>
    </div>
  );
}
