# Royal Pravas — Admin Permission Matrix (`ADMIN_PERMISSION_MATRIX.md`)

| Role / Permission | Dashboard | Trip & AI Enquiries | Local Tour Enquiries | Trip Planning | Local Tours, Resources & Pricing | Holiday Packages | Holiday Bookings | Local Tour Bookings | Team, Settings & Diagnostics |
|---|---|---|---|---|---|---|---|---|---|
| **Master Admin** | Full | Full | Full | Full | Full | Full | Full | Full | Full |
| **`manageLeads` only** | Lead metrics | Full | Denied | Denied | Denied | Denied | Denied | Denied | Denied |
| **`manageBookings` only** | Holiday booking metrics | Denied | Denied | Denied | Denied | Denied | Full | Denied | Denied |
| **`managePackages` only** | Package count | Denied | Denied | Denied | Denied | Full | Denied | Denied | Denied |
| **`manageLocalTours` only** | Local tour metrics | Denied | Full | Full | Full | Denied | Denied | Full | Denied |
| **No permissions / Non-admin** | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Denied |
| **Unauthenticated** | Redirect to `/login` | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Denied |

- Every permission is enforced server-side in tRPC middleware (`adminQuery`, `localToursAdminQuery`, and per-procedure `ctx.user.isMasterAdmin` / `ctx.user.permissions.*` checks).
- Master Admin email cannot be added as a sub-admin or removed via `removeSubAdmin`.
