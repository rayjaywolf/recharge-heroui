import { Chip, Table } from "@heroui/react";

import { AdminFundRequestsTable } from "@/components/admin/admin-fund-requests-table";
import {
  AdminTableCard,
  AdminTableEmpty,
} from "@/components/admin/admin-table-card";
import { Money } from "@/components/money";
import { FundingControls } from "@/components/admin/funding-controls";
import {
  FundingDownloadButton,
  type FundingLedgerRow,
} from "@/components/admin/funding-download-button";
import { apiGet } from "@/lib/api";
import { getDisplayPhone } from "@/lib/phone";
import { formatTableDateTime } from "@/lib/utils";

export default async function AdminFundingPage() {
  const {
    users: usersList,
    rows,
    requests: pendingDirectRequests,
  } = await apiGet<{
    users: React.ComponentProps<typeof FundingControls>["users"];
    rows: FundingLedgerRow[];
    requests: React.ComponentProps<typeof AdminFundRequestsTable>["requests"];
  }>("/api/web/admin/funding");

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Funding
        </h1>
        <p className="mt-1 text-sm text-muted">
          Manage user balances and funding operations.
        </p>
      </div>

      <AdminFundRequestsTable
        requests={pendingDirectRequests}
      />

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="min-w-0">
          <FundingControls users={usersList} />
        </div>

        <AdminTableCard
          description="Manual credits and debits applied by administrators."
          headerAction={<FundingDownloadButton data={rows} />}
          title="Funding history"
        >
          {rows.length === 0 ? (
            <AdminTableEmpty message="No funding actions recorded yet." />
          ) : (
            <Table>
              <Table.ScrollContainer className="max-h-[min(70vh,720px)]">
                <Table.Content
                  aria-label="Funding history"
                  className="min-w-[720px]"
                >
                  <Table.Header>
                    <Table.Column isRowHeader>Time</Table.Column>
                    <Table.Column>User</Table.Column>
                    <Table.Column>Phone</Table.Column>
                    <Table.Column>Action</Table.Column>
                    <Table.Column>Notes</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {rows.map((tx) => {
                      const isCredit = tx.operator === "MANUAL_CREDIT";

                      return (
                        <Table.Row key={tx.id} className="whitespace-nowrap">
                          <Table.Cell className="whitespace-nowrap text-sm text-muted">
                            {formatTableDateTime(tx.createdAt)}
                          </Table.Cell>
                          <Table.Cell className="max-w-[140px] truncate font-medium">
                            {tx.user.name}
                          </Table.Cell>
                          <Table.Cell className="max-w-[120px] truncate text-sm text-muted">
                            {getDisplayPhone(tx.user) ?? "—"}
                          </Table.Cell>
                          <Table.Cell>
                            <Chip
                              color={isCredit ? "success" : "danger"}
                              size="sm"
                              variant="soft"
                            >
                              {isCredit ? "+" : "−"}
                              <Money amount={tx.amount} />
                            </Chip>
                          </Table.Cell>
                          <Table.Cell className="max-w-[180px] truncate text-xs text-muted">
                            <span title={tx.apiMessage || "No remarks"}>
                              {tx.apiMessage || "No remarks"}
                            </span>
                          </Table.Cell>
                        </Table.Row>
                      );
                    })}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          )}
        </AdminTableCard>
      </div>
    </div>
  );
}
