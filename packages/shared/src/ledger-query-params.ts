import type { AdminTransactionTypeFilter } from "./transaction-filters";

/** Query-string filters shared by the ledger / transactions tables. */
export type AdminTransactionsSearchParams = {
  status?: string;
  operator?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  type?: string;
  sort?: string;
  page?: string;
};

export type TransactionsSort =
  | "date_desc"
  | "date_asc"
  | "amount_desc"
  | "amount_asc"
  | "retailer_asc"
  | "operator_asc";

const TRANSACTIONS_SORTS: TransactionsSort[] = [
  "date_desc",
  "date_asc",
  "amount_desc",
  "amount_asc",
  "retailer_asc",
  "operator_asc",
];

export function resolveTransactionsSort(
  sortParam: string | undefined,
): TransactionsSort {
  if (sortParam && TRANSACTIONS_SORTS.includes(sortParam as TransactionsSort)) {
    return sortParam as TransactionsSort;
  }
  return "date_desc";
}

export type FetchAdminTransactionsOptions = {
  defaultType?: AdminTransactionTypeFilter;
  lockedType?: AdminTransactionTypeFilter;
  lockedStatus?: string;
  /** When set, limits rows to this user and search skips retailer name/email. */
  userId?: string;
  /** Distributor's own transactions plus all retailers under this distributor. */
  networkDistributorId?: string;
  paginate?: boolean;
  exportAll?: boolean;
};

export function resolveTransactionTypeFilter(
  typeParam: string | undefined,
  options?: Pick<FetchAdminTransactionsOptions, "lockedType" | "defaultType">,
): AdminTransactionTypeFilter {
  if (options?.lockedType) return options.lockedType;
  if (typeParam === "FUNDS" || typeParam === "ALL") return typeParam;
  return options?.defaultType ?? "RECHARGE";
}

/** Query-string filters shared by the earnings tables. */
export type AdminEarningsSearchParams = {
  status?: string;
  operator?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: string;
  page?: string;
};

export type EarningsSort =
  | "date_desc"
  | "date_asc"
  | "commission_desc"
  | "commission_asc"
  | "amount_desc"
  | "amount_asc"
  | "retailer_asc"
  | "operator_asc";

const EARNINGS_SORTS: EarningsSort[] = [
  "date_desc",
  "date_asc",
  "commission_desc",
  "commission_asc",
  "amount_desc",
  "amount_asc",
  "retailer_asc",
  "operator_asc",
];

export function resolveEarningsSort(sortParam: string | undefined): EarningsSort {
  if (sortParam && EARNINGS_SORTS.includes(sortParam as EarningsSort)) {
    return sortParam as EarningsSort;
  }
  return "date_desc";
}

export type EarningsScope = "admin" | "distributor";

const SEARCH_PARAM_KEYS = [
  "status",
  "operator",
  "search",
  "dateFrom",
  "dateTo",
  "type",
  "sort",
  "page",
] as const;

/** Reads the shared ledger/earnings filters from a URL query (API side). */
export function readLedgerSearchParams(
  get: (key: string) => string | undefined,
): AdminTransactionsSearchParams {
  const params: AdminTransactionsSearchParams = {};
  for (const key of SEARCH_PARAM_KEYS) {
    const value = get(key);
    if (value !== undefined && value !== "") params[key] = value;
  }
  return params;
}

/** Builds a query string from filters plus extra flags (web side). */
export function toLedgerQueryString(
  params: AdminTransactionsSearchParams | AdminEarningsSearchParams,
  extra: Record<string, string | boolean | undefined> = {},
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value !== "") query.set(key, value);
  }
  for (const [key, value] of Object.entries(extra)) {
    if (value === undefined || value === false) continue;
    query.set(key, value === true ? "1" : value);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}
