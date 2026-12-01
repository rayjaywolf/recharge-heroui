/**
 * Lifecycle state machines for every status column in the database.
 *
 * This file is the single source of truth for:
 *   - which statuses exist (mirrors the pgEnums in packages/db/src/schema.ts;
 *     tests/shared/status-machines.test.ts fails if they drift),
 *   - which transitions are legal (`can*Transition`),
 *   - how each status is presented in the UI (`*_STATUS_META`).
 *
 * Server routes must check a transition here before writing, and must make the
 * write conditional on the `from` status (`WHERE status = from`) so concurrent
 * requests cannot apply the same transition twice.
 *
 * Isomorphic: no DB or React imports, safe for API, server package and web.
 */

export type StatusTone = "success" | "warning" | "danger" | "default";

export type StatusMeta = {
  /** Short human label for chips and tables. */
  label: string;
  /** Semantic colour; maps onto HeroUI Chip `color`. */
  tone: StatusTone;
  /** No further transitions are expected from this status. */
  terminal: boolean;
};

function canTransition<S extends string>(
  table: Record<S, readonly S[]>,
  from: S,
  to: S,
): boolean {
  return table[from]?.includes(to) ?? false;
}

// ---------------------------------------------------------------------------
// Recharge / wallet transaction (`transaction.status`)
// ---------------------------------------------------------------------------
//
//   PENDING ──provider/sync/callback──▶ SUCCESS | FAILED (wallet refunded)
//
// FAILED rows produced by the gateway are always refunded. REFUNDED is only set
// by an admin. Admins may override a transaction to any status (including
// re-saving the same status to replace the note); the money side-effects of an
// override are derived from `isTxRefunded` on both ends.

export const TX_STATUSES = ["PENDING", "SUCCESS", "FAILED", "REFUNDED"] as const;
export type TxStatus = (typeof TX_STATUSES)[number];

/** Transitions the system performs on its own (provider responses, polling, callbacks). */
export const TX_AUTOMATIC_TRANSITIONS: Record<TxStatus, readonly TxStatus[]> = {
  PENDING: ["SUCCESS", "FAILED"],
  SUCCESS: [],
  FAILED: [],
  REFUNDED: [],
};

export const TX_STATUS_META: Record<TxStatus, StatusMeta> = {
  PENDING: { label: "Pending", tone: "warning", terminal: false },
  SUCCESS: { label: "Success", tone: "success", terminal: true },
  FAILED: { label: "Failed", tone: "danger", terminal: true },
  REFUNDED: { label: "Refunded", tone: "danger", terminal: true },
};

export function canAutoTransitionTx(from: TxStatus, to: TxStatus): boolean {
  return canTransition(TX_AUTOMATIC_TRANSITIONS, from, to);
}

export function isTxStatus(value: unknown): value is TxStatus {
  return typeof value === "string" && (TX_STATUSES as readonly string[]).includes(value);
}

/** apiMessage prefixes written by the admin manual-status override. */
export const TX_MANUAL_MESSAGE_PREFIX = {
  /** Generic manual change (to PENDING or SUCCESS). */
  manual: "[MANUAL_STATUS]",
  /** Manual change to FAILED/REFUNDED; the wallet was refunded. */
  refunded: "[MANUAL_STATUS_REFUNDED]",
  /** Legacy: manual FAILED that did NOT refund the wallet. Read-only today. */
  noRefund: "[MANUAL_STATUS_NO_REFUND]",
} as const;

/**
 * Whether the transaction amount currently sits back in the user's wallet.
 *
 * REFUNDED is always refunded. FAILED is refunded unless an admin explicitly
 * marked it as no-refund (legacy rows only). PENDING/SUCCESS hold the debit.
 */
export function isTxRefunded(status: TxStatus, apiMessage: string | null | undefined): boolean {
  if (status === "REFUNDED") return true;
  if (status !== "FAILED") return false;
  const msg = (apiMessage ?? "").toUpperCase();
  return !msg.startsWith(TX_MANUAL_MESSAGE_PREFIX.noRefund);
}

// ---------------------------------------------------------------------------
// Fund request (`fund_request.status`)
// ---------------------------------------------------------------------------
//
//   PENDING ──approve──▶ APPROVED   (wallet credited)
//   PENDING ──reject───▶ REJECTED
//   PENDING ──cancel───▶ CANCELLED  (reserved; no route writes it yet)

export const FUND_REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type FundRequestStatus = (typeof FUND_REQUEST_STATUSES)[number];

export const FUND_REQUEST_TRANSITIONS: Record<FundRequestStatus, readonly FundRequestStatus[]> = {
  PENDING: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: [],
  REJECTED: [],
  CANCELLED: [],
};

export const FUND_REQUEST_STATUS_META: Record<FundRequestStatus, StatusMeta> = {
  PENDING: { label: "Pending", tone: "warning", terminal: false },
  APPROVED: { label: "Approved", tone: "success", terminal: true },
  REJECTED: { label: "Rejected", tone: "danger", terminal: true },
  CANCELLED: { label: "Cancelled", tone: "danger", terminal: true },
};

export function canTransitionFundRequest(from: FundRequestStatus, to: FundRequestStatus): boolean {
  return canTransition(FUND_REQUEST_TRANSITIONS, from, to);
}

// ---------------------------------------------------------------------------
// User account (`user.accountStatus`)
// ---------------------------------------------------------------------------
//
//   PENDING ──approve──▶ APPROVED ──suspend──▶ SUSPENDED
//      │                    ▲  │                 │  │
//      │                    │  └───restore/approve┘  │
//      └──reject──▶ REJECTED ◀──────reject───────────┘
//
// REJECTED is terminal. A PENDING account cannot be suspended: it must go
// through approval (which also forces an MPIN reset and sends notifications).

export const ACCOUNT_STATUSES = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ACCOUNT_TRANSITIONS: Record<AccountStatus, readonly AccountStatus[]> = {
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: ["SUSPENDED", "REJECTED"],
  SUSPENDED: ["APPROVED", "REJECTED"],
  REJECTED: [],
};

export const ACCOUNT_STATUS_META: Record<AccountStatus, StatusMeta> = {
  PENDING: { label: "Pending", tone: "warning", terminal: false },
  APPROVED: { label: "Active", tone: "success", terminal: false },
  SUSPENDED: { label: "Suspended", tone: "danger", terminal: false },
  REJECTED: { label: "Rejected", tone: "danger", terminal: true },
};

export function canTransitionAccount(from: AccountStatus, to: AccountStatus): boolean {
  return canTransition(ACCOUNT_TRANSITIONS, from, to);
}

/**
 * Target of the admin "Suspend / Restore" toggle, or null when the toggle does
 * not apply (pending approval, or rejected).
 */
export function accountSuspensionToggleTarget(from: AccountStatus): AccountStatus | null {
  if (from === "APPROVED") return "SUSPENDED";
  if (from === "SUSPENDED") return "APPROVED";
  return null;
}

// ---------------------------------------------------------------------------
// Dispute (`dispute.status`)
// ---------------------------------------------------------------------------
//
//   PENDING ──admin resolves──▶ RESOLVED

export const DISPUTE_STATUSES = ["PENDING", "RESOLVED"] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

export const DISPUTE_TRANSITIONS: Record<DisputeStatus, readonly DisputeStatus[]> = {
  PENDING: ["RESOLVED"],
  RESOLVED: [],
};

export const DISPUTE_STATUS_META: Record<DisputeStatus, StatusMeta> = {
  PENDING: { label: "Pending", tone: "warning", terminal: false },
  RESOLVED: { label: "Resolved", tone: "success", terminal: true },
};

export function canTransitionDispute(from: DisputeStatus, to: DisputeStatus): boolean {
  return canTransition(DISPUTE_TRANSITIONS, from, to);
}
