[English](README.md) | 简体中文

# Umami 看板（Metrix.Bar）

在 [Metrix.Bar](https://metrix.bar/) 菜单栏、刘海屏（Notch）与桌面小组件中随时监控 [Umami Cloud](https://cloud.umami.is/) 或自托管 [Umami](https://umami.is/) v2 的网站流量与实时在线访客。

|                                                                                                                         看板                                                                                                                          |                                                                                                                        大号小组件                                                                                                                         |                       刘海                        |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/overview-zh-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/overview-zh-light.webp" /><img alt="Umami 看板" src="docs/overview-zh-light.webp" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/widget-zh-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/widget-zh-light.webp" /><img alt="Umami 大号桌面小组件" src="docs/widget-zh-light.webp" /></picture> | <img alt="Umami 刘海" src="docs/notch-zh.webp" /> |

## 可以帮你做什么

- **菜单栏与刘海屏常驻实时在线人数**：在菜单栏和刘海屏（支持紧凑、极简与展开视图）中一眼掌握可见网站的实时在线访客数，右键快速打开面板或刷新。
- **多站点汇总与自由排序**：在 `24H`、`7D`、`30D`、`90D` 之间快速切换（`Cmd/Ctrl+1`–`4`），查看所有可见站点的访客总数、浏览量与趋势图，按访客数排序或拖动调整你的专属顺序，并自由控制站点显隐。
- **深入单站指标与来源明细**：点开任意网站即可查看访客、访问、浏览量、每次访问浏览量、跳出率、访问时长及环比变化、交互式柱状图，以及热门页面、引荐来源与国家/地区，并支持一键在浏览器中打开 Umami 页面。
- **实时访客阈值静默提醒**：在看板设置（`Cmd/Ctrl+,`）中开启实时访客提醒并设置阈值，可见网站在线总人数超过阈值时静默通知一次，回落至阈值或以下后再次超过才重新提醒；点击通知直接打开概览面板。
- **桌面小组件**：在 macOS、Windows 与 Linux 上添加小、中、大尺寸系统小组件，直接复用面板的汇总指标、趋势图、在线人数与站点排行。

## 安装与连接

1. 需要 **Metrix.Bar 0.3.0+**。下载 [umami.bar](dist/umami.bar?raw=1) 并导入 [Metrix.Bar](https://metrix.bar/)。
2. 打开 Metrix.Bar 中的看板设置并填写：
   - **Umami Cloud**：保持 **API 端点** 为 `https://api.umami.is`，并在 `cloud.umami.is` 的 **Account → API keys** 生成并填入 **API 密钥**。
   - **自托管 Umami v2**：将 **API 端点** 设为实例源地址（例如 `https://umami.example.com`），填写 **API 密钥**，或填写 **用户名** 和 **密码**。

## 设置项

| 设置项       | 默认值                 | 说明                                            |
| ------------ | ---------------------- | ----------------------------------------------- |
| **API 端点** | `https://api.umami.is` | Umami Cloud API 地址或自托管 Umami 实例源地址   |
| **API 密钥** | _可选_                 | 保存在系统钥匙串，优先于用户名和密码            |
| **用户名**   | _可选_                 | 自托管 Umami v2 用户名（未设置 API 密钥时必填） |
| **密码**     | _可选_                 | 自托管 Umami v2 账号密码，保存在系统钥匙串      |

## 隐私与权限

- **凭据仅存本地**：API 密钥与账号密码安全保存在系统钥匙串中，仅发送给已配置的 Umami 端点，不会在界面或错误文案中泄露。
- **网络范围**：仅连接你配置的 `API 端点`、`https://api.umami.is`、`https://umami.is` 与 `https://esm.sh`（供 Metrix.Bar 缓存运行时依赖）。
- **通知与浏览器打开**：仅在你主动开启阈值提醒时发送本地静默通知；点击 **在 Umami 中打开** 时通过系统浏览器打开对应站点页面。

## 开发

```sh
pnpm install
pnpm check
pnpm test
pnpm build
```

构建产物输出至 `dist/umami.bar`。

## 许可证

[Apache-2.0](LICENSE)。
