import { apiGet } from "@/lib/api";
import type {
  AdminEarningsSearchParams,
  EarningsSort,
  EarningsStats,
} from "@/lib/admin-earnings-query";
import { toLedgerQueryString } from "@repo/shared/ledger-query-params";

type RetailerEarningRow = {
  id: string;
  createdAt: string;
  amount: number;
  status: string;
  operator: string;
  targetPhone: string;
  commission: number;
  user: { name: string; email: string };
};

/** The signed-in retailer's commission per recharge. */
export async function fetchRetailerEarnings(
  params: AdminEarningsSearchParams,
  options?: { paginate?: boolean; exportAll?: boolean },
): Promise<{
  rows: RetailerEarningRow[];
  status: string;
  sort: EarningsSort;
  totalCount: number;
  page: number;
  pageSize: number;
  stats: EarningsStats;
}> {
  return apiGet(`/api/web/retailer/earnings${toLedgerQueryString(params, options)}`);
}
