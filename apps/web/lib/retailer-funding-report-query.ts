import { apiGet } from "@/lib/api";
import type {
  RetailerFundingReportRow,
  RetailerOption,
} from "./retailer-funding-report";

/** Every successful credit to a retailer, plus the retailer picker options. */
export async function fetchRetailerFundingReportData(): Promise<{
  rows: RetailerFundingReportRow[];
  retailers: RetailerOption[];
}> {
  return apiGet("/api/web/admin/reports/retailer-funding");
}
