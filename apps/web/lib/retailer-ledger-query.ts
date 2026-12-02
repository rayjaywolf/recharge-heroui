import { apiGet } from "@/lib/api";
import type {
  AdminTransactionsSearchParams,
  TransactionsPage,
} from "@/lib/admin-transactions-query";
import { toLedgerQueryString } from "@repo/shared/ledger-query-params";

/** The signed-in retailer's transactions. */
export async function fetchRetailerLedger(
  params: AdminTransactionsSearchParams,
  options?: { paginate?: boolean; exportAll?: boolean },
): Promise<TransactionsPage> {
  return apiGet<TransactionsPage>(
    `/api/web/retailer/ledger${toLedgerQueryString(params, options)}`,
  );
}
