# Royal Pravas — Customer UI Design System (`UI_DESIGN_SYSTEM.md`)

## 1. Color Tokens (`src/index.css` `.rp-customer`)

| Token | Hex | Usage |
|---|---|---|
| Primary Navy | `#102A43` | Headings, primary text, dark secondary buttons |
| Deep Navy | `#071D33` | Footer background, modal hover states |
| Sunshine Gold | `#FFC928` | Primary CTAs, active step/tab highlights |
| Gold Hover | `#F5B800` | Primary button hover state |
| Soft Gold | `#FFF8DD` | Badges, active card tint, subtle callout banners |
| White | `#FFFFFF` | Cards, sticky navigation, form surfaces |
| Light Background | `#F3F8FC` | Page canvas background |
| Secondary Text | `#475569` | Supporting copy, metadata, captions |
| Border | `#E2E8F0` / `#CBD5E1` | Card borders and form inputs |
| Success | `#047857` | Confirmed badges, WhatsApp CTA, inclusions |

## 2. Typography

- **Headings (`.rp-heading`):** `Plus Jakarta Sans`, sans-serif (weights 600–800)
- **Body:** `Inter`, sans-serif (weights 400–600)
- **Fluid Scale:** Responsive `clamp(...)` hero titles, readable `14px–16px` body text, `>= 44px` touch targets on interactive controls.

## 3. Reusable Customer Components

- `src/components/customer/DesignPrimitives.tsx`: `CustomerContainer`, `SectionHeading`, `LocalTourCard`, `HolidayPackageCard`, `LoadingSkeletonGrid`, `EmptyStateCard`.
- `src/components/customer/ReactBitsPrimitives.tsx`: `SplitText` (single-run hero headline reveal), `FadeContent` (IntersectionObserver scroll reveal with `prefers-reduced-motion` support).
- `src/components/Navigation.tsx`: Sticky white header with desktop dropdowns, mobile drawer, `Enquire Now` modal trigger, and mobile bottom bar.
- `src/sections/Footer.tsx`: Deep Navy (`#071D33`) compact footer.
- `src/components/customer/FloatingWhatsAppButton.tsx`: Context-aware WhatsApp link, automatically hidden when modals or mobile sticky bars are open.
- `src/components/customer/QuickEnquiryModal.tsx`: Accessible callback modal with focus restoration and `lead.submitQuickEnquiry`.
- `src/lib/usePageMeta.ts`: Per-route `<title>` and `<meta name="description">` manager.

## 4. Responsive Breakpoints & Accessibility

- Verified across `320px`, `360px`, `375px`, `390px`, `412px`, `430px`, `768px`, `1024px`, `1280px`, `1366px`, `1440px`, `1920px`, and `200%` zoom.
- Skip-to-content link (`#main-content`), `<main>` landmarks, `aria-expanded` on accordions/dropdowns, `role="checkbox"` on attraction toggles, Escape-key modal/lightbox dismissal, and `prefers-reduced-motion` support.
