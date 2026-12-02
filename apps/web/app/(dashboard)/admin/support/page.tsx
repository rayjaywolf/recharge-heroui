import {
  AdminDisputesTableCard,
  type AdminDisputeRow,
} from "@/components/admin/admin-disputes-table";
import { apiGet } from "@/lib/api";

export default async function AdminSupportPage() {
  const { rows: initialRows } = await apiGet<{ rows: AdminDisputeRow[] }>(
    "/api/web/admin/support",
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        Support
      </h1>
      <p className="text-sm text-muted">
        Resolve distributor recharge disputes and add resolution notes.
      </p>

      <AdminDisputesTableCard
        description="Newly submitted disputes waiting for review."
        initialRows={initialRows.filter((row) => row.status === "PENDING")}
        title={`Pending disputes (${initialRows.filter((row) => row.status === "PENDING").length})`}
      />

      <AdminDisputesTableCard
        description="Disputes that were already resolved."
        initialRows={initialRows.filter((row) => row.status === "RESOLVED")}
        title={`Resolved disputes (${initialRows.filter((row) => row.status === "RESOLVED").length})`}
      />
    </div>
  );
}
