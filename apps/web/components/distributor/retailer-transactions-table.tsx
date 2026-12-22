"use client";

import { Table } from "@heroui/react";

import { TransactionStatusChip } from "@/components/admin/transaction-status-chip";
import { Money } from "@/components/money";
import { transactionLabel } from "@/lib/transaction-label";
import { formatTableDateTime } from "@/lib/utils";

type Row = {
  id: string;
  createdAt: string;
  operator: string;
  amount: number;
  status: string;
  targetPhone: string;
  apiReferenceId: string | null;
};

export function RetailerTransactionsTable({ rows }: { rows: Row[] }) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content
          aria-label="Retailer transactions"
          className="min-w-[720px]"
        >
          <Table.Header>
            <Table.Column isRowHeader>Date</Table.Column>
            <Table.Column>Type</Table.Column>
            <Table.Column>Amount</Table.Column>
            <Table.Column>Status</Table.Column>
            <Table.Column>Reference</Table.Column>
          </Table.Header>
          <Table.Body>
            {rows.map((tx) => {
              const label = transactionLabel(tx.operator, tx.targetPhone);

              return (
                <Table.Row key={tx.id} className="whitespace-nowrap">
                  <Table.Cell className="whitespace-nowrap text-sm text-muted">
                    {formatTableDateTime(tx.createdAt)}
                  </Table.Cell>
                  <Table.Cell className="max-w-[220px]">
                    <span
                      className="block truncate text-sm font-semibold"
                      title={
                        label.sub
                          ? `${label.title} · ${label.sub}`
                          : label.title
                      }
                    >
                      {label.sub
                        ? `${label.title} · ${label.sub}`
                        : label.title}
                    </span>
                  </Table.Cell>
                  <Table.Cell className="font-semibold">
                    <Money amount={tx.amount} />
                  </Table.Cell>
                  <Table.Cell>
                    <TransactionStatusChip status={tx.status} />
                  </Table.Cell>
                  <Table.Cell className="font-mono text-xs text-muted">
                    {tx.apiReferenceId ?? tx.id}
                  </Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
