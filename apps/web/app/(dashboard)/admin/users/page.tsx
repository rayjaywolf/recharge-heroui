import {
  UsersTable,
  type AdminUserRow,
} from "@/components/admin/users-table";
import { apiGet } from "@/lib/api";

export default async function AdminUsersPage() {
  const { distributors, distributorsData, retailersData } = await apiGet<{
    distributors: { id: string; name: string }[];
    distributorsData: AdminUserRow[];
    retailersData: AdminUserRow[];
  }>("/api/web/admin/users");

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Users
        </h1>
        <p className="mt-1 text-sm text-muted">
          Manage user accounts and hierarchy configurations.
        </p>
      </div>

      <div className="space-y-12">
        <UsersTable
          distributors={distributors}
          hideDistributorCol
          initialData={distributorsData}
          title="Distributors"
        />
        <UsersTable
          distributors={distributors}
          hideDistributorCol
          initialData={retailersData}
          title="Retailers"
        />
      </div>
    </div>
  );
}
