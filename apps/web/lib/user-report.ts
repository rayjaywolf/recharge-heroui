import { apiGet } from "@/lib/api";

type Role = "ADMIN" | "DISTRIBUTOR" | "RETAILER";

export type UserReportRow = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  role: string;
  balance: number;
  earnings: number;
  accountStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  createdAt: string;
  distributorName: string | null;
  retailerCount: number;
  successCount: number;
  successVolume: number;
  pendingCount: number;
};

/** Per-user balances, earnings and recharge stats for the admin reports. */
export async function fetchUserReportRows(
  roles: Role | Role[],
): Promise<UserReportRow[]> {
  const roleList = Array.isArray(roles) ? roles : [roles];
  const { rows } = await apiGet<{ rows: UserReportRow[] }>(
    `/api/web/admin/reports/users?roles=${roleList.join(",")}`,
  );
  return rows;
}
