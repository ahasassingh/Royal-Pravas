# Royal Pravas — Complete Customer-Facing UI/UX Redesign Plan

## 1. Executive Summary
This plan governs the complete customer-facing UI/UX redesign of **Royal Pravas** (`https://www.royalpravas.in/`), transforming the current dense, dark-themed interface into a light-first, approachable, travel-focused experience inspired by the clarity and hierarchy of established Indian travel agencies (referencing `kinghillstravels.com` usability and Airbnb-style destination discovery) while preserving 100% of Royal Pravas' backend scheduling, routing, pricing, and admin functionality.

## 2. Architecture Audit Findings
- **Frontend Stack:** React 19, TypeScript, Vite, React Router 7 (`src/App.tsx`), Tailwind CSS, Radix UI primitives (`src/components/ui/*`), Lucide React icons, GSAP (`gsap`), Lenis (`@studio-freight/lenis`), Sonner toasts, tRPC React Query client (`src/providers/trpc.tsx`).
- **Backend Stack:** Hono + tRPC (`server/router.ts`), Drizzle ORM + Supabase PostgreSQL (`db/schema.ts`), OpenRouteService (`server/lib/location-services/`), Gemini AI (`server/lib/ai-itinerary.ts`), Nodemailer (`server/lib/notifier.ts`).
- **Customer-Facing Routes (`src/App.tsx`):**
  - `/` (`Home.tsx`)
  - `/local-tours` (`LocalToursHome.tsx`)
  - `/local-tours/:slug` (`LocalTourDetail.tsx`)
  - `/local-tours/:slug/configure` (`LocalTourConfigure.tsx`)
  - `/packages` (`Packages.tsx`)
  - `/packages/:id` (`PackageDetail.tsx`)
  - `/ai-planner` (`AiPlanner.tsx`)
  - `/about` (`About.tsx`)
  - `/contact` (`Contact.tsx`)
  - `/privacy-policy` (`PrivacyPolicy.tsx`)
  - `/terms-and-conditions` (`TermsAndConditions.tsx`)
- **Admin Routes (Protected / Unchanged Styling):** `/admin`, `/admin/trip-planning/:tripPlanId`, `/login`.
- **Database & Trust Findings:**
  - All 6 existing `packages` rows have `departure_date` in Sept–Nov 2026 (expired relative to Dec 2026), yet `Packages.tsx` and `PackageDetail.tsx` previously advertised `"Reserve My Seat"`, `"X seats left"`, and Razorpay `"Pay ... & Reserve"`.
  - All 7 customizable local tours (`194`, `717`–`722`) and 7 fixed local tours (`16`–`22`) are active with 104/104 verified attraction coordinates and 5 fleet vehicles.
  - Existing working tree contains the `DATABASE_UNAVAILABLE` SQLSTATE `42P10` fix and dynamic routing improvements; all existing work is preserved.

## 3. Design System Tokens (Royal Navy & Sunshine Gold, Light-First)
- **Colours:** Royal Navy `#102A43`, Deep Navy `#071D33`, Sunshine Gold `#FFC928` (`#F5B800` hover, `#FFF8DD` soft tint), Primary Background `#FFFFFF`, Secondary `#F3F8FC`, Body `#334155`, Muted `#64748B`, Border `#E2E8F0`.
- **Typography:** `Plus Jakarta Sans` (headings) + `Inter` (body/UI) with `font-display: swap`.
- **CSS Scoping:** Admin Dashboard keeps its existing dark editorial styling; customer pages opt into the light-first `rp-customer` theme tokens cleanly.

## 4. Phased Execution Roadmap
- **UI-0 — Customer Trust Corrections:** Date-aware expired departure filtering (`Asia/Kolkata`), centralized `ENQUIRY_ONLY_MODE` gating (`booking.create` & `payment.createOrder` protection + UI replacement of `Reserve My Seat` / `Pay Now` with enquiry CTAs), consistent `Royal Pravas` branding.
- **UI-1 — Global Design Foundation:** Typography (`Plus Jakarta Sans` + `Inter`), semantic CSS tokens, and reusable customer components (`Button`, `Container`, `SectionHeading`, `PageHeader`, `DestinationCard`, `LocalTourCard`, `HolidayPackageCard`, `PriceDisplay`, `Accordion`, `Modal`, `LoadingSkeleton`, `EmptyState`, `ErrorState`, `Breadcrumbs`, `FloatingWhatsAppButton`).
- **UI-2 — Navigation, Footer & Quick Enquiry:** Sticky white desktop header with keyboard-accessible dropdowns (`Local Tours`, `Holiday Packages`, `Customize Trip`), compact mobile header + drawer + contextual mobile bottom nav, `QuickEnquiryModal` backed by strict `lead.submitQuickEnquiry` procedure, context-aware WhatsApp button (`+91 77098 05086`), and compact Deep Navy footer (`#071D33`).
- **UI-3 — Complete Homepage Redesign:** 11-section light-first homepage (`Hero` with real destination photography, `Destination Search` with autocomplete across local & holiday tours, `Explore Our Services`, `Popular Local Tours from Pune`, `Featured Holiday Packages`, `Why Choose Royal Pravas?`, `Explore by Experience`, `Custom Tour Promotion`, `Customer Reviews` hidden gracefully until verified reviews exist, `FAQs`, `Footer`).
- **Visual Review Checkpoint (after UI-3)** before proceeding to:
- **UI-4 — Local Tours Listing Redesign:** Destination-first grouping (7 destination cards instead of 14), experience choice (`Ready-Made Tour` vs `Customize Your Tour`).
- **UI-5 — Guided 4-Step Custom Tour Configurator:** Duration selection -> Step 1 Trip Details (`Same pickup and drop` enabled by default) -> Step 2 Choose Places (0 initial selections, sticky summary) -> Step 3 Review Itinerary (customer-friendly labels) -> Step 4 Vehicle & Enquiry.
- **UI-6 — Holiday Package Listing & Detail Redesign:** Filters, sorting, mobile bottom sheet, gallery, sticky enquiry bar.
- **UI-7 — AI Planner & Contact Refresh:** Light-first refresh preserving all Gemini & 4-step enquiry logic.
- **UI-8 — React Bits & Motion Polish:** `SplitText`, `AnimatedContent`, `FadeContent`, `Stepper`, `SpotlightCard` with `prefers-reduced-motion`.
- **UI-9 — Full Regression, Responsive (320px–1920px), Accessibility (WCAG 2.2 AA) & Performance Verification.**
