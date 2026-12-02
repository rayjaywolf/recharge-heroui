import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db, transaction, user, type TxStatus } from "@repo/db";
import {
  FUND_TRANSFER_OPERATORS,
  LEDGER_EXCLUDED_OPERATORS,
  RECHARGE_EXCLUDED_OPERATORS,
  resolveCarrierFilterOperators,
  type AdminTransactionTypeFilter,
} from "@repo/shared/transaction-filters";
import {
  clampPage,
  EXPORT_MAX_ROWS,
  parsePageParam,
  TABLE_PAGE_SIZE,
} from "@repo/shared/table-pagination";
import {
  resolveTransactionsSort,
  resolveTransactionTypeFilter,
  type AdminTransactionsSearchParams,
  type FetchAdminTransactionsOptions,
  type TransactionsSort,
} from "@repo/shared/ledger-query-params";

export type TransactionRowJson = {
  id: string;
  userId: string;
  targetPhone: string;
  operator: string;
  amount: number;
  circleCode: string | null;
  provider: string | null;
  status: string;
  apiReferenceId: string | null;
  apiMessage: string | null;
  idempotencyKey: string | null;
  retailerCommission: number;
  distributorCommission: number;
  adminCommission: number;
  openingBalance: number;
  closingBalance: number;
  createdAt: string;
  updatedAt: string;
  user: {
    name: string;
    email: string | null;
    phoneNumber: string | null;
    whatsappNumber: string | null;
  };
  userRole: string;
  rechargerDistributorId: string | null;
};

/** Match recharge amount when search text appears in the digits (e.g. "147" → ₹147, ₹1147). */
export function transactionAmountSearchCondition(search: string): SQL {
  const pattern = `%${search}%`;
  return sql`CAST(${transaction.amount} AS TEXT) LIKE ${pattern}`;
}

export function transactionsOrderBy(
  sort: TransactionsSort,
  options?: { scopedUser?: boolean },
) {
  switch (sort) {
    case "date_asc":
      return asc(transaction.createdAt);
    case "amount_desc":
      return desc(transaction.amount);
    case "amount_asc":
      return asc(transaction.amount);
    case "retailer_asc":
      return options?.scopedUser
        ? asc(transaction.operator)
        : asc(sql`COALESCE(${user.storeName}, ${user.name})`);
    case "operator_asc":
      return asc(transaction.operator);
    case "date_desc":
    default:
      return desc(transaction.createdAt);
  }
}

function applyTransactionTypeCondition(
  conditions: SQL[],
  type: AdminTransactionTypeFilter,
) {
  if (type === "FUNDS") {
    conditions.push(
      inArray(transaction.operator, [...FUND_TRANSFER_OPERATORS]),
    );
  } else if (type === "RECHARGE") {
    conditions.push(
      notInArray(transaction.operator, [...RECHARGE_EXCLUDED_OPERATORS]),
    );
  } else {
    conditions.push(
      notInArray(transaction.operator, [...LEDGER_EXCLUDED_OPERATORS]),
    );
  }
}

export function buildTransactionWhereClause(
  params: AdminTransactionsSearchParams,
  options?: FetchAdminTransactionsOptions,
): SQL | undefined {
  const type = resolveTransactionTypeFilter(params.type, options);
  const status =
    options?.lockedStatus ??
    (params.status && params.status !== "ALL" ? params.status : undefined);

  const conditions: SQL[] = [];

  if (options?.userId) {
    conditions.push(eq(transaction.userId, options.userId));
  } else if (options?.networkDistributorId) {
    conditions.push(
      or(
        eq(transaction.userId, options.networkDistributorId),
        eq(user.distributorId, options.networkDistributorId),
      )!,
    );
  }

  const singleUserScope = Boolean(options?.userId);
  const skipTypeFilter =
    (singleUserScope || options?.networkDistributorId) && type === "ALL";
  if (!skipTypeFilter) {
    applyTransactionTypeCondition(conditions, type);
  }

  if (status) {
    conditions.push(eq(transaction.status, status as TxStatus));
  }

  const carrierOperators = resolveCarrierFilterOperators(params.operator ?? "");
  if (carrierOperators.length === 1) {
    conditions.push(eq(transaction.operator, carrierOperators[0]!));
  } else if (carrierOperators.length > 1) {
    conditions.push(inArray(transaction.operator, carrierOperators));
  }

  const search = params.search?.trim();
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      singleUserScope
        ? or(
            ilike(transaction.targetPhone, pattern),
            ilike(transaction.apiReferenceId, pattern),
            ilike(transaction.id, pattern),
            ilike(transaction.apiMessage, pattern),
            transactionAmountSearchCondition(search),
          )!
        : or(
            ilike(transaction.targetPhone, pattern),
            ilike(transaction.apiReferenceId, pattern),
            ilike(transaction.id, pattern),
            ilike(transaction.apiMessage, pattern),
            transactionAmountSearchCondition(search),
            ilike(user.name, pattern),
            ilike(user.storeName, pattern),
            ilike(user.email, pattern),
          )!,
    );
  }

  if (params.dateFrom) {
    conditions.push(gte(transaction.createdAt, new Date(params.dateFrom)));
  }

  if (params.dateTo) {
    const endsAt = new Date(params.dateTo);
    endsAt.setDate(endsAt.getDate() + 1);
    conditions.push(lte(transaction.createdAt, endsAt));
  }

  return and(...conditions);
}

export async function fetchAdminTransactions(
  params: AdminTransactionsSearchParams,
  options?: FetchAdminTransactionsOptions,
): Promise<{
  rows: TransactionRowJson[];
  type: AdminTransactionTypeFilter;
  status: string;
  sort: TransactionsSort;
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  const type = resolveTransactionTypeFilter(params.type, options);
  const status =
    options?.lockedStatus ?? (params.status && params.status !== "ALL" ? params.status : "ALL");
  const sort = resolveTransactionsSort(params.sort);
  const whereClause = buildTransactionWhereClause(params, options);
  const paginate = options?.paginate ?? false;
  const exportAll = options?.exportAll ?? false;
  const pageSize = TABLE_PAGE_SIZE;
  const requestedPage = parsePageParam(params.page);

  const [{ value: totalCount }] = await db
    .select({ value: count() })
    .from(transaction)
    .innerJoin(user, eq(transaction.userId, user.id))
    .where(whereClause);

  const page = paginate ? clampPage(requestedPage, totalCount, pageSize) : 1;
  const rowLimit = exportAll
    ? EXPORT_MAX_ROWS
    : paginate
      ? pageSize
      : 150;
  const rowOffset = paginate && !exportAll ? (page - 1) * pageSize : 0;

  const baseQuery = db
    .select({
      id: transaction.id,
      userId: transaction.userId,
      targetPhone: transaction.targetPhone,
      operator: transaction.operator,
      amount: transaction.amount,
      circleCode: transaction.circleCode,
      provider: transaction.provider,
      status: transaction.status,
      apiReferenceId: transaction.apiReferenceId,
      apiMessage: transaction.apiMessage,
      idempotencyKey: transaction.idempotencyKey,
      retailerCommission: transaction.retailerCommission,
      distributorCommission: transaction.distributorCommission,
      adminCommission: transaction.adminCommission,
      openingBalance: transaction.openingBalance,
      closingBalance: transaction.closingBalance,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
      userName: user.name,
      userStoreName: user.storeName,
      userEmail: user.email,
      userPhoneNumber: user.phoneNumber,
      userWhatsappNumber: user.whatsappNumber,
      userRole: user.role,
      rechargerDistributorId: user.distributorId,
    })
    .from(transaction)
    .innerJoin(user, eq(transaction.userId, user.id))
    .where(whereClause)
    .orderBy(
      transactionsOrderBy(sort, {
        scopedUser: Boolean(options?.userId),
      }),
    )
    .limit(rowLimit);

  const transactions =
    rowOffset > 0 ? await baseQuery.offset(rowOffset) : await baseQuery;

  const rows: TransactionRowJson[] = transactions.map((tx) => ({
    id: tx.id,
    userId: tx.userId,
    targetPhone: tx.targetPhone,
    operator: tx.operator,
    amount: tx.amount,
    circleCode: tx.circleCode,
    provider: tx.provider,
    status: tx.status,
    apiReferenceId: tx.apiReferenceId,
    apiMessage: tx.apiMessage,
    idempotencyKey: tx.idempotencyKey,
    retailerCommission: tx.retailerCommission,
    distributorCommission: tx.distributorCommission,
    adminCommission: tx.adminCommission,
    openingBalance: tx.openingBalance,
    closingBalance: tx.closingBalance,
    createdAt: tx.createdAt.toISOString(),
    updatedAt: tx.updatedAt.toISOString(),
    user: {
      name: tx.userStoreName || tx.userName,
      email: tx.userEmail,
      phoneNumber: tx.userPhoneNumber,
      whatsappNumber: tx.userWhatsappNumber,
    },
    userRole: tx.userRole,
    rechargerDistributorId: tx.rechargerDistributorId,
  }));

  return { rows, type, status, sort, totalCount, page, pageSize };
}
