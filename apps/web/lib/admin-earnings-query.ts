import type { EarningRow } from "@/components/admin/earnings-download-button";
import { apiGet } from "@/lib/api";
import {
  toLedgerQueryString,
  type AdminEarningsSearchParams,
  type EarningsScope,
  type EarningsSort,
} from "@repo/shared/ledger-query-params";

export { resolveEarningsSort } from "@repo/shared/ledger-query-params";
export type { AdminEarningsSearchParams, EarningsScope, EarningsSort };

export type EarningsPage = {
  rows: EarningRow[];
  status: string;
  sort: EarningsSort;
  totalCount: number;
  page: number;
  pageSize: number;
};

export type EarningsStats = {
  totalEarnings: number;
  todaysEarnings: number;
  totalVolume: number;
  todaysVolume: number;
  earningsTrend: number | null;
  todaysEarningsTrend: number | null;
  volumeTrend: number | null;
  todaysVolumeTrend: number | null;
};

/** Platform commission per transaction (admin). */
export async function fetchAdminEarnings(
  params: AdminEarningsSearchParams,
  options?: { paginate?: boolean; exportAll?: boolean },
): Promise<EarningsPage> {
  return apiGet<EarningsPage>(
    `/api/web/admin/earnings${toLedgerQueryString(params, options)}`,
  );
}

/** Totals and day-over-day trends for the admin earnings cards. */
export async function fetchAdminEarningsStats(): Promise<EarningsStats> {
  return apiGet<EarningsStats>("/api/web/admin/earnings/stats");
}
