import {
  ApprovalsTable,
  type PendingUser,
} from "@/components/admin/approvals-table";
import { apiGet } from "@/lib/api";

export default async function AdminApprovalsPage() {
  const { users: initialData } = await apiGet<{ users: PendingUser[] }>(
    "/api/web/admin/approvals",
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Pending approvals
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review KYC submissions and approve new platform registrations.
        </p>
      </div>

      <ApprovalsTable initialData={initialData} />
    </div>
  );
}
