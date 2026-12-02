import { apiGet, requireRole } from "@/lib/api";

export type DistributorRetailerRow = {
  id: string;
  name: string;
  email: string | null;
  phoneNumber: string | null;
  whatsappNumber: string | null;
  balance: number;
  accountStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  createdAt: string;
  transactionCount: number;
};

/** Sends anyone who is not a signed-in distributor to /login. */
export async function requireDistributor() {
  return requireRole("DISTRIBUTOR");
}

export async function fetchDistributorRetailers(): Promise<DistributorRetailerRow[]> {
  const { retailers } = await apiGet<{ retailers: DistributorRetailerRow[] }>(
    "/api/web/distributor/retailers",
  );
  return retailers;
}
