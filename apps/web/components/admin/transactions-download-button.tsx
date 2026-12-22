"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button, toast } from "@heroui/react";

import {
  exportDistributorLedgerTransactions,
  exportTransactions,
  type BaseTransactionData,
} from "@/lib/excel-export";
import { fetchExportRows } from "@/lib/export-rows";

import type { AdminTransactionRow } from "@/components/admin/transactions-table";

export function TransactionsDownloadButton({
  data,
  exportPath,
  fileName,
  variant = "admin",
}: {
  /** Rows already on the page. Omit when `exportPath` is set. */
  data?: AdminTransactionRow[];
  /** API path that returns every matching row, fetched on click. */
  exportPath?: string;
  fileName?: string;
  variant?: "admin" | "distributor" | "retailer";
}) {
  const [isLoading, setIsLoading] = useState(false);

  const download = (rows: AdminTransactionRow[]) => {
    const exportData: BaseTransactionData[] = rows.map((tx) => ({
      id: tx.id,
      createdAt: tx.createdAt,
      amount: tx.amount,
      status: tx.status,
      operator: tx.operator,
      provider: tx.provider,
      targetPhone: tx.targetPhone,
      apiReferenceId: tx.apiReferenceId ?? undefined,
      apiMessage: tx.apiMessage ?? undefined,
      retailerCommission: tx.retailerCommission,
      distributorCommission: tx.distributorCommission,
      adminCommission: tx.adminCommission,
      openingBalance: tx.openingBalance,
      closingBalance: tx.closingBalance,
      user: {
        name: tx.user.name,
        email: tx.user.email,
      },
    }));

    if (variant === "distributor" || variant === "retailer") {
      exportDistributorLedgerTransactions(exportData, fileName);
    } else {
      exportTransactions(exportData, fileName);
    }
  };

  const handleDownload = async () => {
    setIsLoading(true);
    try {
      download(
        exportPath ? await fetchExportRows<AdminTransactionRow>(exportPath) : (data ?? []),
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : "Failed to download.", {
        variant: "danger",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Button
      className="gap-2"
      isDisabled={isLoading}
      size="sm"
      variant="secondary"
      onPress={handleDownload}
    >
      <Download className="size-4" aria-hidden />
      {isLoading ? "Preparing…" : "Download Excel"}
    </Button>
  );
}
