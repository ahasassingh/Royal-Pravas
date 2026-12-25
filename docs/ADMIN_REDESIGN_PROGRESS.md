# Royal Pravas — Admin Redesign Progress Log (`ADMIN_REDESIGN_PROGRESS.md`)

| Phase | Name | Status | Summary |
|---|---|---|---|
| AD-0 | Architecture Audit & Corrections | Completed | Audited `AdminDashboard.tsx`, `admin.ts`, `trip-plan.ts`, `env.ts`, and `local-tours/utils.ts`; implemented `contracts/enquiry-source.ts`, read-only `admin.getSettingsSummary`, bounded `tripPlan.listByLeadIds`, and `admin.getDashboardSummary`. |
| AD-1 | Admin Design System & Shell | Completed | `.rp-admin` tokens, 9-group responsive sidebar with localStorage-persisted collapse, mobile/tablet drawer (`< 1024px`), white topbar, `Ctrl/Cmd+K` command palette, `/admin/*` nested routes, and `.rp-admin-legacy-surface` compatibility container. |
| AD-2 | Operational Business Dashboard | Completed | `Asia/Kolkata` greeting (safe display name fallback), `+ Create` menu, 4 permission-scoped metric cards, Needs Your Attention queue (including non-overlapping local tour new enquiry indicator), Financial Summary (Enquiry-Only Mode), Recent Enquiries, Upcoming Trips, Quick Actions, Trip Plans list, and read-only Settings summary. |
| Batch 1.1 | PostgreSQL Enum & Dashboard Hotfix | Completed | Fixed `22P02` enum query (`contacted`, `quoted`), added `ADMIN_DASHBOARD_STATUS_CONTRACT`, fault-isolated `runIsolatedGroup` recovery (`Unavailable`), sanitized errors, and responsive `< 1024px` `AdminTopbar`. |
| AD-3 | Unified Enquiry Inbox & CRM Drawer | Completed | Added `contracts/unified-enquiry.ts`, `admin.listUnifiedEnquiries` (`UNION ALL` global pagination across `leads` & `local_tour_enquiries`), `admin.getUnifiedEnquiryDetail`, `UnifiedEnquiryInbox`, and `EnquiryDetailsDrawer` (Quick/AI/Trip/Local tour workflows & quotation controls). |
| AD-4 | Trip Planning Workspace Redesign | Completed | Integrated `TripPlanningWorkspace` into `AdminLayout` with `.rp-admin-workspace-light` 6-tab editor, mobile section dropdown, unsaved-change protection, and preserved AI drafts & BigInt decimal cost breakdown. |
| AD-5..AD-10 | Subsequent Admin Batches | Planned | Destination-Centric Local Tours, Attractions/Simulator, Resources/Pricing, Holiday Packages/Bookings, Settings/Diagnostics, Final Audit. |
