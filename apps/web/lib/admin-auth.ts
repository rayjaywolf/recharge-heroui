import { requireRole } from "@/lib/api";

/** Sends anyone who is not a signed-in admin to /login. */
export async function requireAdmin() {
  return requireRole("ADMIN");
}
