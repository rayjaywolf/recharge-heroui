import { Chip } from "@heroui/react";
import {
  ACCOUNT_STATUS_META,
  DISPUTE_STATUS_META,
  FUND_REQUEST_STATUS_META,
  TX_STATUS_META,
  type AccountStatus,
  type DisputeStatus,
  type FundRequestStatus,
  type StatusMeta,
  type TxStatus,
} from "@repo/shared/status-machines";

import { formatEnumLabel } from "@/lib/transaction-label";

/**
 * Status chips for every lifecycle in @repo/shared/status-machines.
 * Labels and colours come from the `*_STATUS_META` tables, so a status looks the
 * same on every screen. Pass `label` only for a context-specific wording.
 */
function MetaChip({
  meta,
  fallback,
  label,
}: {
  meta: StatusMeta | undefined;
  fallback: string;
  label?: string;
}) {
  return (
    <Chip color={meta?.tone ?? "default"} size="sm" variant="soft">
      {label ?? meta?.label ?? formatEnumLabel(fallback)}
    </Chip>
  );
}

export function AccountStatusChip({
  status,
  label,
}: {
  status: AccountStatus;
  label?: string;
}) {
  return <MetaChip fallback={status} label={label} meta={ACCOUNT_STATUS_META[status]} />;
}

/** Accepts a plain string because some rows (ledger, exports) are loosely typed. */
export function TxStatusChip({ status }: { status: TxStatus | (string & {}) }) {
  return <MetaChip fallback={status} meta={TX_STATUS_META[status as TxStatus]} />;
}

export function FundRequestStatusChip({ status }: { status: FundRequestStatus }) {
  return <MetaChip fallback={status} meta={FUND_REQUEST_STATUS_META[status]} />;
}

export function DisputeStatusChip({ status }: { status: DisputeStatus }) {
  return <MetaChip fallback={status} meta={DISPUTE_STATUS_META[status]} />;
}
