import { apiGet } from "@/lib/api";
import type {
  AdminEarningsSearchParams,
  EarningsPage,
  EarningsScope,
  EarningsStats,
} from "@/lib/admin-earnings-query";
import { toLedgerQueryString } from "@repo/shared/ledger-query-params";

/** Commission from the distributor's network and their own recharges. */
export async function fetchDistributorEarnings(
  params: AdminEarningsSearchParams,
  options?: { paginate?: boolean; exportAll?: boolean },
): Promise<EarningsPage & { scope: EarningsScope; stats: EarningsStats }> {
  return apiGet(
    `/api/web/distributor/earnings${toLedgerQueryString(params, options)}`,
  );
}
