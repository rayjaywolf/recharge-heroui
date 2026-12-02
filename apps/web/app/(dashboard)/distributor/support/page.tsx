import {
  DistributorDisputesTable,
  type DistributorDisputeRow,
} from "@/components/distributor/distributor-disputes-table";
import {
  DistributorSupportForm,
  type DistributorSupportTransactionOption,
} from "@/components/distributor/distributor-support-form";
import { apiGet } from "@/lib/api";

export default async function DistributorSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ transactionId?: string }>;
}) {
  const { transactionId } = await searchParams;

  const { txOptions, disputes } = await apiGet<{
    txOptions: DistributorSupportTransactionOption[];
    disputes: DistributorDisputeRow[];
  }>("/api/web/distributor/support");
  const pendingDisputes = disputes.filter((row) => row.status === "PENDING");
  const resolvedDisputes = disputes.filter((row) => row.status === "RESOLVED");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Support
        </h1>
        <p className="mt-1 text-sm text-muted">
          Raise disputes for recharge issues and track admin resolutions.
        </p>
      </div>

      <DistributorSupportForm
        transactions={txOptions}
        initialTransactionId={transactionId ?? null}
      />
      <DistributorDisputesTable
        rows={pendingDisputes}
        title={`Pending disputes (${pendingDisputes.length})`}
        description="Newly submitted disputes waiting for admin review."
        emptyMessage="No pending disputes."
      />
      <DistributorDisputesTable
        rows={resolvedDisputes}
        title={`Resolved disputes (${resolvedDisputes.length})`}
        description="Disputes that have already been resolved by admin."
        emptyMessage="No resolved disputes yet."
      />
    </div>
  );
}
