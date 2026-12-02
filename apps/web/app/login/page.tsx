import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/api";
import { getDashboardPath } from "@/lib/dashboard-path";

import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const found = await getCurrentUser();
  if (found && (found.role === "ADMIN" || found.accountStatus === "APPROVED")) {
    redirect(getDashboardPath(found.role));
  }

  return <LoginForm />;
}
