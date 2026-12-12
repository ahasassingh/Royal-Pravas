import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery, publicQuery } from "./middleware.js";
import { upsertUser, findUserByUnionId } from "./queries/users.js";
import { env } from "./lib/env.js";

export const authRouter = createRouter({
  me: authedQuery.query((opts) => opts.ctx.user),
  
  loginMock: publicQuery.mutation(async () => {
    if (env.isProduction || process.env.VERCEL) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Mock authentication is disabled in production.",
      });
    }

    const mockUnionId = "test_admin_union_id";
    await upsertUser({
      unionId: mockUnionId,
      name: "Master Admin",
      email: "singhahasas94@gmail.com",
      avatar: "https://avatar.iran.liara.run/public/33",
      role: "admin",
      lastSignInAt: new Date(),
    });

    const user = await findUserByUnionId(mockUnionId);
    return { success: true, token: "mock_admin_token", user };
  }),

  logout: authedQuery.mutation(async () => {
    return { success: true };
  }),
});
