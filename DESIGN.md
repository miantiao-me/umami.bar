# Umami Dashboard Design

Use the Linear Precision layout in a 380 DIP solid flyout. The 50 DIP toolbar pairs the product mark with four keyboard-accessible period segments and 30 DIP actions. A 16 DIP inset frames the primary count, comparison and live status. Plot the actual hourly or daily buckets against a time axis and dashed grid. Reserve the chart and headline slots during loading.

Use [Umami’s primary chart blue](https://github.com/umami-software/umami/blob/master/src/lib/constants.ts) for the chart and product mark (light `#2680eb`, dark `#5ca7ff`). Keep the canvas neutral, with a one-pixel divider and 6 DIP corners on interactive rows. Re-evaluate colors when the system appearance changes.

Show website names, live counts, area trends, visitors and changes in aligned 38 DIP rows. Keep the selected website by ID when sorting. Enter or the footer opens its details. Suppress incomplete totals and preserve successful sites, their details and the retry action.

Use the product accent for keyboard focus, input carets, selections and enabled switches. A 34 × 20 DIP switch moves its 14 DIP thumb between two fixed positions. Settings use 26 DIP segments and 30 DIP fields and actions. Keep native keyboard handling, accessible names and error associations. Hover, press and disabled states preserve control geometry. Use a checked option in the website order popup and mirror it in Settings.

Square widgets stack the headline, trend and live count. Wide widgets place the trend beside the headline. Windows uses the wide layout for small cards and the square layout for medium cards. Large cards add metric comparisons and up to three ranked rows. Keep the original time buckets across all families.

Umami monitors website traffic and live visitors from [Umami Cloud](https://cloud.umami.is/) or a self-hosted [Umami](https://umami.is/) v2 instance directly in Metrix.Bar.

## Capabilities

- **Menu bar / tray**: Displays total live visitors across visible websites beside the monochrome Umami mark, with optional rich `tray.content` combining the count and a 24-hour visitor sparkline, plus quick actions to open the panel or refresh. Never shows zero when a load has failed or is still unconfigured.
- **Panel overview & site details**: Switch across `24H`, `7D`, `30D`, and `90D` ranges (`Cmd/Ctrl+1`–`4`, `Cmd/Ctrl+R` to refresh, `Esc` to go back; toolbar settings icon opens dashboard settings while `Cmd/Ctrl+,` remains reserved for host dashboard inputs) with per-range caching and two-column layout in wide window / fullscreen mode. View combined totals and sparklines across visible websites, sort by most visitors or drag to reorder in your own order, hide/show individual websites, and drill into per-site metrics (visitors, visits, views, views per visit, bounce rate, visit duration), interactive visitors/views bar chart, and top pages, referrers, and countries.
- **Umami Cloud & self-hosted auth**: Supports API keys for Umami Cloud and self-hosted instances, as well as self-hosted Umami v2 username/password login with automatic session refresh, deduplicated 401 retries, and team website loading. Redacts credentials and never echoes raw error bodies into the UI.
- **Live visitor alerts & Notch spike activity**: Periodically polls active visitors every 60 seconds and triggers a silent notification and/or Notch spike activity pill (with optional auto-expand via `notch.setState`, hidden on Linux) once when the combined live count across all visible websites exceeds a user-defined threshold, re-arming only after a complete, valid batch drops back to or below the threshold. Clicking the notification or spike banner opens the panel.
- **System widgets & Notch**: Small, medium, and large widgets reuse the panel's selected period, aggregated totals (without fabricating missing totals), trend chart, live visitor count, and multi-site ranking. Notch uses fixed dark-surface high-contrast colors, provides compact, minimal, and expanded views with live visitors, headline metrics, and trend chart, and is omitted on Linux.
- **Localization**: Follows `app.locale` (with `navigator.languages` fallback) in English, Simplified Chinese, Traditional Chinese, Japanese, and Korean.
