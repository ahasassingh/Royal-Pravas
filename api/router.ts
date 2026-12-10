import { authRouter } from "./auth-router";
import { packageRouter } from "./routers/package";
import { leadRouter } from "./routers/lead";
import { bookingRouter } from "./routers/booking";
import { aiRouter } from "./routers/ai";
import { paymentRouter } from "./routers/payment";
import { adminRouter } from "./routers/admin";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  package: packageRouter,
  lead: leadRouter,
  booking: bookingRouter,
  ai: aiRouter,
  payment: paymentRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
