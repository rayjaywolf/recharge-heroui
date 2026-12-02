import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

/**
 * Server-side reads for dashboard pages. The web app never touches the
 * database: every page asks the API, forwarding the visitor's session cookie.
 */
function apiBaseUrl(): string {
  const base = process.env.API_URL?.replace(/\/$/, "");
  if (!base) {
    throw new Error("API_URL is not configured on the web app.");
  }
  return base;
}

export async function apiFetch(path: string): Promise<Response> {
  const h = await headers();
  return fetch(`${apiBaseUrl()}${path}`, {
    cache: "no-store",
    headers: { cookie: h.get("cookie") ?? "" },
  });
}

/**
 * GET a page's data from the API. Signed-out or wrong-role visitors go to
 * /login, missing records render the 404 page, anything else throws.
 */
export async function apiGet<T>(path: string): Promise<T> {
  const response = await apiFetch(path);

  if (response.status === 401 || response.status === 403) {
    redirect("/login");
  }
  if (response.status === 404) {
    notFound();
  }
  if (!response.ok) {
    throw new Error(`API request failed: GET ${path} returned ${response.status}`);
  }

  return (await response.json()) as T;
}

export type CurrentUser = {
  id: string;
  role: "ADMIN" | "DISTRIBUTOR" | "RETAILER";
  accountStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
};

/** The signed-in user's role and status, or null when signed out. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const response = await apiFetch("/api/web/me");
  if (!response.ok) return null;
  const payload = (await response.json()) as { user: CurrentUser | null };
  return payload.user;
}

/** Sends visitors who are not signed in with this role to /login. */
export async function requireRole(role: CurrentUser["role"]): Promise<CurrentUser> {
  const current = await getCurrentUser();
  if (!current || current.role !== role) {
    redirect("/login");
  }
  return current;
}
