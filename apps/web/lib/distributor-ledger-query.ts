import { apiGet } from "@/lib/api";
import type {
  AdminTransactionsSearchParams,
  TransactionsPage,
} from "@/lib/admin-transactions-query";
import { toLedgerQueryString } from "@repo/shared/ledger-query-params";

/** The distributor's own transactions plus their retailers'. */
export async function fetchDistributorLedger(
  params: AdminTransactionsSearchParams,
  options?: { paginate?: boolean; exportAll?: boolean },
): Promise<TransactionsPage> {
  return apiGet<TransactionsPage>(
    `/api/web/distributor/ledger${toLedgerQueryString(params, options)}`,
  );
}
