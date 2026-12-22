import { apiFetch } from "@/lib/api-client";

/** Loads every row for an Excel download from a ledger/earnings endpoint. */
export async function fetchExportRows<T>(path: string): Promise<T[]> {
  const response = await apiFetch(path);
  if (!response.ok) {
    throw new Error("Could not load the rows to download. Please try again.");
  }
  const payload = (await response.json()) as { rows: T[] };
  return payload.rows;
}
