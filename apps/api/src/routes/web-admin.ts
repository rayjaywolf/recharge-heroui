/**
 * Page data for the admin web dashboard. Each endpoint returns what one
 * Next.js page renders, so the web app never queries the database itself.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  ne,
  notInArray,
  sum,
} from "drizzle-orm";
import { Hono } from "hono";
import {
  commissionRule,
  db,
  dispute,
  fundRequest,
  operatorProviderConfig,
  retailerCommissionOverride,
  transaction,
  user,
  type Role,
} from "@repo/db";
import { syncOperatorProviderConfigsFromCommissionRules } from "@repo/server/operator-provider";
import { getUserEarnings } from "@repo/server/user-earnings";
import { computePercentChange, getDayBounds } from "@repo/shared/stat-trend";
import { RECHARGE_EXCLUDED_OPERATORS } from "@repo/shared/transaction-filters";
import type { AdminTransactionTypeFilter } from "@repo/shared/transaction-filters";
import { readLedgerSearchParams } from "@repo/shared/ledger-query-params";

import { requireAdmin, type AppVariables } from "../middleware";
import { fetchAdminEarnings } from "../queries/earnings";
import { pendingApprovalsWhere } from "../queries/pending-approvals";
import { fetchRetailerFundingReportData } from "../queries/retailer-funding-report";
import { fetchAdminTransactions } from "../queries/transactions";
import { fetchUserReportRows } from "../queries/user-report";
import { readFetchFlags } from "./web-helpers";

export const webAdminRoutes = new Hono<{ Variables: AppVariables }>();

webAdminRoutes.use("/api/web/admin/*", requireAdmin);

async function successRateBetween(start: Date, end?: Date) {
  const conditions = [
    gte(transaction.createdAt, start),
    ne(transaction.operator, "MANUAL_CREDIT"),
    inArray(transaction.status, ["SUCCESS", "FAILED", "REFUNDED"]),
  ];
  if (end) conditions.push(lt(transaction.createdAt, end));

  const rows = await db
    .select({ status: transaction.status })
    .from(transaction)
    .where(and(...conditions));

  const successCount = rows.filter((t) => t.status === "SUCCESS").length;
  const total = rows.length;
  return total > 0 ? Math.round((successCount / total) * 100) : 100;
}

webAdminRoutes.get("/api/web/admin/overview", async (c) => {
  const { todayStart, yesterdayStart } = getDayBounds(new Date());

  const [totalLiabilityRow] = await db
    .select({ total: sum(user.balance) })
    .from(user)
    .where(inArray(user.role, ["RETAILER", "DISTRIBUTOR"]));

  const [todaysVolumeRow] = await db
    .select({ total: sum(transaction.amount) })
    .from(transaction)
    .where(
      and(
        eq(transaction.status, "SUCCESS"),
        gte(transaction.createdAt, todayStart),
        ne(transaction.operator, "MANUAL_CREDIT"),
      ),
    );

  const [
    [yesterdaysVolumeRow],
    [todaysInflowRow],
    [yesterdaysInflowRow],
    [todaysNewPendingRow],
    [yesterdaysNewPendingRow],
  ] = await Promise.all([
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(
        and(
          eq(transaction.status, "SUCCESS"),
          gte(transaction.createdAt, yesterdayStart),
          lt(transaction.createdAt, todayStart),
          ne(transaction.operator, "MANUAL_CREDIT"),
        ),
      ),
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(
        and(
          eq(transaction.status, "SUCCESS"),
          gte(transaction.createdAt, todayStart),
          inArray(transaction.operator, ["MANUAL_CREDIT", "FUNDS_RECEIVED"]),
        ),
      ),
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(
        and(
          eq(transaction.status, "SUCCESS"),
          gte(transaction.createdAt, yesterdayStart),
          lt(transaction.createdAt, todayStart),
          inArray(transaction.operator, ["MANUAL_CREDIT", "FUNDS_RECEIVED"]),
        ),
      ),
    db
      .select({ count: count() })
      .from(transaction)
      .where(
        and(
          eq(transaction.status, "PENDING"),
          gte(transaction.createdAt, todayStart),
        ),
      ),
    db
      .select({ count: count() })
      .from(transaction)
      .where(
        and(
          eq(transaction.status, "PENDING"),
          gte(transaction.createdAt, yesterdayStart),
          lt(transaction.createdAt, todayStart),
        ),
      ),
  ]);

  const totalLiability = Number(totalLiabilityRow?.total ?? 0);
  const todaysVolume = Number(todaysVolumeRow?.total ?? 0);
  const yesterdaysVolume = Number(yesterdaysVolumeRow?.total ?? 0);
  const todaysInflow = Number(todaysInflowRow?.total ?? 0);
  const yesterdaysInflow = Number(yesterdaysInflowRow?.total ?? 0);
  const todaysNewPending = todaysNewPendingRow?.count ?? 0;
  const yesterdaysNewPending = yesterdaysNewPendingRow?.count ?? 0;

  const yesterdaySuccessRate = await successRateBetween(yesterdayStart, todayStart);

  const [pendingRow] = await db
    .select({ count: count() })
    .from(transaction)
    .where(eq(transaction.status, "PENDING"));
  const pendingTransactions = pendingRow?.count ?? 0;

  const todaysResolvedTx = await db
    .select({ status: transaction.status })
    .from(transaction)
    .where(
      and(
        gte(transaction.createdAt, todayStart),
        ne(transaction.operator, "MANUAL_CREDIT"),
        inArray(transaction.status, ["SUCCESS", "FAILED", "REFUNDED"]),
      ),
    );
  const successCount = todaysResolvedTx.filter((t) => t.status === "SUCCESS").length;
  const totalResolved = todaysResolvedTx.length;
  const successRate =
    totalResolved > 0 ? Math.round((successCount / totalResolved) * 100) : 100;

  const recentLedgerRaw = await db
    .select({
      id: transaction.id,
      createdAt: transaction.createdAt,
      operator: transaction.operator,
      targetPhone: transaction.targetPhone,
      amount: transaction.amount,
      status: transaction.status,
      userName: user.name,
      userStoreName: user.storeName,
    })
    .from(transaction)
    .innerJoin(user, eq(transaction.userId, user.id))
    .where(notInArray(transaction.operator, ["MANUAL_CREDIT", "MANUAL_DEBIT"]))
    .orderBy(desc(transaction.createdAt))
    .limit(20);

  return c.json({
    totalLiability,
    todaysVolume,
    pendingTransactions,
    successRate,
    balanceTrend: computePercentChange(todaysInflow, yesterdaysInflow),
    volumeTrend: computePercentChange(todaysVolume, yesterdaysVolume),
    pendingTrend: computePercentChange(todaysNewPending, yesterdaysNewPending),
    successRateTrend: computePercentChange(successRate, yesterdaySuccessRate),
    recentLedger: recentLedgerRaw.map((tx) => ({
      ...tx,
      userName: tx.userStoreName || tx.userName,
    })),
  });
});

webAdminRoutes.get("/api/web/admin/operator-providers", async (c) => {
  await syncOperatorProviderConfigsFromCommissionRules();
  const configs = await db
    .select()
    .from(operatorProviderConfig)
    .orderBy(asc(operatorProviderConfig.operator));

  return c.json({
    rows: configs.map((config) => ({
      id: config.id,
      operator: config.operator,
      provider: config.provider,
      backupProvider: config.backupProvider,
      backupProvider2: config.backupProvider2,
    })),
  });
});

webAdminRoutes.get("/api/web/admin/approvals", async (c) => {
  const pendingUsers = await db
    .select({
      id: user.id,
      name: user.name,
      storeName: user.storeName,
      email: user.email,
      phoneNumber: user.phoneNumber,
      role: user.role,
      whatsappNumber: user.whatsappNumber,
      aadharNumber: user.aadharNumber,
      panNumber: user.panNumber,
      gstNumber: user.gstNumber,
      businessType: user.businessType,
      address: user.address,
      pincode: user.pincode,
      state: user.state,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(pendingApprovalsWhere)
    .orderBy(desc(user.createdAt));

  return c.json({ users: pendingUsers });
});

webAdminRoutes.get("/api/web/admin/commissions", async (c) => {
  const rules = await db
    .select()
    .from(commissionRule)
    .orderBy(asc(commissionRule.operator));

  return c.json({
    rules: rules.map((rule) => ({
      id: rule.id,
      operator: rule.operator,
      providerMargin: rule.providerMargin,
      adminMargin: rule.adminMargin,
      distributorMargin: rule.distributorMargin,
      retailerMargin: rule.retailerMargin,
    })),
  });
});

webAdminRoutes.get("/api/web/admin/earnings", async (c) => {
  const params = readLedgerSearchParams((key) => c.req.query(key));
  return c.json(await fetchAdminEarnings(params, readFetchFlags(c)));
});

webAdminRoutes.get("/api/web/admin/earnings/stats", async (c) => {
  const { todayStart, yesterdayStart } = getDayBounds();
  const successRechargeVolumeFilter = and(
    eq(transaction.status, "SUCCESS"),
    ne(transaction.operator, "MANUAL_CREDIT"),
  );

  const [
    [aggregate],
    [todayAggregate],
    [yesterdayAggregate],
    [totalVolumeRow],
    [todaysVolumeRow],
    [yesterdaysVolumeRow],
  ] = await Promise.all([
    db
      .select({ total: sum(transaction.adminCommission) })
      .from(transaction)
      .where(gt(transaction.adminCommission, 0)),
    db
      .select({ total: sum(transaction.adminCommission) })
      .from(transaction)
      .where(
        and(
          gt(transaction.adminCommission, 0),
          gte(transaction.createdAt, todayStart),
        ),
      ),
    db
      .select({ total: sum(transaction.adminCommission) })
      .from(transaction)
      .where(
        and(
          gt(transaction.adminCommission, 0),
          gte(transaction.createdAt, yesterdayStart),
          lt(transaction.createdAt, todayStart),
        ),
      ),
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(successRechargeVolumeFilter),
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(
        and(successRechargeVolumeFilter, gte(transaction.createdAt, todayStart)),
      ),
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(
        and(
          successRechargeVolumeFilter,
          gte(transaction.createdAt, yesterdayStart),
          lt(transaction.createdAt, todayStart),
        ),
      ),
  ]);

  const totalEarnings = Number(aggregate?.total ?? 0);
  const todaysEarnings = Number(todayAggregate?.total ?? 0);
  const yesterdaysEarnings = Number(yesterdayAggregate?.total ?? 0);
  const totalVolume = Number(totalVolumeRow?.total ?? 0);
  const todaysVolume = Number(todaysVolumeRow?.total ?? 0);
  const yesterdaysVolume = Number(yesterdaysVolumeRow?.total ?? 0);

  return c.json({
    totalEarnings,
    todaysEarnings,
    totalVolume,
    todaysVolume,
    earningsTrend: computePercentChange(totalEarnings, totalEarnings - todaysEarnings),
    todaysEarningsTrend: computePercentChange(todaysEarnings, yesterdaysEarnings),
    volumeTrend: computePercentChange(totalVolume, totalVolume - todaysVolume),
    todaysVolumeTrend: computePercentChange(todaysVolume, yesterdaysVolume),
  });
});

webAdminRoutes.get("/api/web/admin/funding", async (c) => {
  const usersListRaw = await db
    .select({
      id: user.id,
      name: user.name,
      storeName: user.storeName,
      email: user.email,
      phoneNumber: user.phoneNumber,
      whatsappNumber: user.whatsappNumber,
      balance: user.balance,
      role: user.role,
    })
    .from(user)
    .where(inArray(user.role, ["RETAILER", "DISTRIBUTOR"]));

  const usersList = usersListRaw
    .map((u) => ({ ...u, name: u.storeName || u.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const bankLedger = await db
    .select({
      id: transaction.id,
      createdAt: transaction.createdAt,
      amount: transaction.amount,
      operator: transaction.operator,
      apiMessage: transaction.apiMessage,
      userName: user.name,
      userStoreName: user.storeName,
      userEmail: user.email,
      userPhoneNumber: user.phoneNumber,
      userWhatsappNumber: user.whatsappNumber,
    })
    .from(transaction)
    .innerJoin(user, eq(transaction.userId, user.id))
    .where(inArray(transaction.operator, ["MANUAL_CREDIT", "MANUAL_DEBIT"]))
    .orderBy(desc(transaction.createdAt));

  const pendingDirectRequests = await db
    .select({
      id: fundRequest.id,
      amount: fundRequest.amount,
      remarks: fundRequest.remarks,
      createdAt: fundRequest.createdAt,
      retailerName: user.name,
      retailerStoreName: user.storeName,
    })
    .from(fundRequest)
    .innerJoin(user, eq(fundRequest.retailerId, user.id))
    .where(
      and(isNull(fundRequest.distributorId), eq(fundRequest.status, "PENDING")),
    )
    .orderBy(desc(fundRequest.createdAt));

  return c.json({
    users: usersList,
    rows: bankLedger.map((tx) => ({
      id: tx.id,
      createdAt: tx.createdAt.toISOString(),
      amount: tx.amount,
      operator: tx.operator,
      apiMessage: tx.apiMessage,
      user: {
        name: tx.userStoreName || tx.userName,
        email: tx.userEmail,
        phoneNumber: tx.userPhoneNumber,
        whatsappNumber: tx.userWhatsappNumber,
      },
    })),
    requests: pendingDirectRequests.map((request) => ({
      id: request.id,
      retailerName: request.retailerStoreName || request.retailerName,
      amount: request.amount,
      remarks: request.remarks,
      createdAt: request.createdAt.toISOString(),
    })),
  });
});

webAdminRoutes.get("/api/web/admin/support", async (c) => {
  const rows = await db
    .select({
      id: dispute.id,
      retailerId: transaction.userId,
      retailerName: user.name,
      transactionId: dispute.transactionId,
      subject: dispute.subject,
      status: dispute.status,
      createdAt: dispute.createdAt,
      resolvedAt: dispute.resolvedAt,
      operator: transaction.operator,
      amount: transaction.amount,
      targetPhone: transaction.targetPhone,
    })
    .from(dispute)
    .innerJoin(transaction, eq(dispute.transactionId, transaction.id))
    .innerJoin(user, eq(transaction.userId, user.id))
    .orderBy(desc(dispute.status), desc(dispute.createdAt));

  return c.json({ rows });
});

webAdminRoutes.get("/api/web/admin/support/:id", async (c) => {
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
      retailerId: transaction.userId,
      retailerName: user.name,
      operator: transaction.operator,
      targetPhone: transaction.targetPhone,
      amount: transaction.amount,
      transactionStatus: transaction.status,
      apiReferenceId: transaction.apiReferenceId,
      apiMessage: transaction.apiMessage,
    })
    .from(dispute)
    .innerJoin(transaction, eq(dispute.transactionId, transaction.id))
    .innerJoin(user, eq(transaction.userId, user.id))
    .where(eq(dispute.id, c.req.param("id")))
    .limit(1);

  if (!detail) return c.json({ error: "Not found" }, 404);
  return c.json({ detail });
});

webAdminRoutes.get("/api/web/admin/transactions", async (c) => {
  const params = readLedgerSearchParams((key) => c.req.query(key));
  const lockedType = c.req.query("lockedType") as AdminTransactionTypeFilter | undefined;
  const lockedStatus = c.req.query("lockedStatus") || undefined;
  return c.json(
    await fetchAdminTransactions(params, {
      ...readFetchFlags(c),
      lockedType: lockedType || undefined,
      lockedStatus,
    }),
  );
});

webAdminRoutes.get("/api/web/admin/transactions/:id", async (c) => {
  const [detail] = await db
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
      userEmail: user.email,
      userPhone: user.phoneNumber,
      userWhatsapp: user.whatsappNumber,
      userRole: user.role,
    })
    .from(transaction)
    .innerJoin(user, eq(transaction.userId, user.id))
    .where(eq(transaction.id, c.req.param("id")))
    .limit(1);

  if (!detail) return c.json({ error: "Not found" }, 404);
  return c.json({ detail });
});

webAdminRoutes.get("/api/web/admin/users", async (c) => {
  const users = await db.query.user.findMany({
    where: inArray(user.role, ["RETAILER", "DISTRIBUTOR"]),
    columns: {
      id: true,
      name: true,
      storeName: true,
      image: true,
      email: true,
      phoneNumber: true,
      whatsappNumber: true,
      role: true,
      balance: true,
      accountStatus: true,
      createdAt: true,
      distributorId: true,
    },
    with: {
      distributor: { columns: { name: true, storeName: true } },
      transactions: { columns: { id: true } },
    },
    orderBy: desc(user.createdAt),
  });

  const distributors = (
    await db
      .select({ id: user.id, name: user.name, storeName: user.storeName })
      .from(user)
      .where(eq(user.role, "DISTRIBUTOR"))
  ).map((d) => ({ id: d.id, name: d.storeName || d.name }));

  const toRow = (u: (typeof users)[number]) => ({
    id: u.id,
    name: u.storeName || u.name,
    fullName: u.name,
    image: u.image,
    email: u.email,
    phoneNumber: u.phoneNumber,
    whatsappNumber: u.whatsappNumber,
    role: u.role,
    balance: u.balance,
    accountStatus: u.accountStatus,
    createdAt: u.createdAt.toISOString(),
    distributorId: u.distributorId,
    distributor: u.distributor
      ? { name: u.distributor.storeName || u.distributor.name }
      : null,
    _count: { transactions: u.transactions.length },
  });

  return c.json({
    distributors,
    distributorsData: users.filter((u) => u.role === "DISTRIBUTOR").map(toRow),
    retailersData: users.filter((u) => u.role === "RETAILER").map(toRow),
  });
});

webAdminRoutes.get("/api/web/admin/users/:id", async (c) => {
  const id = c.req.param("id");

  const found = await db.query.user.findFirst({
    where: eq(user.id, id),
    columns: {
      id: true,
      name: true,
      storeName: true,
      email: true,
      phoneNumber: true,
      whatsappNumber: true,
      role: true,
      balance: true,
      accountStatus: true,
      createdAt: true,
      address: true,
      state: true,
      pincode: true,
      businessType: true,
      panNumber: true,
      gstNumber: true,
    },
    with: {
      distributor: { columns: { id: true, name: true } },
      retailers: { columns: { id: true } },
      transactions: {
        orderBy: (transactions, { desc: descending }) => [
          descending(transactions.createdAt),
        ],
        limit: 20,
      },
    },
  });

  if (!found) return c.json({ error: "Not found" }, 404);

  const successRechargeFilter = and(
    eq(transaction.userId, id),
    eq(transaction.status, "SUCCESS"),
    notInArray(transaction.operator, [...RECHARGE_EXCLUDED_OPERATORS]),
  );

  const [[volumeRow], [txCountRow], lifetimeEarnings] = await Promise.all([
    db
      .select({ total: sum(transaction.amount) })
      .from(transaction)
      .where(successRechargeFilter),
    db.select({ total: count() }).from(transaction).where(successRechargeFilter),
    getUserEarnings(db, id),
  ]);

  let commissionOverrideRows: unknown[] = [];
  if (found.role === "RETAILER") {
    const [globalRules, overrides] = await Promise.all([
      db.select().from(commissionRule).orderBy(asc(commissionRule.operator)),
      db
        .select()
        .from(retailerCommissionOverride)
        .where(eq(retailerCommissionOverride.userId, id)),
    ]);

    const overrideByOperator = new Map(overrides.map((row) => [row.operator, row]));

    commissionOverrideRows = globalRules.map((rule) => {
      const override = overrideByOperator.get(rule.operator);
      const source = override ?? rule;
      return {
        operator: rule.operator,
        defaultRuleId: rule.id,
        default: {
          providerMargin: rule.providerMargin,
          adminMargin: rule.adminMargin,
          distributorMargin: rule.distributorMargin,
          retailerMargin: rule.retailerMargin,
        },
        override: override
          ? {
              id: override.id,
              providerMargin: override.providerMargin,
              adminMargin: override.adminMargin,
              distributorMargin: override.distributorMargin,
              retailerMargin: override.retailerMargin,
              updatedAt: override.updatedAt.toISOString(),
            }
          : null,
        effective: {
          providerMargin: source.providerMargin,
          adminMargin: source.adminMargin,
          distributorMargin: source.distributorMargin,
          retailerMargin: source.retailerMargin,
        },
        isOverridden: Boolean(override),
      };
    });
  }

  return c.json({
    user: found,
    allTimeVolume: Number(volumeRow?.total ?? 0),
    transactionCount: txCountRow?.total ?? 0,
    lifetimeEarnings,
    commissionOverrideRows,
  });
});

const REPORT_ROLES: Role[] = ["ADMIN", "DISTRIBUTOR", "RETAILER"];

webAdminRoutes.get("/api/web/admin/reports/users", async (c) => {
  const roles = (c.req.query("roles") ?? "")
    .split(",")
    .map((role) => role.trim().toUpperCase())
    .filter((role): role is Role => REPORT_ROLES.includes(role as Role));
  if (roles.length === 0) return c.json({ error: "roles is required" }, 400);
  return c.json({ rows: await fetchUserReportRows(roles) });
});

webAdminRoutes.get("/api/web/admin/reports/retailer-funding", async (c) => {
  return c.json(await fetchRetailerFundingReportData());
});
