/**
 * Page data shared by every signed-in web dashboard user (home, login, profile).
 */
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { db, user } from "@repo/db";
import { auth } from "@repo/server/auth";

import { requireSession, type AppVariables } from "../middleware";

export const webCommonRoutes = new Hono<{ Variables: AppVariables }>();

/** Role and status of the signed-in user, or `{ user: null }` when signed out. */
webCommonRoutes.get("/api/web/me", async (c) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session?.user) return c.json({ user: null });

  const [found] = await db
    .select({ id: user.id, role: user.role, accountStatus: user.accountStatus })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);
  return c.json({ user: found ?? null });
});

webCommonRoutes.get("/api/web/profile", requireSession, async (c) => {
  const session = c.get("session");
  const found = await db.query.user.findFirst({
    where: eq(user.id, session.user.id),
    columns: {
      id: true,
      name: true,
      storeName: true,
      email: true,
      phoneNumber: true,
      whatsappNumber: true,
      role: true,
      balance: true,
      earnings: true,
      accountStatus: true,
      createdAt: true,
      address: true,
      state: true,
      pincode: true,
      businessType: true,
    },
    with: {
      retailers: { columns: { id: true } },
      distributor: {
        columns: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
          whatsappNumber: true,
        },
      },
    },
  });

  if (!found) return c.json({ error: "Not found" }, 404);
  return c.json({ user: found });
});
