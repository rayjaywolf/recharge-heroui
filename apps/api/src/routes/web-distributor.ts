/**
 * Page data for the distributor web dashboard. Each endpoint returns what one
 * Next.js page renders, so the web app never queries the database itself.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lt,
  notInArray,
  or,
  sum,
} from "drizzle-orm";
import { Hono } from "hono";
import { commissionRule, db, dispute, fundRequest, transaction, user } from "@repo/db";
import { readLedgerSearchParams } from "@repo/shared/ledger-query-params";
import { computePercentChange, getDayBounds } from "@repo/shared/stat-trend";
import {
  LEDGER_EXCLUDED_OPERATORS,
  RECHARGE_EXCLUDED_OPERATORS,
} from "@repo/shared/transaction-filters";

import { requireDistributor, type AppVariables } from "../middleware";
import { fetchDistributorEarnings } from "../queries/distributor-earnings";
import {
  buildDistributorRechargeActivityFilter,
  buildDistributorRechargeVolumeFilter,
} from "../queries/recharge-volume";
import { fetchAdminTransactions } from "../queries/transactions";
import { readFetchFlags } from "./web-helpers";

export const webDistributorRoutes = new Hono<{ Variables: AppVariables }>();

webDistributorRoutes.use("/api/web/distributor/*", requireDistributor);

const WALLET_OPERATORS = [
  "MANUAL_CREDIT",
  "MANUAL_DEBIT",
  "FUNDS_SENT",
  "FUNDS_RECEIVED",
] as const;

async function networkSuccessRateBetween(
  activityFilter: ReturnType<typeof buildDistributorRechargeActivityFilter>,
  start: Date,
  end?: Date,
) {
  const conditions = [activityFilter, gte(transaction.createdAt, start)];
  if (end) conditions.push(lt(transaction.createdAt, end));

  const rows = await db
    .select({ status: transaction.status })
    .from(transaction)
    .where(and(...conditions));

  const successCount = rows.filter((t) => t.status === "SUCCESS").length;
  const total = rows.length;
  return total > 0 ? Math.round((successCount / total) * 100) : 100;
}

webDistributorRoutes.get("/api/web/distributor/overview", async (c) => {
  const distributor = c.get("dbUser");
  const { todayStart, yesterdayStart } = getDayBounds(new Date());

  const retailers = await db
    .select({ id: user.id, accountStatus: user.accountStatus })
    .from(user)
    .where(eq(user.distributorId, distributor.id));

  const retailerIds = retailers.map((r) => r.id);
  const rechargeVolumeFilter = buildDistributorRechargeVolumeFilter(
    distributor.id,
    retailerIds,
  );
  const rechargeActivityFilter = buildDistributorRechargeActivityFilter(
    distributor.id,
    retailerIds,
  );

  const [networkVolumeRow, networkCountRow, todaysNetworkVolumeRow] =
    await Promise.all([
      db
        .select({ total: sum(transaction.amount) })
        .from(transaction)
        .where(rechargeVolumeFilter),
      db.select({ count: count() }).from(transaction).where(rechargeVolumeFilter),
      db
        .select({ total: sum(transaction.amount) })
        .from(transaction)
        .where(and(rechargeVolumeFilter, gte(transaction.createdAt, todayStart))),
    ]);

  const totalNetworkVolume = Number(networkVolumeRow[0]?.total ?? 0);
  const totalNetworkRecharges = networkCountRow[0]?.count ?? 0;
  const todaysNetworkVolume = Number(todaysNetworkVolumeRow[0]?.total ?? 0);

  const [
    [todaysInflowRow],
    [yesterdaysInflowRow],
    [todaysNewRetailersRow],
    [yesterdaysNewRetailersRow],
    yesterdaySuccessRate,
  ] = await Promise.all([
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(
        and(
          eq(transaction.userId, distributor.id),
          eq(transaction.operator, "FUNDS_RECEIVED"),
          eq(transaction.status, "SUCCESS"),
          gte(transaction.createdAt, todayStart),
        ),
      ),
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(
        and(
          eq(transaction.userId, distributor.id),
          eq(transaction.operator, "FUNDS_RECEIVED"),
          eq(transaction.status, "SUCCESS"),
          gte(transaction.createdAt, yesterdayStart),
          lt(transaction.createdAt, todayStart),
        ),
      ),
    db
      .select({ count: count() })
      .from(user)
      .where(
        and(
          eq(user.distributorId, distributor.id),
          gte(user.createdAt, todayStart),
        ),
      ),
    db
      .select({ count: count() })
      .from(user)
      .where(
        and(
          eq(user.distributorId, distributor.id),
          gte(user.createdAt, yesterdayStart),
          lt(user.createdAt, todayStart),
        ),
      ),
    networkSuccessRateBetween(rechargeActivityFilter, yesterdayStart, todayStart),
  ]);

  const todaysResolvedTx = await db
    .select({ status: transaction.status })
    .from(transaction)
    .where(and(rechargeActivityFilter, gte(transaction.createdAt, todayStart)));

  const successCount = todaysResolvedTx.filter((t) => t.status === "SUCCESS").length;
  const totalResolved = todaysResolvedTx.length;
  const successRate =
    totalResolved > 0 ? Math.round((successCount / totalResolved) * 100) : 100;

  const todaysInflow = Number(todaysInflowRow?.total ?? 0);
  const yesterdaysInflow = Number(yesterdaysInflowRow?.total ?? 0);

  const recentLedger = await db
    .select({
      id: transaction.id,
      createdAt: transaction.createdAt,
      operator: transaction.operator,
      targetPhone: transaction.targetPhone,
      amount: transaction.amount,
      status: transaction.status,
      rechargerName: user.name,
      rechargerRole: user.role,
      rechargerDistributorId: user.distributorId,
    })
    .from(transaction)
    .innerJoin(user, eq(transaction.userId, user.id))
    .where(
      and(
        or(
          eq(transaction.userId, distributor.id),
          eq(user.distributorId, distributor.id),
        )!,
        notInArray(transaction.operator, [...LEDGER_EXCLUDED_OPERATORS]),
      ),
    )
    .orderBy(desc(transaction.createdAt))
    .limit(20);

  return c.json({
    balance: distributor.balance,
    assignedRetailersCount: retailers.length,
    activeRetailersCount: retailers.filter((r) => r.accountStatus === "APPROVED").length,
    pendingRetailersCount: retailers.filter((r) => r.accountStatus === "PENDING").length,
    totalNetworkVolume,
    totalNetworkRecharges,
    todaysNetworkVolume,
    successCount,
    totalResolved,
    successRate,
    walletTrend: computePercentChange(todaysInflow, yesterdaysInflow),
    retailersTrend: computePercentChange(
      todaysNewRetailersRow?.count ?? 0,
      yesterdaysNewRetailersRow?.count ?? 0,
    ),
    networkVolumeTrend: computePercentChange(
      totalNetworkVolume,
      totalNetworkVolume - todaysNetworkVolume,
    ),
    successRateTrend: computePercentChange(successRate, yesterdaySuccessRate),
    recentLedger,
  });
});

webDistributorRoutes.get("/api/web/distributor/commissions", async (c) => {
  const rules = await db
    .select({
      id: commissionRule.id,
      operator: commissionRule.operator,
      distributorMargin: commissionRule.distributorMargin,
      retailerMargin: commissionRule.retailerMargin,
    })
    .from(commissionRule)
    .orderBy(asc(commissionRule.operator));

  return c.json({ rules });
});

webDistributorRoutes.get("/api/web/distributor/earnings", async (c) => {
  const distributor = c.get("dbUser");
  const params = readLedgerSearchParams((key) => c.req.query(key));
  return c.json(
    await fetchDistributorEarnings(distributor, params, readFetchFlags(c)),
  );
});

webDistributorRoutes.get("/api/web/distributor/funds", async (c) => {
  const distributor = c.get("dbUser");

  const [pendingRequests, walletTx, fundRequests] = await Promise.all([
    db
      .select({
        id: fundRequest.id,
        amount: fundRequest.amount,
        remarks: fundRequest.remarks,
        createdAt: fundRequest.createdAt,
        retailerName: user.name,
      })
      .from(fundRequest)
      .innerJoin(user, eq(fundRequest.retailerId, user.id))
      .where(
        and(
          eq(fundRequest.distributorId, distributor.id),
          eq(fundRequest.status, "PENDING"),
        ),
      )
      .orderBy(desc(fundRequest.createdAt)),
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
          eq(transaction.userId, distributor.id),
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
        createdAt: fundRequest.createdAt,
        retailerName: user.name,
      })
      .from(fundRequest)
      .innerJoin(user, eq(fundRequest.retailerId, user.id))
      .where(eq(fundRequest.distributorId, distributor.id))
      .orderBy(desc(fundRequest.createdAt))
      .limit(30),
  ]);

  return c.json({ pendingRequests, walletTx, fundRequests });
});

webDistributorRoutes.get("/api/web/distributor/ledger", async (c) => {
  const distributor = c.get("dbUser");
  const params = readLedgerSearchParams((key) => c.req.query(key));
  return c.json(
    await fetchAdminTransactions(params, {
      ...readFetchFlags(c),
      defaultType: "ALL",
      networkDistributorId: distributor.id,
    }),
  );
});

const retailerColumns = {
  id: true,
  name: true,
  email: true,
  phoneNumber: true,
  whatsappNumber: true,
  balance: true,
  accountStatus: true,
  createdAt: true,
  distributorId: true,
} as const;

function toRetailerRow(r: {
  id: string;
  name: string;
  email: string | null;
  phoneNumber: string | null;
  whatsappNumber: string | null;
  balance: number;
  accountStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  createdAt: Date;
  transactions: { id: string }[];
}) {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    phoneNumber: r.phoneNumber,
    whatsappNumber: r.whatsappNumber,
    balance: r.balance,
    accountStatus: r.accountStatus,
    createdAt: r.createdAt.toISOString(),
    transactionCount: r.transactions.length,
  };
}

webDistributorRoutes.get("/api/web/distributor/retailers", async (c) => {
  const distributor = c.get("dbUser");
  const retailers = await db.query.user.findMany({
    where: eq(user.distributorId, distributor.id),
    columns: retailerColumns,
    with: { transactions: { columns: { id: true } } },
    orderBy: desc(user.createdAt),
  });
  return c.json({ retailers: retailers.map(toRetailerRow) });
});

webDistributorRoutes.get("/api/web/distributor/retailers/:id", async (c) => {
  const distributor = c.get("dbUser");
  const id = c.req.param("id");

  const found = await db.query.user.findFirst({
    where: eq(user.id, id),
    columns: {
      ...retailerColumns,
      storeName: true,
      address: true,
      state: true,
      pincode: true,
      businessType: true,
      earnings: true,
      aadharNumber: true,
      panNumber: true,
      gstNumber: true,
    },
    with: {
      transactions: {
        orderBy: (transactions, { desc: descending }) => [
          descending(transactions.createdAt),
        ],
        limit: 20,
      },
    },
  });

  if (!found || found.distributorId !== distributor.id) {
    return c.json({ error: "Not found" }, 404);
  }

  const successRechargeFilter = and(
    eq(transaction.userId, id),
    eq(transaction.status, "SUCCESS"),
    notInArray(transaction.operator, [...RECHARGE_EXCLUDED_OPERATORS]),
  );

  const [[volumeRow], [txCountRow]] = await Promise.all([
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(successRechargeFilter),
    db.select({ total: count() }).from(transaction).where(successRechargeFilter),
  ]);

  return c.json({
    retailer: found,
    allTimeVolume: Number(volumeRow?.total ?? 0),
    transactionCount: txCountRow?.total ?? 0,
  });
});

webDistributorRoutes.get("/api/web/distributor/support", async (c) => {
  const distributor = c.get("dbUser");

  const [txOptions, disputes] = await Promise.all([
    db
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
      .innerJoin(user, eq(transaction.userId, user.id))
      .where(
        and(
          notInArray(transaction.operator, [...WALLET_OPERATORS]),
          or(
            eq(transaction.userId, distributor.id),
            eq(user.distributorId, distributor.id),
          ),
        ),
      )
      .orderBy(desc(transaction.createdAt))
      .limit(300),
    db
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
      .where(eq(dispute.distributorId, distributor.id))
      .orderBy(desc(dispute.createdAt)),
  ]);

  return c.json({ txOptions, disputes });
});

webDistributorRoutes.get("/api/web/distributor/support/:id", async (c) => {
  const distributor = c.get("dbUser");

  const [detail] = await db
    .select({
      id: dispute.id,
      subject: dispute.subject,
      message: dispute.message,
      status: dispute.status,
      adminNote: dispute.adminNote,
      createdAt: dispute.createdAt,
      resolvedAt: dispute.resolvedAt,
      transactionId: dispute.transactionId,
      operator: transaction.operator,
      targetPhone: transaction.targetPhone,
      amount: transaction.amount,
      transactionStatus: transaction.status,
      apiReferenceId: transaction.apiReferenceId,
      apiMessage: transaction.apiMessage,
    })
    .from(dispute)
    .innerJoin(transaction, eq(dispute.transactionId, transaction.id))
    .where(
      and(
        eq(dispute.id, c.req.param("id")),
        eq(dispute.distributorId, distributor.id),
      ),
    )
    .limit(1);

  if (!detail) return c.json({ error: "Not found" }, 404);
  return c.json({ detail });
});
