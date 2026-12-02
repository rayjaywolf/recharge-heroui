import { apiGet } from "@/lib/api";

export type ProviderBalanceResult = {
  id: string;
  label: string;
  status: string;
  balance: number | null;
  detail?: string;
};

export async function getAllProviderBalances(): Promise<ProviderBalanceResult[]> {
  const payload = await apiGet<{ balances?: ProviderBalanceResult[] }>(
    "/api/admin/provider-balances",
  );
  return payload.balances ?? [];
}

export function formatProviderBalance(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
