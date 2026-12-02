import {
  RetailerDisputesTable,
  type RetailerDisputeRow,
} from "@/components/retailer/retailer-disputes-table";
import {
  RetailerSupportForm,
  type RetailerSupportTransactionOption,
} from "@/components/retailer/retailer-support-form";
import { apiGet } from "@/lib/api";

export default async function RetailerSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ transactionId?: string }>;
}) {
  const { transactionId } = await searchParams;

  const { txOptions, disputes } = await apiGet<{
    txOptions: RetailerSupportTransactionOption[];
    disputes: RetailerDisputeRow[];
  }>("/api/web/retailer/support");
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

      <RetailerSupportForm
        transactions={txOptions}
        initialTransactionId={transactionId ?? null}
      />
      <RetailerDisputesTable
        rows={pendingDisputes}
        title={`Pending disputes (${pendingDisputes.length})`}
        description="Newly submitted disputes waiting for admin review."
        emptyMessage="No pending disputes."
      />
      <RetailerDisputesTable
        rows={resolvedDisputes}
        title={`Resolved disputes (${resolvedDisputes.length})`}
        description="Disputes that have already been resolved by admin."
        emptyMessage="No resolved disputes yet."
      />
    </div>
  );
}
