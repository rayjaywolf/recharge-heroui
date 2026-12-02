/**
 * Page data for the retailer web dashboard. Each endpoint returns what one
 * Next.js page renders, so the web app never queries the database itself.
 */
import { and, count, desc, eq, gte, lt, notInArray, sum } from "drizzle-orm";
import { Hono } from "hono";
import {
  db,
  dispute,
  transaction,
} from "@repo/db";
import { readLedgerSearchParams } from "@repo/shared/ledger-query-params";
import { computePercentChange, getDayBounds } from "@repo/shared/stat-trend";
import { LEDGER_EXCLUDED_OPERATORS } from "@repo/shared/transaction-filters";

import { requireRetailer, type AppVariables } from "../middleware";
import {
  buildRetailerRechargeActivityFilter,
  buildRetailerRechargeVolumeFilter,
} from "../queries/recharge-volume";
import { fetchRetailerEarnings } from "../queries/retailer-earnings";
import {
  getRetailerCommissionRates,
  getRetailerDisputableRecharges,
  getRetailerDisputes,
  getRetailerWalletHistory,
  retailerEarningsWhere,
} from "../queries/retailer";
import { fetchAdminTransactions } from "../queries/transactions";
import { readFetchFlags } from "./web-helpers";

export const webRetailerRoutes = new Hono<{ Variables: AppVariables }>();

webRetailerRoutes.use("/api/web/retailer/*", requireRetailer);

webRetailerRoutes.get("/api/web/retailer/overview", async (c) => {
  const retailer = c.get("dbUser");
  const { todayStart, yesterdayStart } = getDayBounds(new Date());

  const rechargeVolumeFilter = buildRetailerRechargeVolumeFilter(retailer.id);
  const rechargeActivityFilter = buildRetailerRechargeActivityFilter(retailer.id);

  const [volumeRows, countRows, todaysVolumeRows] = await Promise.all([
    db.select({ total: sum(transaction.amount) }).from(transaction).where(rechargeVolumeFilter),
    db.select({ count: count() }).from(transaction).where(rechargeVolumeFilter),
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(and(rechargeVolumeFilter, gte(transaction.createdAt, todayStart))),
  ]);

  const totalVolume = Number(volumeRows[0]?.total ?? 0);
  const totalRecharges = countRows[0]?.count ?? 0;
  const todaysVolume = Number(todaysVolumeRows[0]?.total ?? 0);

  const [[todaysInflowRow], [yesterdaysInflowRow], [totalEarningsRow], [todaysEarningsRow]] =
    await Promise.all([
      db
        .select({ total: sum(transaction.amount) })
        .from(transaction)
        .where(
          and(
            eq(transaction.userId, retailer.id),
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
            eq(transaction.userId, retailer.id),
            eq(transaction.operator, "FUNDS_RECEIVED"),
            eq(transaction.status, "SUCCESS"),
            gte(transaction.createdAt, yesterdayStart),
            lt(transaction.createdAt, todayStart),
          ),
        ),
      db
        .select({ total: sum(transaction.retailerCommission) })
        .from(transaction)
        .where(retailerEarningsWhere(retailer.id)),
      db
        .select({ total: sum(transaction.retailerCommission) })
        .from(transaction)
        .where(
          and(retailerEarningsWhere(retailer.id), gte(transaction.createdAt, todayStart)),
        ),
    ]);

  const todayResolved = await db
    .select({ status: transaction.status })
    .from(transaction)
    .where(and(rechargeActivityFilter, gte(transaction.createdAt, todayStart)));
  const yesterdayResolved = await db
    .select({ status: transaction.status })
    .from(transaction)
    .where(
      and(
        rechargeActivityFilter,
        gte(transaction.createdAt, yesterdayStart),
        lt(transaction.createdAt, todayStart),
      ),
    );

  const successCount = todayResolved.filter((t) => t.status === "SUCCESS").length;
  const totalResolved = todayResolved.length;
  const successRate =
    totalResolved > 0 ? Math.round((successCount / totalResolved) * 100) : 100;
  const yesterdaySuccessCount = yesterdayResolved.filter((t) => t.status === "SUCCESS").length;
  const yesterdaySuccessRate =
    yesterdayResolved.length > 0
      ? Math.round((yesterdaySuccessCount / yesterdayResolved.length) * 100)
      : 100;

  const todaysInflow = Number(todaysInflowRow?.total ?? 0);
  const yesterdaysInflow = Number(yesterdaysInflowRow?.total ?? 0);
  const totalEarnings = Number(totalEarningsRow?.total ?? 0);
  const todaysEarnings = Number(todaysEarningsRow?.total ?? 0);

  const recentLedger = await db
    .select({
      id: transaction.id,
      createdAt: transaction.createdAt,
      operator: transaction.operator,
      targetPhone: transaction.targetPhone,
      amount: transaction.amount,
      status: transaction.status,
    })
    .from(transaction)
    .where(
      and(
        eq(transaction.userId, retailer.id),
        notInArray(transaction.operator, [...LEDGER_EXCLUDED_OPERATORS]),
      ),
    )
    .orderBy(desc(transaction.createdAt))
    .limit(20);

  return c.json({
    balance: retailer.balance,
    totalVolume,
    totalRecharges,
    todaysVolume,
    totalEarnings,
    todaysEarnings,
    successCount,
    totalResolved,
    successRate,
    walletTrend: computePercentChange(todaysInflow, yesterdaysInflow),
    volumeTrend: computePercentChange(totalVolume, totalVolume - todaysVolume),
    successRateTrend: computePercentChange(successRate, yesterdaySuccessRate),
    earningsTrend: computePercentChange(totalEarnings, totalEarnings - todaysEarnings),
    recentLedger,
  });
});

webRetailerRoutes.get("/api/web/retailer/commissions", async (c) => {
  const retailer = c.get("dbUser");
  return c.json({ rows: await getRetailerCommissionRates(retailer.id) });
});

webRetailerRoutes.get("/api/web/retailer/earnings", async (c) => {
  const retailer = c.get("dbUser");
  const params = readLedgerSearchParams((key) => c.req.query(key));
  return c.json(await fetchRetailerEarnings(retailer, params, readFetchFlags(c)));
});

webRetailerRoutes.get("/api/web/retailer/funds", async (c) => {
  const retailer = c.get("dbUser");
  const { walletTx, fundRequests } = await getRetailerWalletHistory(retailer.id);
  return c.json({
    hasDistributor: Boolean(retailer.distributorId),
    walletTx,
    fundRequests,
  });
});

webRetailerRoutes.get("/api/web/retailer/ledger", async (c) => {
  const retailer = c.get("dbUser");
  const params = readLedgerSearchParams((key) => c.req.query(key));
  return c.json(
    await fetchAdminTransactions(params, {
      ...readFetchFlags(c),
      defaultType: "ALL",
      userId: retailer.id,
    }),
  );
});

webRetailerRoutes.get("/api/web/retailer/support", async (c) => {
  const retailer = c.get("dbUser");
  const [txOptions, disputes] = await Promise.all([
    getRetailerDisputableRecharges(retailer.id),
    getRetailerDisputes(retailer.id),
  ]);
  return c.json({ txOptions, disputes });
});

webRetailerRoutes.get("/api/web/retailer/support/:id", async (c) => {
  const retailer = c.get("dbUser");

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
    .where(and(eq(dispute.id, c.req.param("id")), eq(transaction.userId, retailer.id)))
    .limit(1);

  if (!detail) return c.json({ error: "Not found" }, 404);
  return c.json({ detail });
});
