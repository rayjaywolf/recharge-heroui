import type { AccountStatus } from "@repo/shared/status-machines";

import { AccountStatusChip } from "@/components/status-chip";

export function RetailerStatusChip({
  accountStatus,
}: {
  accountStatus: AccountStatus;
}) {
  return (
    <AccountStatusChip
      label={accountStatus === "PENDING" ? "Pending KYC" : undefined}
      status={accountStatus}
    />
  );
}

export function retailerCanReceiveFunds({
  accountStatus,
}: {
  accountStatus: AccountStatus;
}) {
  return accountStatus === "APPROVED";
}
