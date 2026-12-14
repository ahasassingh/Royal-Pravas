import { createRouter } from "../middleware.js";
import { localTourPublicProcedures } from "./local-tour/public.js";
import { adminPackageProcedures } from "./local-tour/admin-packages.js";
import { adminVehicleProcedures } from "./local-tour/admin-vehicles.js";
import { adminItineraryProcedures } from "./local-tour/admin-itinerary.js";
import { adminHotelProcedures } from "./local-tour/admin-hotels.js";
import { adminAddonAndPricingProcedures } from "./local-tour/admin-addons-pricing.js";
import { adminEnquiryAndBookingProcedures } from "./local-tour/admin-enquiries-bookings.js";
import { adminAttractionProcedures } from "./local-tour/admin-attractions.js";

export const localTourRouter = createRouter({
  ...localTourPublicProcedures,
  admin: createRouter({
    ...adminPackageProcedures,
    ...adminVehicleProcedures,
    ...adminItineraryProcedures,
    ...adminHotelProcedures,
    ...adminAddonAndPricingProcedures,
    ...adminEnquiryAndBookingProcedures,
    ...adminAttractionProcedures,
  }),
});
