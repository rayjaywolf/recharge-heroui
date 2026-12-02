import type { AdminTransactionRow } from "@/components/admin/transactions-table";
import { apiGet } from "@/lib/api";
import {
  toLedgerQueryString,
  type AdminTransactionsSearchParams,
  type FetchAdminTransactionsOptions,
  type TransactionsSort,
} from "@repo/shared/ledger-query-params";
import type { AdminTransactionTypeFilter } from "@/lib/transaction-filters";

export {
  resolveTransactionsSort,
  resolveTransactionTypeFilter,
} from "@repo/shared/ledger-query-params";
export type {
  AdminTransactionsSearchParams,
  FetchAdminTransactionsOptions,
  TransactionsSort,
};

export type TransactionsPage = {
  rows: AdminTransactionRow[];
  type: AdminTransactionTypeFilter;
  status: string;
  sort: TransactionsSort;
  totalCount: number;
  page: number;
  pageSize: number;
};

/** Platform-wide transactions (admin). Filtering and paging happen in the API. */
export async function fetchAdminTransactions(
  params: AdminTransactionsSearchParams,
  options?: Pick<
    FetchAdminTransactionsOptions,
    "lockedType" | "lockedStatus" | "paginate" | "exportAll"
  >,
): Promise<TransactionsPage> {
  return apiGet<TransactionsPage>(
    `/api/web/admin/transactions${toLedgerQueryString(params, {
      lockedType: options?.lockedType,
      lockedStatus: options?.lockedStatus,
      paginate: options?.paginate,
      exportAll: options?.exportAll,
    })}`,
  );
}
