# Royal Pravas — Image Inventory Audit (`IMAGE_INVENTORY_AUDIT.md`)

**Audit Date:** 2026-12-25  
**Directory Audited:** `public/images/` and database-backed tour/attraction/vehicle/hotel image rendering.

## 1. Local Static Assets (`public/images/`)

| Asset Path | File Size | Used For | Status | Notes |
|---|---:|---|---|---|
| `/images/local-tours/pune-darshan.jpg` | 906,702 B | Pune Local Sightseeing | Valid | Clean landscape photo |
| `/images/local-tours/mahabaleshwar.jpg` | 887,950 B | Mahabaleshwar & Panchgani | Valid | Clean landscape photo |
| `/images/local-tours/mumbai-darshan.jpg` | 797,677 B | Mumbai | Valid | Clean landscape photo |
| `/images/local-tours/shirdi.jpg` | 906,028 B | Shirdi & Shani Shingnapur | Valid | Clean landscape photo |
| `/images/local-tours/ajanta-ellora.jpg` | 1,015,980 B | Aurangabad (Ajanta, Ellora & Grishneshwar) | Valid | Clean landscape photo |
| `/images/local-tours/trimbakeshwar-nashik.jpg` | 856,567 B | Trimbakeshwar & Nashik | Valid | Clean landscape photo |
| `/images/local-tours/bhimashankar.jpg` | 1,018,985 B | Bhimashankar | Valid | Clean landscape photo |
| `/images/kerala.jpg` | 365,017 B | Hero slide & Kerala fallback | Valid | Landscape |
| `/images/kashmir.jpg` | 260,061 B | Hero slide & Kashmir | Valid | Landscape |
| `/images/ladakh.jpg` | 222,206 B | Hero slide & Ladakh | Valid | Landscape |
| `/images/rajasthan.jpg` | 290,438 B | Rajasthan | Valid | Landscape |
| `/images/goa.jpg` | 292,872 B | Goa | Valid | Landscape |
| `/images/agra.jpg` | 258,377 B | Agra / Taj Mahal | Valid | Landscape |
| `/images/alps-panorama.jpg` | 111,952 B | Panorama fallback | Valid | Landscape |
| `/images/bali.jpg`, `dubai.jpg`, `kyoto.jpg`, `maldives.jpg`, `paris.jpg`, `switzerland.jpg` | 110–200 KB | International holiday assets | Valid | Landscape |

## 2. Database-Driven Images & Fallback Behaviour

| Category | Current Availability | Current Behaviour | Recommended Dimensions | Admin Action Required |
|---|---|---|---|---|
| **Local Tour Destination Heroes** | 7/7 destinations covered | Uses DB `heroImage` or mapped `/images/local-tours/*.jpg` fallback | `1200×750` (16:10 landscape) | Optional: compress local-tour JPEGs to WebP `<250 KB` |
| **Attraction Cards** | Partial (many attractions have `null` image) | `AttractionSelector` renders neutral `#F3F8FC` card with `<Compass>` icon + zone label (no broken `<img>`) | `800×500` (16:10 landscape) | Optional: upload verified attraction photos via Admin Attractions |
| **Vehicle Cards** | Configured per vehicle | `SafeTourImage` renders vehicle photo with safe URL validation (`resolveSafeImageUrl`) and fallback | `640×400` (16:10 landscape) | None (all 5 active vehicles have images) |
| **Holiday Package Cards & Galleries** | Single `heroImage` per package | `PackageDetail` renders clean single-image layout + lightbox without repeating the same photo | `1280×720` (16:9 landscape) | Optional: upload destination photos when creating new packages |
| **Hotel Cards** | Text metadata in `hotelDetails` | Renders clean text cards without broken image placeholders | `800×500` (16:10 landscape) | None |
