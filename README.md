English | [简体中文](README.zh-CN.md)

# Umami for Metrix.Bar

Monitor website traffic, real-time online visitors, and top pages from [Umami Cloud](https://cloud.umami.is/) or your self-hosted [Umami](https://umami.is/) v2 instance right from [Metrix.Bar](https://metrix.bar/).

|                                                                                                                     Panel                                                                                                                     |                                                                                                                     Widget (Large)                                                                                                                     |                      Notch                      |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/overview-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/overview-light.webp" /><img alt="Umami panel" src="docs/overview-light.webp" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/widget-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/widget-light.webp" /><img alt="Umami large desktop widget" src="docs/widget-light.webp" /></picture> | <img alt="Umami notch" src="docs/notch.webp" /> |

## What You Can Do

- **Keep live visitors in your menu bar and Notch**: See real-time online visitors across your visible websites at a glance in the menu bar (with an optional 24-hour trend sparkline) and screen notch (macOS/Windows; hidden on Linux), or hover to expand for headline metrics and trends.
- **Track multiple websites and organize your view**: View combined visitors, views, and trend sparklines across `24H`, `7D`, `30D`, and `90D` (`Cmd/Ctrl+1`–`4`), toggle website visibility, sort by most visitors, or drag websites into your own order. Pop out to a wide window or fullscreen for a two-column overview and detail layout.
- **Inspect per-site metrics and breakdowns**: Open any website to view visitors, visits, views, views per visit, bounce rate, and visit duration with period-over-period deltas, an interactive visitors/views bar chart, and top pages, referrers, and countries, or jump straight to Umami in your browser.
- **Get silent live-visitor alerts and Notch spike pills**: Set a visitor threshold in dashboard settings (from the toolbar settings button) to receive a silent notification and optional Notch traffic-spike activity pill (with optional auto-expand) when live traffic spikes above your threshold, and click to jump straight to the overview or spiking site.
- **Pin desktop widgets**: Add small, medium, or large widgets on macOS, Windows, or Linux showing aggregated metrics, live visitors, trends, and top websites.

## Install & Connect

1. Requires **Metrix.Bar 0.4.7+**. Download [umami.bar](dist/umami.bar?raw=1) and import it into [Metrix.Bar](https://metrix.bar/).
2. Open the dashboard settings in Metrix.Bar and enter:
   - **Umami Cloud**: Keep **API Endpoint** as `https://api.umami.is` and paste an **API Key** created in **Account → API keys** at `cloud.umami.is`.
   - **Self-hosted Umami v2**: Set **API Endpoint** to your instance URL (for example `https://umami.example.com`) and provide either an **API Key** or your **Username** and **Password**.

## Settings

| Setting          | Default                | What it controls                                                       |
| ---------------- | ---------------------- | ---------------------------------------------------------------------- |
| **API Endpoint** | `https://api.umami.is` | Umami Cloud API URL or your self-hosted Umami instance URL             |
| **API Key**      | _Optional_             | API key stored in OS Keychain; takes priority over username & password |
| **Username**     | _Optional_             | Self-hosted Umami v2 username (used when no API key is set)            |
| **Password**     | _Optional_             | Self-hosted Umami v2 password stored in OS Keychain                    |

## Privacy & Permissions

- **Credentials stay local**: Your API key and password are kept in your OS Keychain, sent only to your configured Umami endpoint, and never shown in error messages or UI text.
- **Network access**: Connects only to your configured **API Endpoint** (or `https://api.umami.is` for Umami Cloud) and loads version-pinned runtime libraries from `https://esm.sh`.
- **Notifications & external links**: Sends optional silent desktop notifications when live visitors exceed your threshold, and opens website URLs in your browser when you click **Open in Umami**.

## License

[Apache-2.0](LICENSE).
