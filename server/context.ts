import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import type { SubAdminPermissions, User } from "../db/schema.js";
import { getSupabase } from "./lib/supabase.js";
import { env } from "./lib/env.js";
import { findUserByUnionId, upsertUser, findSubAdminByEmail } from "./queries/users.js";

export type TrpcContext = {
  req: Request;
  resHeaders: Headers;
  user?: User & {
    isMasterAdmin?: boolean;
    permissions?: SubAdminPermissions;
  };
};

export async function createContext(
  opts: FetchCreateContextFnOptions,
): Promise<TrpcContext> {
  const ctx: TrpcContext = { req: opts.req, resHeaders: opts.resHeaders };
  try {
    const authHeader = opts.req.headers.get("authorization") || "";
    if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.substring(7);
      if (token === "mock_admin_token") {
        if (env.isProduction || process.env.VERCEL) {
          console.warn("Blocked mock_admin_token attempt in production");
          return ctx;
        }
        let localUser = await findUserByUnionId("test_admin_union_id");
        if (!localUser) {
          await upsertUser({
            unionId: "test_admin_union_id",
            name: "Mock Master Admin",
            email: "singhahasas94@gmail.com",
            avatar: "https://avatar.iran.liara.run/public/33",
            role: "admin",
            lastSignInAt: new Date(),
          });
          localUser = await findUserByUnionId("test_admin_union_id");
        }
        ctx.user = localUser
          ? {
              ...localUser,
              isMasterAdmin: true,
            }
          : undefined;
      } else {
        const { data: { user: supabaseUser }, error } = await getSupabase().auth.getUser(token);
        
        if (!error && supabaseUser) {
          const email = (supabaseUser.email || "").toLowerCase().trim();
          const provider = supabaseUser.app_metadata?.provider || "";
          
          let isAllowed = false;
          let isMaster = false;
          let userPermissions: SubAdminPermissions | null = null;
          
          if (email === "singhahasas94@gmail.com") {
            if (provider === "email") {
              isAllowed = true;
              isMaster = true;
            }
          } else if (email === "royaltourtravels37@gmail.com") {
            if (provider === "google") {
              isAllowed = true;
              userPermissions = {
                managePackages: true,
                manageBookings: true,
                manageLeads: true,
                manageLocalTours: false,
              };
            }
          } else {
            const subAdmin = await findSubAdminByEmail(email);
            if (subAdmin) {
              isAllowed = true;
              userPermissions = {
                managePackages: Boolean(subAdmin.permissions?.managePackages),
                manageBookings: Boolean(subAdmin.permissions?.manageBookings),
                manageLeads: Boolean(subAdmin.permissions?.manageLeads),
                manageLocalTours: Boolean(subAdmin.permissions?.manageLocalTours),
              };
            }
          }
          
          if (!isAllowed) {
            console.warn(`Blocked access attempt by ${email} via ${provider}`);
            ctx.user = undefined;
          } else {
            let localUser = await findUserByUnionId(supabaseUser.id);
            if (!localUser) {
              const name = supabaseUser.user_metadata?.name || email.split("@")[0] || "Admin";
              const avatar = supabaseUser.user_metadata?.avatar_url || "https://avatar.iran.liara.run/public/33";
              
              await upsertUser({
                unionId: supabaseUser.id,
                name,
                email,
                avatar,
                role: "admin",
                lastSignInAt: new Date(),
              });
              localUser = await findUserByUnionId(supabaseUser.id);
            } else if (localUser.role !== "admin") {
              await upsertUser({
                unionId: supabaseUser.id,
                name: localUser.name,
                email: localUser.email,
                avatar: localUser.avatar,
                role: "admin",
                lastSignInAt: new Date(),
              });
              localUser = await findUserByUnionId(supabaseUser.id);
            }
            
            if (localUser) {
              ctx.user = {
                ...localUser,
                isMasterAdmin: isMaster,
                permissions: userPermissions ?? undefined,
              };
            }
          }
        }
      }
    }
  } catch (err) {
    console.error("Auth error in createContext:", err);
  }
  return ctx;
}
