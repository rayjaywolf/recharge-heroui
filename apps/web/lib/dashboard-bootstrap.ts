import { apiFetch } from "@/lib/api";

export type DashboardBootstrap = {
  user: {
    id: string;
    role: string;
    name: string;
    storeName: string | null;
    balance: number;
    accountStatus: string;
    image: string;
  };
  ui: {
    pendingApprovalsCount: number;
    unreadNotificationCount: number;
    pendingFundRequestsCount: number;
    pendingSupportCount: number;
    mpinMustReset: boolean;
  };
};

export async function getDashboardBootstrap(): Promise<DashboardBootstrap> {
  const response = await apiFetch("/api/dashboard/bootstrap");

  if (response.status === 401) {
    throw new Error("UNAUTHORIZED");
  }

  if (!response.ok) {
    throw new Error("Failed to fetch dashboard bootstrap.");
  }

  return (await response.json()) as DashboardBootstrap;
}

/** Admin header balance. Never rejects, so the page renders without it. */
export async function getAdminHeaderBalance(): Promise<number | null> {
  try {
    const response = await apiFetch("/api/admin/header-balance");
    if (!response.ok) return null;
    const payload = (await response.json()) as { balance: number | null };
    return payload.balance;
  } catch {
    return null;
  }
}
