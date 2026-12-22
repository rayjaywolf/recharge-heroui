"use client";

import { Table } from "@heroui/react";

import { TransactionStatusChip } from "@/components/admin/transaction-status-chip";
import { Money } from "@/components/money";
import { distributorLedgerActorLabel } from "@/lib/distributor-self-recharge";
import { operatorLabel, targetPhoneLabel } from "@/lib/transaction-label";
import { formatTableDateTime } from "@/lib/utils";

type Row = {
  id: string;
  createdAt: string;
  operator: string;
  amount: number;
  status: string;
  targetPhone: string;
  rechargerName: string;
  rechargerRole: string;
  rechargerDistributorId: string | null;
};

export function DistributorRecentTransactionsTable({ rows }: { rows: Row[] }) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content
          aria-label="Recent transactions"
          className="min-w-[560px]"
        >
          <Table.Header>
            <Table.Column isRowHeader>Time</Table.Column>
            <Table.Column>Retailer</Table.Column>
            <Table.Column>Type</Table.Column>
            <Table.Column>Phone</Table.Column>
            <Table.Column>Amount</Table.Column>
            <Table.Column>Status</Table.Column>
          </Table.Header>
          <Table.Body>
            {rows.map((tx) => (
              <Table.Row key={tx.id} className="whitespace-nowrap">
                <Table.Cell className="whitespace-nowrap text-sm text-muted">
                  {formatTableDateTime(tx.createdAt)}
                </Table.Cell>
                <Table.Cell className="font-medium">
                  {distributorLedgerActorLabel({
                    user: { name: tx.rechargerName },
                    userRole: tx.rechargerRole,
                    rechargerDistributorId: tx.rechargerDistributorId,
                  })}
                </Table.Cell>
                <Table.Cell className="font-medium">
                  {operatorLabel(tx.operator)}
                </Table.Cell>
                <Table.Cell className="font-mono text-sm text-muted">
                  {targetPhoneLabel(tx.targetPhone)}
                </Table.Cell>
                <Table.Cell className="font-semibold">
                  <Money amount={tx.amount} />
                </Table.Cell>
                <Table.Cell>
                  <TransactionStatusChip status={tx.status} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
