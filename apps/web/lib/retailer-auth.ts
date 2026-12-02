import { requireRole } from "@/lib/api";

/** Sends anyone who is not a signed-in retailer to /login. */
export async function requireRetailer() {
  return requireRole("RETAILER");
}
