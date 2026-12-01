import { TxStatusChip } from "@/components/status-chip";

/** @deprecated Import `TxStatusChip` from "@/components/status-chip". */
export function TransactionStatusChip({ status }: { status: string }) {
  return <TxStatusChip status={status} />;
}
