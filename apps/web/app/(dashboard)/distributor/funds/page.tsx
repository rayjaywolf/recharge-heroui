import { Chip, Table } from "@heroui/react";

import {
  AdminTableCard,
  AdminTableEmpty,
} from "@/components/admin/admin-table-card";
import { DistributorFundRequestsTable } from "@/components/distributor/distributor-fund-requests-table";
import { Money } from "@/components/money";
import { apiGet } from "@/lib/api";
import { formatEnumLabel, transactionLabel } from "@/lib/transaction-label";
import { formatTableDateTime } from "@/lib/utils";

function statusColor(status: string): "success" | "warning" | "danger" | "default" {
  if (status === "SUCCESS" || status === "APPROVED") return "success";
  if (status === "PENDING") return "warning";
  if (status === "FAILED" || status === "REJECTED" || status === "CANCELLED") {
    return "danger";
  }
  return "default";
}

function fundRequestSubtitle(
  retailerName: string,
  remarks: string | null,
  status: string,
): string {
  if (remarks) {
    return `${retailerName} · ${remarks}`;
  }
  if (status === "PENDING") {
    return `${retailerName} · Awaiting your response`;
  }
  return retailerName;
}

export default async function DistributorFundsPage() {
  const { pendingRequests, walletTx, fundRequests } = await apiGet<{
    pendingRequests: {
      id: string;
      amount: number;
      remarks: string | null;
      createdAt: string;
      retailerName: string;
    }[];
    walletTx: {
      id: string;
      amount: number;
      status: string;
      operator: string;
      apiMessage: string | null;
      createdAt: string;
    }[];
    fundRequests: {
      id: string;
      amount: number;
      remarks: string | null;
      status: string;
      createdAt: string;
      retailerName: string;
    }[];
  }>("/api/web/distributor/funds");

  const history = [
    ...walletTx.map((row) => ({
      id: row.id,
      kind: "transaction" as const,
      title: transactionLabel(row.operator, "").title,
      subtitle: row.apiMessage,
      amount: row.amount,
      status: row.status,
      createdAt: row.createdAt,
    })),
    ...fundRequests.map((row) => ({
      id: row.id,
      kind: "request" as const,
      title: "Fund request",
      subtitle: fundRequestSubtitle(row.retailerName, row.remarks, row.status),
      amount: row.amount,
      status: row.status,
      createdAt: row.createdAt,
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Funds
        </h1>
        <p className="mt-1 text-sm text-muted">
          Approve or reject retailer fund requests and review your wallet
          funding activity.
        </p>
      </div>

      <DistributorFundRequestsTable
        requests={pendingRequests.map((row) => ({
          id: row.id,
          retailerName: row.retailerName,
          amount: row.amount,
          remarks: row.remarks,
          createdAt: row.createdAt,
        }))}
      />

      <AdminTableCard
        description="Wallet movements and retailer fund request updates."
        title={`Funding history (${history.length})`}
      >
        {history.length === 0 ? (
          <AdminTableEmpty message="No funding history yet." />
        ) : (
          <Table>
            <Table.ScrollContainer>
              <Table.Content aria-label="Funding history table" className="min-w-full">
                <Table.Header>
                  <Table.Column isRowHeader>Date</Table.Column>
                  <Table.Column>Type</Table.Column>
                  <Table.Column>Details</Table.Column>
                  <Table.Column>Amount</Table.Column>
                  <Table.Column>Status</Table.Column>
                </Table.Header>
                <Table.Body>
                  {history.map((item) => (
                    <Table.Row key={`${item.kind}-${item.id}`}>
                      <Table.Cell className="text-sm text-muted">
                        {formatTableDateTime(item.createdAt)}
                      </Table.Cell>
                      <Table.Cell>{item.title}</Table.Cell>
                      <Table.Cell className="text-muted">
                        {item.subtitle ?? "—"}
                      </Table.Cell>
                      <Table.Cell>
                        <Money amount={item.amount} className="text-sm font-semibold" />
                      </Table.Cell>
                      <Table.Cell>
                        <Chip color={statusColor(item.status)} size="sm" variant="soft">
                          {formatEnumLabel(item.status)}
                        </Chip>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        )}
      </AdminTableCard>
    </div>
  );
}
