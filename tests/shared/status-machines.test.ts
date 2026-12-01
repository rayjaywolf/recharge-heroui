import { describe, expect, it } from "vitest";

import {
  accountStatusEnum,
  disputeStatusEnum,
  fundRequestStatusEnum,
  txStatusEnum,
} from "../../packages/db/src/schema";
import {
  ACCOUNT_STATUSES,
  ACCOUNT_STATUS_META,
  ACCOUNT_TRANSITIONS,
  DISPUTE_STATUSES,
  DISPUTE_STATUS_META,
  DISPUTE_TRANSITIONS,
  FUND_REQUEST_STATUSES,
  FUND_REQUEST_STATUS_META,
  FUND_REQUEST_TRANSITIONS,
  TX_AUTOMATIC_TRANSITIONS,
  TX_STATUSES,
  TX_STATUS_META,
  accountSuspensionToggleTarget,
  canAutoTransitionTx,
  canTransitionAccount,
  canTransitionDispute,
  canTransitionFundRequest,
  isTxRefunded,
  isTxStatus,
  type StatusMeta,
} from "@repo/shared/status-machines";

const machines = [
  {
    name: "transaction",
    states: TX_STATUSES,
    dbEnum: txStatusEnum.enumValues,
    table: TX_AUTOMATIC_TRANSITIONS,
    meta: TX_STATUS_META,
  },
  {
    name: "fund request",
    states: FUND_REQUEST_STATUSES,
    dbEnum: fundRequestStatusEnum.enumValues,
    table: FUND_REQUEST_TRANSITIONS,
    meta: FUND_REQUEST_STATUS_META,
  },
  {
    name: "account",
    states: ACCOUNT_STATUSES,
    dbEnum: accountStatusEnum.enumValues,
    table: ACCOUNT_TRANSITIONS,
    meta: ACCOUNT_STATUS_META,
  },
  {
    name: "dispute",
    states: DISPUTE_STATUSES,
    dbEnum: disputeStatusEnum.enumValues,
    table: DISPUTE_TRANSITIONS,
    meta: DISPUTE_STATUS_META,
  },
] as const;

describe.each(machines)("$name state machine", ({ states, dbEnum, table, meta }) => {
  const t = table as Record<string, readonly string[]>;
  const m = meta as Record<string, StatusMeta>;

  it("matches the Postgres enum exactly", () => {
    expect([...states]).toEqual([...dbEnum]);
  });

  it("has a transition row and display meta for every state", () => {
    expect(Object.keys(t).sort()).toEqual([...states].sort());
    expect(Object.keys(m).sort()).toEqual([...states].sort());
  });

  it("only targets known states and never self-loops", () => {
    for (const [from, targets] of Object.entries(t)) {
      for (const to of targets) {
        expect(states).toContain(to);
        expect(to).not.toBe(from);
      }
    }
  });

  it("marks exactly the states without outgoing transitions as terminal", () => {
    for (const s of states) {
      expect(m[s]!.terminal).toBe(t[s]!.length === 0);
    }
  });
});

describe("transaction lifecycle", () => {
  it("only settles from PENDING automatically", () => {
    expect(canAutoTransitionTx("PENDING", "SUCCESS")).toBe(true);
    expect(canAutoTransitionTx("PENDING", "FAILED")).toBe(true);
    expect(canAutoTransitionTx("SUCCESS", "FAILED")).toBe(false);
    expect(canAutoTransitionTx("FAILED", "SUCCESS")).toBe(false);
  });

  it("validates manual status input", () => {
    expect(isTxStatus("REFUNDED")).toBe(true);
    expect(isTxStatus("refunded")).toBe(false);
    expect(isTxStatus(undefined)).toBe(false);
  });

  it("derives refund state the same way the legacy admin override did", () => {
    expect(isTxRefunded("REFUNDED", null)).toBe(true);
    expect(isTxRefunded("FAILED", "Operator down")).toBe(true);
    expect(isTxRefunded("FAILED", "[MANUAL_STATUS_REFUNDED] oops")).toBe(true);
    expect(isTxRefunded("FAILED", "[manual_status_no_refund] keep")).toBe(false);
    expect(isTxRefunded("SUCCESS", null)).toBe(false);
    expect(isTxRefunded("PENDING", null)).toBe(false);
  });
});

describe("account lifecycle", () => {
  it("requires approval before an account can be suspended", () => {
    expect(canTransitionAccount("PENDING", "SUSPENDED")).toBe(false);
    expect(accountSuspensionToggleTarget("PENDING")).toBeNull();
  });

  it("toggles only between APPROVED and SUSPENDED", () => {
    expect(accountSuspensionToggleTarget("APPROVED")).toBe("SUSPENDED");
    expect(accountSuspensionToggleTarget("SUSPENDED")).toBe("APPROVED");
    expect(accountSuspensionToggleTarget("REJECTED")).toBeNull();
  });

  it("keeps REJECTED terminal and allows re-approval of suspended accounts", () => {
    expect(canTransitionAccount("REJECTED", "APPROVED")).toBe(false);
    expect(canTransitionAccount("SUSPENDED", "APPROVED")).toBe(true);
    expect(canTransitionAccount("APPROVED", "REJECTED")).toBe(true);
  });
});

describe("fund request and dispute lifecycles", () => {
  it("can only leave PENDING once", () => {
    expect(canTransitionFundRequest("PENDING", "APPROVED")).toBe(true);
    expect(canTransitionFundRequest("APPROVED", "REJECTED")).toBe(false);
    expect(canTransitionFundRequest("REJECTED", "APPROVED")).toBe(false);
    expect(canTransitionDispute("PENDING", "RESOLVED")).toBe(true);
    expect(canTransitionDispute("RESOLVED", "PENDING")).toBe(false);
  });
});
