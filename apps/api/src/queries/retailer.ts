/**
 * Retailer data used by BOTH the mobile app routes (`/api/retailer/*`,
 * `/api/recharge/*`) and the web dashboard routes (`/api/web/retailer/*`).
 * Change a rule here and both apps pick it up on the next deploy.
 */
import { and, asc, desc, eq, gt, gte, inArray, lte, notInArray, sum, type SQL } from "drizzle-orm";
import {
  commissionRule,
  db,
  dispute,
  fundRequest,
  retailerCommissionOverride,
  transaction,
} from "@repo/db";
import {
  FUND_TRANSFER_OPERATORS,
  LEDGER_EXCLUDED_OPERATORS,
  RECHARGE_EXCLUDED_OPERATORS,
} from "@repo/shared/transaction-filters";

/** Wallet movements: admin credits/debits and distributor transfers. */
export const WALLET_OPERATORS = [
  ...LEDGER_EXCLUDED_OPERATORS,
  ...FUND_TRANSFER_OPERATORS,
] as const;

/** Operators that are wallet movements, not recharges. */
export const NON_RECHARGE_OPERATORS = RECHARGE_EXCLUDED_OPERATORS;

/** Only real recharges (no wallet movements). */
export function rechargeOnly(): SQL {
  return notInArray(transaction.operator, [...RECHARGE_EXCLUDED_OPERATORS]);
}

/** Transactions that earned this retailer a commission. */
export function retailerEarningsWhere(retailerId: string): SQL {
  return and(
    eq(transaction.userId, retailerId),
    gt(transaction.retailerCommission, 0),
  )!;
}

/** Commission earned in a date range (both ends included). */
export function retailerEarningsBetween(retailerId: string, start: Date, end: Date): SQL {
  return and(
    retailerEarningsWhere(retailerId),
    gte(transaction.createdAt, start),
    lte(transaction.createdAt, end),
  )!;
}

export async function getRetailerLifetimeEarnings(retailerId: string): Promise<number> {
  const [row] = await db
    .select({ total: sum(transaction.retailerCommission) })
    .from(transaction)
    .where(retailerEarningsWhere(retailerId));
  return Number(row?.total ?? 0);
}

/** Commission rate per operator, with this retailer's custom rates applied. */
export async function getRetailerCommissionRates(retailerId: string) {
  const [rules, overrides] = await Promise.all([
    db
      .select({
        id: commissionRule.id,
        operator: commissionRule.operator,
        retailerMargin: commissionRule.retailerMargin,
        updatedAt: commissionRule.updatedAt,
      })
      .from(commissionRule)
      .orderBy(asc(commissionRule.operator)),
    db
      .select({
        operator: retailerCommissionOverride.operator,
        retailerMargin: retailerCommissionOverride.retailerMargin,
        updatedAt: retailerCommissionOverride.updatedAt,
      })
      .from(retailerCommissionOverride)
      .where(eq(retailerCommissionOverride.userId, retailerId)),
  ]);

  const overrideByOperator = new Map(overrides.map((row) => [row.operator, row]));

  return rules.map((rule) => {
    const override = overrideByOperator.get(rule.operator);
    return {
      id: rule.id,
      operator: rule.operator,
      retailerMargin: override?.retailerMargin ?? rule.retailerMargin,
      isCustom: Boolean(override),
      updatedAt: (override?.updatedAt ?? rule.updatedAt).toISOString(),
    };
  });
}

/** Recent wallet movements and fund requests for the funds / funding-history screens. */
export async function getRetailerWalletHistory(retailerId: string) {
  const [walletTx, fundRequests] = await Promise.all([
    db
      .select({
        id: transaction.id,
        amount: transaction.amount,
        status: transaction.status,
        operator: transaction.operator,
        apiMessage: transaction.apiMessage,
        createdAt: transaction.createdAt,
      })
      .from(transaction)
      .where(
        and(
          eq(transaction.userId, retailerId),
          inArray(transaction.operator, [...WALLET_OPERATORS]),
        ),
      )
      .orderBy(desc(transaction.createdAt))
      .limit(50),
    db
      .select({
        id: fundRequest.id,
        amount: fundRequest.amount,
        remarks: fundRequest.remarks,
        status: fundRequest.status,
        distributorId: fundRequest.distributorId,
        createdAt: fundRequest.createdAt,
      })
      .from(fundRequest)
      .where(eq(fundRequest.retailerId, retailerId))
      .orderBy(desc(fundRequest.createdAt))
      .limit(30),
  ]);

  return { walletTx, fundRequests };
}

/** Disputes raised on this retailer's transactions, newest first. */
export async function getRetailerDisputes(retailerId: string) {
  const rows = await db
    .select({
      id: dispute.id,
      transactionId: dispute.transactionId,
      subject: dispute.subject,
      message: dispute.message,
      status: dispute.status,
      adminNote: dispute.adminNote,
      createdAt: dispute.createdAt,
      resolvedAt: dispute.resolvedAt,
      transactionStatus: transaction.status,
      operator: transaction.operator,
      amount: transaction.amount,
      targetPhone: transaction.targetPhone,
      apiReferenceId: transaction.apiReferenceId,
    })
    .from(dispute)
    .innerJoin(transaction, eq(dispute.transactionId, transaction.id))
    .where(eq(transaction.userId, retailerId))
    .orderBy(desc(dispute.createdAt));

  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
  }));
}

/** Recharges a retailer can raise a dispute about (newest 300). */
export async function getRetailerDisputableRecharges(retailerId: string) {
  return db
    .select({
      id: transaction.id,
      targetPhone: transaction.targetPhone,
      operator: transaction.operator,
      amount: transaction.amount,
      status: transaction.status,
      apiReferenceId: transaction.apiReferenceId,
      createdAt: transaction.createdAt,
    })
    .from(transaction)
    .where(and(eq(transaction.userId, retailerId), rechargeOnly()))
    .orderBy(desc(transaction.createdAt))
    .limit(300);
}
