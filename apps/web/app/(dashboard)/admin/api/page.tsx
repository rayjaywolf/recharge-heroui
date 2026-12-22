import { Suspense } from "react";

import {
  ProviderBalancesCard,
  ProviderBalancesLoading,
} from "@/components/admin/provider-balances-card";
import {
  OperatorProvidersTable,
  type OperatorProviderRow,
} from "@/components/admin/operator-providers-table";
import { apiGet } from "@/lib/api";
import { getAllProviderBalances } from "@/lib/provider-balances";

/** Asks every outside provider, so it streams in after the rest of the page. */
async function ProviderBalances() {
  return <ProviderBalancesCard balances={await getAllProviderBalances()} />;
}

export default async function AdminApiPage() {
  const { rows } = await apiGet<{ rows: OperatorProviderRow[] }>(
    "/api/web/admin/operator-providers",
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          API
        </h1>
        <p className="mt-1 text-sm text-muted">
          Set primary and up to two backup recharge gateways per operator. If the
          primary API fails, the system retries backup 1, then backup 2.
        </p>
      </div>

      <Suspense fallback={<ProviderBalancesLoading />}>
        <ProviderBalances />
      </Suspense>

      <OperatorProvidersTable initialRows={rows} />
    </div>
  );
}
