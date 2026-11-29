# Umami Dashboard Design

Umami monitors website traffic and live visitors from [Umami Cloud](https://cloud.umami.is/) or a self-hosted [Umami](https://umami.is/) v2 instance directly in Metrix.Bar.

## Capabilities

- **Menu bar / tray**: Displays total live visitors across visible websites beside the monochrome Umami mark, with quick actions to open the panel or refresh. Never shows zero when a load has failed or is still unconfigured.
- **Panel overview & site details**: Switch across `24H`, `7D`, `30D`, and `90D` ranges (`Cmd/Ctrl+1`–`4`, `Cmd/Ctrl+R` to refresh, `Cmd/Ctrl+,` for settings, `Esc` to go back) with per-range caching. View combined totals and sparklines across visible websites, sort by most visitors or drag to reorder in your own order, hide/show individual websites, and drill into per-site metrics (visitors, visits, views, views per visit, bounce rate, visit duration), interactive visitors/views bar chart, and top pages, referrers, and countries.
- **Umami Cloud & self-hosted auth**: Supports API keys for Umami Cloud and self-hosted instances, as well as self-hosted Umami v2 username/password login with automatic session refresh, deduplicated 401 retries, and team website loading. Redacts credentials and never echoes raw error bodies into the UI.
- **Live visitor alerts**: Periodically polls active visitors every 60 seconds and sends a silent notification once when the combined live count across all visible websites exceeds a user-defined threshold, re-arming only after a complete, valid batch drops back to or below the threshold. Clicking the notification opens the overview panel.
- **System widgets & Notch**: Small, medium, and large widgets reuse the panel's selected period, aggregated totals (without fabricating missing totals), trend chart, live visitor count, and multi-site ranking. Notch provides compact, minimal, and expanded views with live visitors, headline metrics, and trend chart.
- **Localization**: Follows `app.locale` (with `navigator.languages` fallback) in English, Simplified Chinese, Traditional Chinese, Japanese, and Korean.
