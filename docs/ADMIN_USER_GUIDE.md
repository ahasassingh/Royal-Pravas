# Royal Pravas — Admin User Guide (`ADMIN_USER_GUIDE.md`)

Welcome to the Royal Pravas Admin Panel. This guide explains how to manage daily travel agency operations without any technical background.

---

## 1. Reviewing Customer Enquiries
1. Click **Enquiries** in the left menu (choose **All Enquiries**, **Trip & AI Enquiries**, or **Local Tour Enquiries**).
2. Use the search bar or filters (Source, Status, Dates) to find a customer.
3. Click any row to open the **Enquiry Details** panel on the right, where you can review travel dates, passengers, and preferences, update the status, or call/email the customer.

## 2. Creating a Trip Plan
1. Open a customer's Trip or AI enquiry from **Enquiries**.
2. Click **Start Planning** (or **Continue Planning** if a plan already exists).
3. You will be taken to the 6-tab **Trip Planning Workspace** (Overview, Itinerary, Accommodation, Transportation, Activities, Cost Breakdown).

## 3. Preparing a Quotation
- **Trip Plans:** Use the **Cost Breakdown** tab inside the Trip Planning Workspace to review or adjust line items and prepare the customer quote.
- **Local Tour Enquiries:** Open the Local Tour enquiry, confirm **Vehicle Availability** and **Hotel Availability** (for overnight trips), enter the final quoted price, and mark the quote as sent. Once the customer accepts (e.g., via WhatsApp or phone), record their acceptance before converting to a booking request.

## 4. Managing Destinations
1. Click **Local Tours → Destinations**.
2. Click **Manage** on any destination (such as Mumbai, Mahabaleshwar, or Pune) to open its **Destination Workspace**.
3. Use the **Variant** dropdown at the top to switch between Fixed and Customizable tour packages for that destination.

## 5. Adding Attractions
1. Open **Local Tours → Attractions & Planning** (or the **Attractions** section inside a Destination Workspace).
2. Click **+ Add Attraction** to add a spot's name, area/zone, visit duration, and photo.
3. Click **Location** next to an attraction to set or verify its map pin and vehicle drop-off point.

## 6. Configuring Vehicle Rates
1. Open **Pricing → Vehicle Pricing** (or **Vehicles & Rates** inside a Destination Workspace).
2. Use **Package Rates** to configure rates per vehicle, or switch to **Pricing Matrix** to see all packages and vehicles side by side.
3. Click **Preview** on any vehicle to test an estimated calculation without creating a customer enquiry.

## 7. Assigning Hotels
1. Open **Resources → Hotels** to add or edit hotel properties in the catalogue.
2. Open **Pricing → Hotel Rates** (or **Accommodation** inside a Destination Workspace) and click **+ Assign Hotel** to link a hotel to a package and enter indicative room, extra bed, and meal plan rates.

## 8. Configuring Seasonal Pricing
1. Open **Pricing → Seasonal Pricing** and click **+ Add Seasonal Rule**.
2. Choose the package, optional vehicle scope (or leave Package-wide), start/end dates, and rule type (Override, Surcharge, or Discount), then click **Save Rule**.

## 9. Publishing Holiday Packages
1. Open **Holiday Packages** in the left menu and click **+ Create Package** (or **Edit** on an existing package).
2. Move through the 7 guided steps (Basic Info, Photos, Itinerary, Accommodation, Pricing & Dates, Inclusions, Review & Publish).
3. Click **Save as Draft** to keep it hidden, or **Save & Publish** when all required fields and future departure dates are ready.

## 10. Managing Permitted Booking Workflows
1. Open **Bookings** (**All Bookings**, **Holiday Bookings**, or **Local Tour Booking Requests**).
2. Click any booking (`HB-` for Holiday, `LB-` for Local Tour) to view customer details, frozen itinerary/pricing snapshots, and update the booking status after confirmation.

## 11. Adding Team Members (Master Admin Only)
1. Open **Administration → Team & Permissions** and click **+ Add Team Member**.
2. Enter the staff member's Google/Supabase login email and tick the module permission cards they need, then click **Save Permissions**.

## 12. Diagnosing Service Problems (Master Admin Only)
1. Open **Administration → Service Diagnostics**.
2. Click **Test Service** on any individual service (Database, Supabase Auth, or OpenRouteService checks) or click **Run Diagnostics** to check them in sequence.
3. Scroll down to **Routing & Destination Health** to see if any destination is missing coordinates, photos, or vehicle rates, and click **Open Workspace** to fix them.
