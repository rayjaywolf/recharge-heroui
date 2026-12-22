"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button, toast } from "@heroui/react";

import {
  exportAdminEarnings,
  exportDistributorEarnings,
  exportRetailerEarnings,
  type BaseTransactionData,
} from "@/lib/excel-export";
import { fetchExportRows } from "@/lib/export-rows";

export type EarningRow = {
  id: string;
  createdAt: string;
  amount: number;
  status: string;
  operator: string;
  targetPhone?: string;
  commission: number;
  user: {
    name: string;
    email: string;
  };
};

/** @deprecated Use EarningRow */
export type AdminEarningRow = EarningRow & { adminCommission: number };

export function EarningsDownloadButton({
  data,
  exportPath,
  fileName,
  variant = "admin",
}: {
  /** Rows already on the page. Omit when `exportPath` is set. */
  data?: EarningRow[];
  /** API path that returns every matching row, fetched on click. */
  exportPath?: string;
  fileName?: string;
  variant?: "admin" | "distributor" | "retailer";
}) {
  const [isLoading, setIsLoading] = useState(false);

  const download = (rows: EarningRow[]) => {
    const exportData: BaseTransactionData[] = rows.map((tx) => ({
      id: tx.id,
      createdAt: tx.createdAt,
      amount: tx.amount,
      status: tx.status,
      operator: tx.operator,
      targetPhone: tx.targetPhone,
      adminCommission: variant === "admin" ? tx.commission : undefined,
      distributorCommission:
        variant === "distributor" ? tx.commission : undefined,
      retailerCommission: variant === "retailer" ? tx.commission : undefined,
      commission:
        variant === "distributor" || variant === "retailer"
          ? tx.commission
          : undefined,
      user: tx.user,
    }));

    if (variant === "distributor") {
      exportDistributorEarnings(exportData, fileName);
    } else if (variant === "retailer") {
      exportRetailerEarnings(exportData, fileName);
    } else {
      exportAdminEarnings(exportData, fileName);
    }
  };

  const handleDownload = async () => {
    setIsLoading(true);
    try {
      download(
        exportPath ? await fetchExportRows<EarningRow>(exportPath) : (data ?? []),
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
