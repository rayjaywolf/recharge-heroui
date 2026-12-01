import { and, eq, sql } from "drizzle-orm";
import { db, transaction, user } from "@repo/db";

import { resolveCommissionAmountsForUser } from "./commission-margins";
import { incrementBalance } from "./db-utils";
import { creditAdminCommission } from "./user-earnings";
import { validateProviderCredentials } from "./env-validation";
import {
  notifyDistributorRechargeSettled,
  resolveRechargeSettlementOutcome,
} from "./notifications";
import { checkA1TopupStatus } from "./a1topup";
import { getAvailableProviders, type LiveProvider } from "./env-validation";
import {
  parseRechargeProviderResponse,
  type ParsedRechargeResponse,
} from "./recharge-gateway";
import { checkMRoboticsStatus } from "./mrobotics";
import { checkRoboticExchangeStatus } from "./roboticexchange";
import { checkRealRoboStatus } from "./realrobo";
import { checkJioPosLiteStatus } from "./jioposlite";

const DEFAULT_LIMIT = 50;

export type SyncPendingResult = {
  checked: number;
  updated: number;
  succeeded: number;
  failed: number;
  stillPending: number;
  errors: Array<{ transactionId: string; message: string }>;
};

/** @deprecated Use SyncPendingResult */
export type SyncPendingRealRoboResult = SyncPendingResult;

type PendingTransaction = typeof transaction.$inferSelect;

type DbClient = Pick<typeof db, "select" | "update" | "delete" | "insert" | "transaction">;

export type RechargeCommissions = {
  retailerCommission: number;
  distributorCommission: number;
  adminCommission: number;
};

/**
 * The single PENDING -> SUCCESS | FAILED transition for a recharge, shared by
 * the initial recharge request and by polling / provider callbacks.
 *
 * Must run inside a DB transaction. The status flip is conditional on PENDING,
 * so only one caller ever applies the side-effects:
 *   - SUCCESS: credit retailer / distributor / admin commissions.
 *   - FAILED + refund: return the amount to the wallet and record the ledger
 *     closing balance as the opening balance (the debit did not stick).
 *
 * Returns the settled row, or null if the row was no longer PENDING.
 */
export async function applyRechargeSettlement(
  dbTx: DbClient,
  params: {
    tx: Pick<PendingTransaction, "id" | "userId" | "amount" | "openingBalance">;
    parsed: Pick<ParsedRechargeResponse, "finalStatus" | "apiMessage" | "apiReferenceId" | "shouldRefund">;
    finalStatus: "SUCCESS" | "FAILED";
    distributorId: string | null;
    commissions: RechargeCommissions;
    /** Extra columns to write with the transition (e.g. the provider used). */
    extra?: Partial<Pick<PendingTransaction, "provider">>;
  },
): Promise<PendingTransaction | null> {
  const { tx, parsed, finalStatus, distributorId, commissions, extra } = params;
  const refund = finalStatus === "FAILED" && parsed.shouldRefund;

  const [settled] = await dbTx
    .update(transaction)
    .set({
      ...extra,
      status: finalStatus,
      apiMessage: parsed.apiMessage,
      apiReferenceId: parsed.apiReferenceId,
      ...(finalStatus === "SUCCESS" ? commissions : {}),
      ...(refund ? { closingBalance: tx.openingBalance } : {}),
    })
    .where(and(eq(transaction.id, tx.id), eq(transaction.status, "PENDING")))
    .returning();

  if (!settled) return null;

  if (refund) {
    await dbTx
      .update(user)
      .set(incrementBalance(tx.amount))
      .where(eq(user.id, tx.userId));
  }

  if (finalStatus === "SUCCESS") {
    if (commissions.retailerCommission > 0) {
      await dbTx
        .update(user)
        .set({ earnings: sql`${user.earnings} + ${commissions.retailerCommission}` })
        .where(eq(user.id, tx.userId));
    }

    if (commissions.distributorCommission > 0 && distributorId) {
      await dbTx
        .update(user)
        .set({ earnings: sql`${user.earnings} + ${commissions.distributorCommission}` })
        .where(eq(user.id, distributorId));
    }

    if (commissions.adminCommission > 0) {
      await creditAdminCommission(dbTx, commissions.adminCommission);
    }
  }

  return settled;
}

export async function settlePendingTransaction(
  tx: PendingTransaction,
  parsed: ParsedRechargeResponse,
): Promise<"unchanged" | "updated"> {
  if (parsed.finalStatus === "PENDING") {
    if (
      parsed.apiMessage === tx.apiMessage &&
      (parsed.apiReferenceId ?? null) === (tx.apiReferenceId ?? null)
    ) {
      return "unchanged";
    }

    const [updated] = await db
      .update(transaction)
      .set({
        apiMessage: parsed.apiMessage,
        apiReferenceId: parsed.apiReferenceId ?? tx.apiReferenceId,
      })
      .where(and(eq(transaction.id, tx.id), eq(transaction.status, "PENDING")))
      .returning({ id: transaction.id });

    if (!updated) {
      return "unchanged";
    }

    return "updated";
  }

  const [txUser] = await db
    .select({
      distributorId: user.distributorId,
      role: user.role,
      name: user.name,
    })
    .from(user)
    .where(eq(user.id, tx.userId))
    .limit(1);

  const commissions = await resolveCommissionAmountsForUser(db, {
    userId: tx.userId,
    operator: tx.operator,
    amount: tx.amount,
    userRole: txUser?.role ?? "RETAILER",
    distributorId: txUser?.distributorId ?? null,
  });

  const finalStatus = parsed.finalStatus;
  const settled = await db.transaction(async (dbTx) =>
    applyRechargeSettlement(dbTx, {
      tx,
      parsed,
      finalStatus,
      distributorId: txUser?.distributorId ?? null,
      commissions: {
        retailerCommission: commissions.retailerCommission,
        distributorCommission: commissions.distributorCommission,
        adminCommission: commissions.adminCommission,
      },
    }),
  );

  if (settled && txUser) {
    await notifyDistributorRechargeSettled({
      transactionId: tx.id,
      operator: tx.operator,
      amount: tx.amount,
      targetPhone: tx.targetPhone,
      actorName: txUser.name,
      actorRole: txUser.role,
      userId: tx.userId,
      distributorId: txUser.distributorId,
      outcome: resolveRechargeSettlementOutcome({
        status: finalStatus,
        refunded: parsed.shouldRefund && finalStatus === "FAILED",
      }),
    });
  }

  return settled ? "updated" : "unchanged";
}

function emptySyncResult(): SyncPendingResult {
  return {
    checked: 0,
    updated: 0,
    succeeded: 0,
    failed: 0,
    stillPending: 0,
    errors: [],
  };
}

function mergeSyncResults(...results: SyncPendingResult[]): SyncPendingResult {
  return results.reduce(
    (acc, result) => ({
      checked: acc.checked + result.checked,
      updated: acc.updated + result.updated,
      succeeded: acc.succeeded + result.succeeded,
      failed: acc.failed + result.failed,
      stillPending: acc.stillPending + result.stillPending,
      errors: [...acc.errors, ...result.errors],
    }),
    emptySyncResult(),
  );
}

async function syncPendingProviderTransactions(
  provider: LiveProvider,
  options?: { userId?: string; limit?: number },
): Promise<SyncPendingResult> {
  validateProviderCredentials(provider);

  const result = emptySyncResult();
  const limit = options?.limit ?? DEFAULT_LIMIT;

  const conditions = [
    eq(transaction.status, "PENDING"),
    eq(transaction.provider, provider),
  ];
  if (options?.userId) {
    conditions.push(eq(transaction.userId, options.userId));
  }

  const pending = await db
    .select()
    .from(transaction)
    .where(and(...conditions))
    .limit(limit);

  for (const tx of pending) {
    result.checked += 1;

    try {
      const apiResult =
        provider === "REALROBO"
          ? await checkRealRoboStatus(tx.id)
          : provider === "JIOPOSLITE"
            ? await checkJioPosLiteStatus(tx.id)
            : provider === "A1TOPUP"
              ? await checkA1TopupStatus(tx.id)
              : provider === "ROBOTICEXCHANGE"
                ? await checkRoboticExchangeStatus(tx.id)
                : await checkMRoboticsStatus(tx.id);

      const parsed = parseRechargeProviderResponse(provider, apiResult, tx.id);
      const outcome = await settlePendingTransaction(tx, parsed);

      if (parsed.finalStatus === "PENDING") {
        result.stillPending += 1;
      } else if (parsed.finalStatus === "SUCCESS") {
        result.succeeded += 1;
      } else if (parsed.finalStatus === "FAILED") {
        result.failed += 1;
      }

      if (outcome === "updated") {
        result.updated += 1;
      }
    } catch (err) {
      result.errors.push({
        transactionId: tx.id,
        message:
          err instanceof Error
            ? err.message
            : `${provider} status check failed`,
      });
    }
  }

  return result;
}

/** Poll configured providers for pending recharges and update local rows. */
export async function syncPendingRechargeTransactions(
  options?: { userId?: string; limit?: number },
): Promise<SyncPendingResult> {
  const configured = new Set(getAvailableProviders());
  const providers: LiveProvider[] = [
    "REALROBO",
    "JIOPOSLITE",
    "A1TOPUP",
    "MROBOTICS",
    "ROBOTICEXCHANGE",
  ];
  const results: SyncPendingResult[] = [];

  for (const provider of providers) {
    if (!configured.has(provider)) continue;
    results.push(await syncPendingProviderTransactions(provider, options));
  }

  return mergeSyncResults(...results);
}

/** Poll RealRobo for pending recharges and update local transaction rows. */
export async function syncPendingRealRoboTransactions(
  options?: { userId?: string; limit?: number },
): Promise<SyncPendingResult> {
  return syncPendingProviderTransactions("REALROBO", options);
}

/** Poll Jio Pos Lite for pending recharges and update local transaction rows. */
export async function syncPendingJioPosLiteTransactions(
  options?: { userId?: string; limit?: number },
): Promise<SyncPendingResult> {
  return syncPendingProviderTransactions("JIOPOSLITE", options);
}

/** Poll A1Topup for pending recharges and update local transaction rows. */
export async function syncPendingA1TopupTransactions(
  options?: { userId?: string; limit?: number },
): Promise<SyncPendingResult> {
  return syncPendingProviderTransactions("A1TOPUP", options);
}

export async function syncPendingRealRoboTransactionsForUser(
  userId: string,
  options?: { limit?: number },
): Promise<SyncPendingResult> {
  return syncPendingRealRoboTransactions({ ...options, userId });
}

export async function syncPendingJioPosLiteTransactionsForUser(
  userId: string,
  options?: { limit?: number },
): Promise<SyncPendingResult> {
  return syncPendingJioPosLiteTransactions({ ...options, userId });
}

export async function syncPendingRechargeTransactionsForUser(
  userId: string,
  options?: { limit?: number },
): Promise<SyncPendingResult> {
  return syncPendingRechargeTransactions({ ...options, userId });
}
