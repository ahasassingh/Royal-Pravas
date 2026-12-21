import { authRouter } from "./auth-router.js";
import { packageRouter } from "./routers/package.js";
import { leadRouter } from "./routers/lead.js";
import { bookingRouter } from "./routers/booking.js";
import { aiRouter } from "./routers/ai.js";
import { paymentRouter } from "./routers/payment.js";
import { adminRouter } from "./routers/admin.js";
import { localTourRouter } from "./routers/local-tour.js";
import { tripPlanRouter } from "./routers/trip-plan.js";
import { locationRouter } from "./routers/location.js";
import { createRouter, publicQuery } from "./middleware.js";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  package: packageRouter,
  lead: leadRouter,
  booking: bookingRouter,
  ai: aiRouter,
  payment: paymentRouter,
  admin: adminRouter,
  localTour: localTourRouter,
  tripPlan: tripPlanRouter,
  locations: locationRouter,
});

export type AppRouter = typeof appRouter;
