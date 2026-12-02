import {
  CommissionRulesTable,
  type CommissionRuleRow,
} from "@/components/admin/commission-rules-table";
import { apiGet } from "@/lib/api";

export default async function AdminCommissionsPage() {
  const { rules: rows } = await apiGet<{ rules: CommissionRuleRow[] }>(
    "/api/web/admin/commissions",
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Commission rules
        </h1>
        <p className="mt-1 text-sm text-muted">
          Manage default commission rates per operator. These apply to all users
          unless overridden for an individual retailer on their user profile.
        </p>
      </div>

      <CommissionRulesTable initialRules={rows} />
    </div>
  );
}
