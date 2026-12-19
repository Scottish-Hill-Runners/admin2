import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth-session";
import { adminLogins, env } from "@/lib/env";

export async function requireServicesAdmin() {
  const session = await requireAdmin();
  const login = session.user.login.toLowerCase();
  const bypass = process.env.NODE_ENV !== "production" && env.DEV_BYPASS_LOGIN?.toLowerCase() === login;
  if (!bypass && !adminLogins.has(login)) redirect("/sign-in");
  return session;
}
