# Royal Pravas — Admin Design System (`ADMIN_DESIGN_SYSTEM.md`)

## 1. Color Tokens (`.rp-admin` in `src/index.css`)

| Role | Token | Hex |
|---|---|---|
| Sidebar Background | `--rp-admin-sidebar` | `#071D33` |
| Sidebar Hover | `--rp-admin-sidebar-hover` | `#102D49` |
| Sidebar Active | `--rp-admin-sidebar-active` | `#173B59` |
| Active Nav Indicator | `--rp-admin-accent` | `#FFC928` |
| Workspace Background | `--rp-admin-bg` | `#F5F7FA` |
| Card / Header Surface | `--rp-admin-surface` | `#FFFFFF` |
| Primary Text | `--rp-admin-text` | `#102A43` |
| Body Text | `--rp-admin-body` | `#334155` |
| Secondary Text | `--rp-admin-muted` | `#64748B` |
| Soft Border | `--rp-admin-border` | `#E2E8F0` |
| Primary CTA | `--rp-admin-primary` | `#FFC928` (hover `#F5B800`, dark text `#102A43`) |
| Success | `--rp-admin-success` | `#047857` (bg `#ECFDF5`) |
| Warning | `--rp-admin-warning` | `#B45309` (bg `#FFFBEB`) |
| Error | `--rp-admin-error` | `#DC2626` (bg `#FEF2F2`) |
| Info | `--rp-admin-info` | `#1D4ED8` (bg `#EFF6FF`) |

## 2. Typography
- **Headings:** `Plus Jakarta Sans` (Page title 28–30px/700, Secondary 24–28px/700, Section 18–20px/600–700, Card 16–18px/600, Stats 28–32px/700 tabular-nums).
- **Body / UI:** `Inter` (Sidebar 14px/500–600, Table 14px/400–500, Labels 14px/500–600, Inputs 15–16px, Supporting 13–14px).

## 3. Responsive Shell & Breakpoints
- **< 1024px (`< lg`):** Sidebar hidden; hamburger trigger opens accessible overlay mobile drawer (`Escape` close, scroll lock, focus management). Prevents `803px` tablet compression.
- **1024px–1279px (`lg`):** Collapsible sidebar (`72px` collapsed rail or `248px` expanded), persisted in `localStorage`.
- **>= 1280px (`xl`):** Expanded `248px` sidebar by default with manual collapse toggle.
- **Top Header:** Sticky white header (`64px`), sidebar toggle, breadcrumbs, `Ctrl/Cmd+K` command launcher, `View Website`, attention indicator, and profile menu.
