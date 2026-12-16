import assert from "node:assert/strict";
import { afterAll, beforeEach, test, vi } from "vite-plus/test";
import type { TreeNode } from "../src/bridge.ts";
import { bucketize, count, pathLabel, percent, SPANS, spanWindow } from "../src/format.ts";
import { event, render, scheduled } from "../src/index.ts";
import {
  activeSpike,
  dashboardURL,
  loadedAt,
  notifyDraft,
  notifyError,
  openExternalURL,
  patchCfg,
  refresh,
  refreshActive,
} from "../src/state.ts";

const mediaState = vi.hoisted(() => {
  const darkQuery = Object.assign(new EventTarget(), { matches: false });
  const motionQuery = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (q: string) =>
    q.includes("reduced-motion") ? motionQuery : darkQuery,
  );
  return { darkQuery, motionQuery };
});
const media = mediaState.darkQuery;

function collectText(node: TreeNode | string | null | undefined): string {
  if (!node) return "";
  if (typeof node === "string") return node;
  return node.children.map((child) => collectText(child)).join(" ");
}

function findNode(
  node: TreeNode | string | null | undefined,
  predicate: (n: TreeNode) => boolean,
): TreeNode | null {
  if (!node || typeof node === "string") return null;
  if (predicate(node)) return node;
  for (const child of node.children) {
    const found = findNode(child, predicate);
    if (found) return found;
  }
  return null;
}

function findNodes(
  node: TreeNode | string | null | undefined,
  predicate: (n: TreeNode) => boolean,
): TreeNode[] {
  const out: TreeNode[] = [];
  const walk = (cur: TreeNode | string | null | undefined): void => {
    if (!cur || typeof cur === "string") return;
    if (predicate(cur)) out.push(cur);
    for (const child of cur.children) walk(child);
  };
  walk(node);
  return out;
}

interface NoticeRecord {
  title: string;
  options: NotificationOptions | undefined;
}

interface HostOptions {
  apiKey?: string;
  password?: string;
  locale?: string;
  canUseLocale?: boolean;
  navigatorLanguages?: string[];
  platform?: string;
  notchState?: string;
}

const activeIntervals: ReturnType<typeof setInterval>[] = [];
const realSetInterval = globalThis.setInterval;

function setupHost(options: HostOptions = {}) {
  const storage = new Map<string, string>();
  const notices: NoticeRecord[] = [];
  const invalidate = vi.fn<() => void>();
  const openURL = vi.fn<(url: string) => void>();
  const togglePanel = vi.fn<() => void>();
  const panelOpen = vi.fn<() => Promise<{ open: boolean }>>(async () => ({ open: true }));
  const system = vi.fn<() => Promise<string>>(async () => options.locale ?? "en-US");
  const canUseLocale = options.canUseLocale ?? true;
  let notchState = options.notchState ?? "compact";

  vi.stubGlobal("setInterval", ((...args: Parameters<typeof setInterval>) => {
    const id = realSetInterval(...args);
    activeIntervals.push(id);
    return id;
  }) as typeof setInterval);

  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  });

  vi.stubGlobal("navigator", {
    languages: options.navigatorLanguages ?? ["en-US"],
    language: (options.navigatorLanguages ?? ["en-US"])[0],
  });

  class FakeNotification {
    constructor(title: string, opts?: NotificationOptions) {
      notices.push({ title, options: opts });
    }
  }
  vi.stubGlobal("Notification", FakeNotification);

  vi.stubGlobal("$metrix", {
    platform: options.platform ?? "darwin",
    timeZone: "UTC",
    panel: { open: panelOpen },
    secret: (name: string) => {
      if (name === "apiKey") return options.apiKey ?? "";
      if (name === "password") return options.password ?? "";
      return "";
    },
    invalidate,
    openURL,
    togglePanel,
    outputs: () => ({ notch: notchState }),
    caniuse: async (cap: string) => cap === "app.locale" && canUseLocale,
    system,
  });

  return {
    storage,
    notices,
    invalidate,
    openURL,
    togglePanel,
    panelOpen,
    system,
    setNotchState: (next: string) => {
      notchState = next;
    },
  };
}

function getShortcuts(panel: TreeNode): Record<string, () => void> {
  return (panel.props.shortcuts ?? {}) as Record<string, () => void>;
}

function openSettingsView(panel: TreeNode): void {
  const btn = findNode(panel, (n) => n.key === "settings");
  assert.ok(btn && typeof btn.props.onClick === "function", "expected settings button");
  (btn.props.onClick as () => void)();
}

function assertCleanUiContract(view: {
  panel: TreeNode;
  notch?: {
    compact?: { leading?: TreeNode; trailing?: TreeNode | null };
    minimal?: TreeNode;
    expanded?: TreeNode;
  };
  tray?: { content?: TreeNode };
  widget?: Record<string, TreeNode>;
}): void {
  const forbiddenTypes = new Set(["Button", "PrimaryButton", "Select", "Switch", "Divider"]);
  const checkNode = (node: TreeNode, surface: string): void => {
    if (surface === "panel" || surface === "notch") {
      assert.equal(
        forbiddenTypes.has(node.type),
        false,
        `${surface} must not render bare native ${node.type}`,
      );
    }
    if (node.props.shortcuts && typeof node.props.shortcuts === "object") {
      for (const shortcut of Object.keys(node.props.shortcuts as Record<string, unknown>)) {
        assert.notEqual(
          shortcut.toLowerCase().replaceAll(" ", ""),
          "cmdorctrl+,",
          "must not bind host CmdOrCtrl+, shortcut",
        );
      }
    }
    if (node.type === "Chart") {
      assert.ok(
        typeof node.props.label === "string" && node.props.label.trim().length > 0,
        `${surface} Chart must have a non-empty accessible label`,
      );
    }
    if (node.props.disabled) {
      assert.equal(node.props.hover, undefined, `${surface} disabled node must not define hover`);
      assert.equal(
        node.props.pressed,
        undefined,
        `${surface} disabled node must not define pressed`,
      );
    }
    if (node.type === "SwitchBase") {
      assert.equal(
        node.props.tooltip,
        undefined,
        `${surface} SwitchBase should not duplicate row label as tooltip`,
      );
    }
    if (node.type === "ButtonBase") {
      const tip = typeof node.props.tooltip === "string" ? node.props.tooltip.trim() : "";
      const visibleText = collectText(node).trim();
      if (tip && visibleText) {
        assert.notEqual(tip, visibleText, `${surface} ButtonBase tooltip duplicates visible text`);
      }
    }
    if (node.type === "Text" && typeof node.props.tooltip === "string") {
      const visibleText = collectText(node).trim();
      if (visibleText && visibleText.length <= 25) {
        assert.notEqual(
          node.props.tooltip.trim(),
          visibleText,
          `${surface} Text tooltip duplicates short visible text: ${visibleText}`,
        );
      }
    }
    for (const child of node.children) {
      if (typeof child !== "string") checkNode(child, surface);
    }
  };

  checkNode(view.panel, "panel");
  if (view.notch?.expanded) checkNode(view.notch.expanded, "notch");
  if (view.tray?.content) checkNode(view.tray.content, "tray");

  if (view.widget) {
    const assertNoCallbacks = (node: TreeNode): void => {
      for (const [k, v] of Object.entries(node.props)) {
        assert.notEqual(
          typeof v,
          "function",
          `widget node ${node.type} must not have callback ${k}`,
        );
      }
      if (node.type === "Chart") {
        assert.ok(
          typeof node.props.label === "string" && node.props.label.trim().length > 0,
          "widget Chart must have a non-empty label",
        );
      }
      for (const child of node.children) {
        if (typeof child !== "string") assertNoCallbacks(child);
      }
    };
    for (const w of Object.values(view.widget)) assertNoCallbacks(w);
  }
}

beforeEach(async () => {
  await event("lifecycle", { type: "stop" });
  mediaState.darkQuery.matches = false;
  mediaState.motionQuery.matches = false;
  setupHost();
  patchCfg({
    range: 0,
    hidden: [],
    order: [],
    customOrder: false,
    notifyEnabled: false,
    notifyThreshold: 100,
    trayStyle: "sparkline",
    notchSpikeAlert: true,
    notchSpikeExpand: false,
  });
  notifyDraft.value = "100";
  notifyError.value = "";
  await event("lifecycle", { type: "start" });
  render({ inputs: {} });
});

afterAll(() => {
  for (const id of activeIntervals) clearInterval(id);
  activeIntervals.length = 0;
});

test("renders connect state, follows app.locale, and rejects password auth on Umami Cloud", async () => {
  const host = setupHost({ locale: "zh-Hans" });
  await event("lifecycle", { type: "start" });
  const zhView = render({ inputs: { baseURL: "https://api.umami.is" } });
  assert.match(collectText(zhView.panel), /连接 Umami/);
  assert.equal(zhView.tray.title, "");
  assert.ok(
    findNode(zhView.panel, (n) => n.type === "Icon" && typeof n.props.svg === "string"),
    "expected inline brand SVG mark on connect page",
  );

  // Dynamic locale switch updates UI strings without module-level frozen tr().
  host.system.mockResolvedValue("ja");
  await event("lifecycle", { type: "start" });
  const jaView = render({ inputs: { baseURL: "https://api.umami.is" } });
  assert.match(collectText(jaView.panel), /Umami に接続/);

  host.system.mockResolvedValue("en-US");
  await event("lifecycle", { type: "start" });
  const enView = render({ inputs: { baseURL: "https://api.umami.is" } });
  assert.match(collectText(enView.panel), /Connect to Umami/);

  // Umami Cloud with username/password (no API key) fails locally with zero network requests.
  const fetchSpy = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchSpy);
  setupHost({ password: "cloud-password", locale: "en-US" });
  await event("lifecycle", { type: "start" });
  const cloudEnv = { inputs: { baseURL: "https://cloud.umami.is", username: "admin" } };
  await scheduled(cloudEnv);
  const cloudView = render(cloudEnv);
  assert.equal(fetchSpy.mock.calls.length, 0);
  assert.match(collectText(cloudView.panel), /Umami Cloud requires an API key\./);
  assert.equal(cloudView.tray.title, "");
  assert.equal(cloudView.tray.error, "Umami Cloud requires an API key.");
});

test("loads multi-site overview, detail breakdowns, range cache, and Iconify panel icons with API key", async () => {
  const host = setupHost({ apiKey: "test-api-key" });
  const nowHour = new Date().toISOString().slice(0, 13).replace("T", " ") + ":00:00";
  let websiteCalls = 0;

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("Authorization"), "Bearer test-api-key");
      assert.equal(headers.get("x-umami-api-key"), "test-api-key");

      if (url.pathname === "/api/websites") {
        websiteCalls++;
        return new Response(
          JSON.stringify({
            count: 2,
            data: [
              { id: "site-a", name: "Blog", domain: "blog.example.com" },
              { id: "site-b", name: "Docs", domain: "docs.example.com" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/stats")) {
        const isA = url.pathname.includes("/site-a/");
        return new Response(
          JSON.stringify({
            pageviews: { value: isA ? 1200 : 600, prev: 1000 },
            visitors: { value: isA ? 300 : 150, prev: 250 },
            visits: { value: isA ? 400 : 200, prev: 320 },
            bounces: { value: 120, prev: 96 },
            totaltime: { value: 80000, prev: 64000 },
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/active")) {
        return new Response(JSON.stringify({ visitors: 7 }), { status: 200 });
      }
      if (url.pathname.endsWith("/pageviews")) {
        return new Response(
          JSON.stringify({
            pageviews: [{ x: nowHour, y: 20 }],
            sessions: [{ x: nowHour, y: 6 }],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/metrics")) {
        const kind = url.searchParams.get("type");
        // Verify Umami 2 fallback from path -> url on HTTP 400.
        if (kind === "path") {
          return new Response(JSON.stringify({ error: "invalid type" }), { status: 400 });
        }
        if (kind === "url") {
          return new Response(JSON.stringify([{ x: "/hello", y: 42 }]), { status: 200 });
        }
        if (kind === "referrer") {
          return new Response(
            JSON.stringify([
              { x: "", y: 25 },
              { x: "www.github.com", y: 12 },
            ]),
            { status: 200 },
          );
        }
        if (kind === "country") {
          return new Response(JSON.stringify([{ x: "US", y: 30 }]), { status: 200 });
        }
      }
      throw new Error(`unexpected request: ${url}`);
    }),
  );

  const env = { inputs: { baseURL: "https://umami.example.com" } };
  await scheduled(env);
  let view = render(env);

  assert.equal(view.tray.title, "14");
  assert.equal(view.tray.iconTemplate, true);
  assert.equal(view.tray.menu[0].label, "Open Umami");
  assert.equal(view.tray.menu[1].label, "Refresh");

  const listText = collectText(view.panel);
  assert.match(listText, /Blog/);
  assert.match(listText, /Docs/);
  assert.match(listText, /450/);
  assert.match(listText, /14 online/);

  const firstRow = findNode(view.panel, (n) => n.type === "Row" && n.props.label === "Blog");
  assert.match(collectText(firstRow), /300/);
  assert.match(collectText(firstRow), /20%/);
  const colors = new Set<string>();
  for (const dark of [true, false]) {
    media.matches = dark;
    media.dispatchEvent(new Event("change"));
    await Promise.resolve();
    const themed = render(env);
    const chart = findNode(themed.panel, (n) => n.type === "Chart");
    assert.equal(themed.panel.props.theme, dark ? "vantablack" : "white");
    assert.ok(chart);
    const accent = (chart.props.series as { color: string }[]).at(-1)!.color;
    colors.add(accent);
    assert.match(accent ?? "", /^#[0-9a-f]{6}$/i);
    const mark = findNode(themed.panel, (n) => n.type === "Icon" && !!n.props.svg);
    assert.equal(mark?.props.textColor, accent);
    for (const widget of Object.values(themed.widget)) {
      const trend = findNode(widget, (n) => n.type === "Chart");
      assert.ok(trend);
      assert.equal(trend.props.type, "area");
      const series = (trend.props.series as { points: number[]; color: string }[])[0];
      assert.equal(series.points.length, 24);
      if (series.points.some((value) => value > 0)) assert.equal(series.color, accent);
    }
  }
  assert.equal(colors.size, 2);
  const overview = findNode(view.panel, (n) => n.type === "Chart");
  assert.equal(overview?.props.xKind, "time");
  assert.equal(overview?.props.hover, true);
  assert.deepEqual(overview?.props.axes, { x: true, y: false });
  const websiteList = findNode(
    view.panel,
    (n) => n.type === "List" && n.props.label === "Websites",
  );
  assert.ok(websiteList && typeof websiteList.props.onChange === "function");
  (websiteList.props.onChange as (index: number) => void)(1);
  await Promise.resolve();
  const updated = render(env).panel;
  assert.equal(findNode(updated, (n) => n.type === "List")?.props.value, 1);
  assert.ok(findNode(updated, (n) => n.props.label === "View details"));
  assert.match(collectText(updated), /docs\./i);

  // Panel actions use Iconify `ri:*` icons instead of inline SVG paths.
  assert.ok(findNode(view.panel, (n) => n.type === "Icon" && n.props.name === "ri:refresh-line"));
  assert.ok(
    findNode(view.panel, (n) => n.type === "Icon" && n.props.name === "ri:settings-3-line"),
  );
  assert.ok(findNode(view.panel, (n) => n.type === "Icon" && n.props.name === "ri:arrow-up-line"));

  // Switch range to 7D without re-enumerating websites.
  const seg = findNode(view.panel, (n) => n.type === "SegmentedBase" && n.props.label === "Range");
  assert.ok(seg && typeof seg.props.onChange === "function");
  (seg.props.onChange as (v: number) => void)(1);
  await vi.waitFor(() => {
    const cur = render(env);
    const busy = findNode(cur.panel, (n) => n.type === "Icon" && n.props.keyframes != null);
    assert.equal(busy, null);
  });
  assert.equal(websiteCalls, 1);

  // Open site detail page and verify metrics, chart, breakdowns, and Open in Umami.
  view = render(env);
  const blogRow = findNode(view.panel, (n) => n.type === "Row" && n.props.label === "Blog");
  assert.ok(blogRow && typeof blogRow.props.onClick === "function");
  (blogRow.props.onClick as () => void)();

  await vi.waitFor(() => {
    const cur = render(env);
    assert.match(collectText(cur.panel), /\/hello/);
  });

  view = render(env);
  const detailText = collectText(view.panel);
  assert.match(detailText, /Bounce rate/);
  assert.match(detailText, /Visit duration/);
  assert.match(detailText, /Direct/);
  assert.match(detailText, /github\.com/);
  assert.match(detailText, /United States/);
  assert.ok(
    findNode(view.panel, (n) => n.type === "Icon" && n.props.name === "ri:arrow-left-s-line"),
  );
  assert.ok(
    findNode(view.panel, (n) => n.type === "Icon" && n.props.name === "ri:arrow-right-up-line"),
  );

  const detailChart = findNode(
    view.panel,
    (n) => n.type === "Chart" && n.props.type === "bar" && n.props.hover === true,
  );
  assert.ok(detailChart, "expected hoverable detail bar chart");

  const openBtn = findNode(view.panel, (n) => n.props.label === "Open in Umami");
  assert.ok(openBtn && typeof openBtn.props.onClick === "function");
  (openBtn.props.onClick as () => void)();
  assert.deepEqual(host.openURL.mock.calls, [["https://umami.example.com/websites/site-a"]]);

  // Escape returns to overview.
  getShortcuts(view.panel).Escape();
  view = render(env);
  assert.doesNotMatch(collectText(view.panel), /Bounce rate/);
  assert.match(collectText(view.panel), /Websites/);
});

test("supports self-hosted login, deduplicated 401 session refresh, and team websites", async () => {
  setupHost({ password: "private-password" });
  let logins = 0;
  let expireFirst = false;

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);

      if (url.pathname === "/api/auth/login") {
        assert.equal(init?.method, "POST");
        const body = JSON.parse(typeof init?.body === "string" ? init.body : "") as Record<
          string,
          string
        >;
        assert.deepEqual(body, { username: "admin", password: "private-password" });
        logins++;
        return new Response(
          JSON.stringify({ token: `session-${logins}`, user: { id: "user-1" } }),
          { status: 200 },
        );
      }

      assert.equal(headers.get("x-umami-api-key"), null);
      const auth = headers.get("Authorization");
      if (auth === "Bearer session-1" && expireFirst) {
        return new Response(JSON.stringify({ error: "expired" }), { status: 401 });
      }
      assert.equal(auth, `Bearer session-${logins}`);

      if (url.pathname === "/api/websites") {
        if (logins === 1) expireFirst = true;
        return new Response(
          JSON.stringify({
            count: 1,
            data: [{ id: "p-1", name: "Personal", domain: "p.example" }],
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/users/user-1/teams") {
        return new Response(JSON.stringify({ count: 1, data: [{ id: "team-1" }] }), {
          status: 200,
        });
      }
      if (url.pathname === "/api/teams/team-1/websites") {
        return new Response(
          JSON.stringify({
            count: 2,
            data: [
              { id: "t-1", name: "Team Site", domain: "team.example" },
              { id: "t-1", name: "Team Site", domain: "team.example" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/stats")) {
        return new Response(
          JSON.stringify({
            visitors: { value: 40, prev: 20 },
            pageviews: { value: 90, prev: 50 },
            visits: { value: 50, prev: 25 },
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/active")) {
        return new Response(JSON.stringify({ visitors: 3 }), { status: 200 });
      }
      if (url.pathname.endsWith("/pageviews")) {
        return new Response(JSON.stringify({ pageviews: [], sessions: [] }), { status: 200 });
      }
      throw new Error(`unexpected URL: ${url}`);
    }),
  );

  const env = { inputs: { baseURL: "https://self.example.com", username: "admin" } };
  await scheduled(env);
  const view = render(env);

  // Initial login + single deduplicated refresh after 401 expiry.
  assert.equal(logins, 2);
  assert.equal(view.tray.title, "6");
  const rows = findNodes(view.panel, (n) => n.type === "Row" && n.props.label === "Team Site");
  assert.equal(rows.length, 1);
  assert.match(collectText(view.panel), /Personal/);

  // Changing username clears previous account state.
  const otherView = render({
    inputs: { baseURL: "https://self.example.com", username: "other-user" },
  });
  assert.doesNotMatch(collectText(otherView.panel), /Team Site/);
});

test("supports hiding websites, custom ordering, and drag reorder preserving hidden slots", async () => {
  const host = setupHost({ apiKey: "order-key" });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/websites") {
        return new Response(
          JSON.stringify({
            count: 3,
            data: [
              { id: "a", name: "Alpha", domain: "a.example" },
              { id: "b", name: "Beta", domain: "b.example" },
              { id: "c", name: "Gamma", domain: "c.example" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/stats")) {
        const v = url.pathname.includes("/a/") ? 500 : url.pathname.includes("/b/") ? 300 : 100;
        return new Response(
          JSON.stringify({
            visitors: { value: v, prev: 10 },
            pageviews: { value: v * 2, prev: 20 },
            visits: { value: v, prev: 10 },
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/active")) {
        const v = url.pathname.includes("/a/") ? 5 : url.pathname.includes("/b/") ? 4 : 2;
        return new Response(JSON.stringify({ visitors: v }), { status: 200 });
      }
      if (url.pathname.endsWith("/pageviews")) {
        return new Response(JSON.stringify({ pageviews: [], sessions: [] }), { status: 200 });
      }
      throw new Error(`unexpected URL: ${url}`);
    }),
  );

  const env = { inputs: { baseURL: "https://umami.example.com" } };
  await scheduled(env);
  let view = render(env);
  assert.equal(view.tray.title, "11");

  // Open settings and hide Beta.
  openSettingsView(view.panel);
  view = render(env);
  assert.ok(findNode(view.panel, (n) => n.type === "Icon" && n.props.name === "ri:draggable"));
  const betaSwitch = findNode(
    view.panel,
    (n) => n.type === "SwitchBase" && n.props.label === "Show Beta",
  );
  assert.ok(betaSwitch && typeof betaSwitch.props.onChange === "function");
  (betaSwitch.props.onChange as (v: boolean) => void)(false);

  // Back to overview: Beta is hidden, live total excludes Beta (5 + 2 = 7).
  getShortcuts(view.panel).Escape();
  view = render(env);
  assert.equal(view.tray.title, "7");
  assert.doesNotMatch(collectText(view.panel), /Beta/);

  // Reorder visible [Alpha, Gamma] -> [Gamma, Alpha]; Beta stays at index 1 in stored order.
  const list = findNode(view.panel, (n) => n.type === "List" && n.props.label === "Websites");
  assert.ok(list && typeof list.props.onReorder === "function");
  (list.props.onReorder as (rows: number[], to: number) => void)([0], 2);

  view = render(env);
  const reorderedList = findNode(
    view.panel,
    (n) => n.type === "List" && n.props.label === "Websites",
  );
  const visibleKeys = reorderedList?.children.map((ch) => (typeof ch === "string" ? "" : ch.key));
  assert.deepEqual(visibleKeys, ["c", "a"]);

  const saved = JSON.parse(host.storage.get("umami.cfg") ?? "{}") as {
    order: string[];
    customOrder: boolean;
    hidden: string[];
  };
  assert.equal(saved.customOrder, true);
  assert.deepEqual(saved.hidden, ["b"]);
  assert.deepEqual(saved.order, ["c", "b", "a"]);
  const order = findNode(view.panel, (n) => n.key === "order");
  assert.equal(order?.props.value, "custom");
  (order.props.onChange as (value: string) => void)("visitors");
  openSettingsView(view.panel);
  const mode = findNode(render(env).panel, (n) => n.key === "order-mode");
  assert.equal(mode?.props.value, 0);
  (mode.props.onChange as (index: number) => void)(1);
  (view.panel.props.shortcuts as Record<string, () => void>).Escape();
  assert.equal(findNode(render(env).panel, (n) => n.key === "order")?.props.value, "custom");
});

test("protects widget totals when site stats are missing and renders Notch states", async () => {
  const host = setupHost({ apiKey: "widget-key", notchState: "compact" });
  let failSiteBStats = true;
  const nowHour = new Date().toISOString().slice(0, 13).replace("T", " ") + ":00:00";

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/websites") {
        return new Response(
          JSON.stringify({
            count: 2,
            data: [
              { id: "a", name: "Blog", domain: "blog.example" },
              { id: "b", name: "Docs", domain: "docs.example" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/stats")) {
        if (url.pathname.includes("/b/") && failSiteBStats) {
          return new Response(JSON.stringify({ error: "db down" }), { status: 500 });
        }
        return new Response(
          JSON.stringify({
            visitors: { value: 200, prev: 100 },
            pageviews: { value: 600, prev: 300 },
            visits: { value: 250, prev: 125 },
            bounces: { value: 50, prev: 25 },
            totaltime: { value: 12000, prev: 6000 },
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/active")) {
        return new Response(JSON.stringify({ visitors: 5 }), { status: 200 });
      }
      if (url.pathname.endsWith("/pageviews")) {
        return new Response(
          JSON.stringify({
            pageviews: [{ x: nowHour, y: 20 }],
            sessions: [{ x: nowHour, y: 10 }],
          }),
          { status: 200 },
        );
      }
      throw new Error(`unexpected URL: ${url}`);
    }),
  );

  const env = { inputs: { baseURL: "https://umami.example.com" } };
  await scheduled(env);

  // Missing totals on site B must NOT fabricate aggregated widget numbers.
  let view = render(env);
  assert.match(
    collectText(view.widget.small),
    /Couldn't load statistics\. Open the dashboard to retry\./,
  );
  assert.doesNotMatch(collectText(view.widget.small), /200/);
  assert.match(collectText(view.panel), /Try again/);
  assert.ok(view.notch);
  assert.equal(view.notch.expanded, undefined);
  assert.equal(collectText(view.notch.compact.trailing), "10");
  assert.equal(view.notch.minimal.type, "Icon");
  assert.equal(typeof view.notch.minimal.props.svg, "string");

  // Once all visible sites have complete totals, widget and expanded Notch show aggregated metrics.
  failSiteBStats = false;
  await scheduled(env);
  host.setNotchState("expanded");
  view = render(env);

  assert.match(collectText(view.widget.small), /400/);
  assert.match(collectText(view.widget.large), /blog\.example/);
  assert.match(collectText(view.widget.large), /docs\.example/);
  assert.doesNotMatch(collectText(view.widget.large), /Bounce rate/);

  assert.ok(view.notch?.expanded, "expected expanded notch tree");
  const expandedText = collectText(view.notch.expanded);
  assert.match(expandedText, /2 websites/);
  assert.match(expandedText, /10 online/);
  assert.match(expandedText, /400/);
  assert.ok(findNode(view.notch.expanded, (n) => n.type === "Chart"));
});

test("redacts credentials from authentication and transport error surfaces", async () => {
  setupHost({ password: "super-secret-password" });
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ message: "super-secret-password leaked-token" }), {
          status: 401,
        }),
    ),
  );

  const env = { inputs: { baseURL: "https://self.example.com", username: "admin" } };
  await scheduled(env);
  const view = render(env);
  const serialized = JSON.stringify(view);

  assert.equal(serialized.includes("super-secret-password"), false);
  assert.equal(serialized.includes("leaked-token"), false);
  assert.match(collectText(view.panel), /The username or password was rejected\./);
  assert.equal(view.tray.title, "");
  assert.equal(view.tray.error, "The username or password was rejected.");
});

test("latches silent live-visitor notifications, ignores invalid samples, rearms on drop, and opens panel on click", async () => {
  const host = setupHost({ apiKey: "alert-key" });
  let activeValues: [unknown, unknown] = [50, 51];
  let failSiteA = false;

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/websites") {
        return new Response(
          JSON.stringify({
            count: 2,
            data: [
              { id: "a", name: "Blog", domain: "blog.example" },
              { id: "b", name: "Docs", domain: "docs.example" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/active")) {
        const isA = url.pathname.includes("/a/");
        if (isA && failSiteA) return new Response("{}", { status: 500 });
        const val = isA ? activeValues[0] : activeValues[1];
        return new Response(val === "missing" ? "{}" : JSON.stringify({ visitors: val }), {
          status: 200,
        });
      }
      if (url.pathname.endsWith("/stats")) {
        return new Response(
          JSON.stringify({
            visitors: { value: 100 },
            pageviews: { value: 200 },
            visits: { value: 120 },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ pageviews: [], sessions: [] }), { status: 200 });
    }),
  );

  const env = { inputs: { baseURL: "https://umami.example.com" } };

  // Notifications are off by default.
  await scheduled(env);
  assert.equal(host.notices.length, 0);

  // Open settings, test invalid threshold rejection, then enable notifications with threshold 100.
  let view = render(env);
  openSettingsView(view.panel);
  view = render(env);

  const thresholdInput = findNode(
    view.panel,
    (n) => n.type === "TextInputBase" && n.props.label === "Visitor threshold",
  );
  assert.ok(thresholdInput && typeof thresholdInput.props.onSubmit === "function");
  (thresholdInput.props.onSubmit as (v: string) => void)("-5");
  view = render(env);
  assert.match(collectText(view.panel), /Enter a non-negative whole number\./);

  (thresholdInput.props.onSubmit as (v: string) => void)("100");
  const notifySwitch = findNode(
    view.panel,
    (n) =>
      n.type === "SwitchBase" && n.props.label === "Notify when live visitors exceed the threshold",
  );
  assert.ok(notifySwitch && typeof notifySwitch.props.onChange === "function");
  (notifySwitch.props.onChange as (v: boolean) => void)(true);

  // Equal to threshold (50 + 50 = 100) does not trigger.
  activeValues = [50, 50];
  await scheduled(env);
  assert.equal(host.notices.length, 0);

  // Exceeding threshold (50 + 51 = 101) triggers once with silent tag.
  activeValues = [50, 51];
  await scheduled(env);
  assert.equal(host.notices.length, 1);
  assert.equal(host.notices[0].title, "Umami · 101 online");
  assert.equal(host.notices[0].options?.tag, "live-visitors");
  assert.equal(host.notices[0].options?.silent, true);
  assert.match(String(host.notices[0].options?.body), /Above 100 across 2 visible websites\./);

  // Clicking the notification returns to overview and opens the panel.
  await event("system", { type: "notification.click", id: "1", tag: "live-visitors" });
  assert.equal(host.panelOpen.mock.calls.length, 1);
  assert.match(collectText(render(env).panel), /Websites/);

  // Remaining above threshold stays latched.
  activeValues = [200, 200];
  await scheduled(env);
  assert.equal(host.notices.length, 1);

  // Invalid live count or failed visible site must NOT rearm the latch.
  activeValues = ["missing", 0];
  await scheduled(env);
  assert.equal(render(env).tray.title, "");
  activeValues = [50, 51];
  await scheduled(env);
  assert.equal(host.notices.length, 1);

  failSiteA = true;
  activeValues = [0, 0];
  await scheduled(env);
  failSiteA = false;
  activeValues = [50, 51];
  await scheduled(env);
  assert.equal(host.notices.length, 1);

  // Complete valid drop to threshold (50 + 50 = 100) rearms; next rise notifies again.
  activeValues = [50, 50];
  await scheduled(env);
  assert.equal(host.notices.length, 1);

  activeValues = [50, 51];
  await scheduled(env);
  assert.equal(host.notices.length, 2);

  // Hiding site B lets site A trigger even when hidden site B fails active polling.
  view = render(env);
  openSettingsView(view.panel);
  view = render(env);
  const docsSwitch = findNode(
    view.panel,
    (n) => n.type === "SwitchBase" && n.props.label === "Show Docs",
  );
  assert.ok(docsSwitch && typeof docsSwitch.props.onChange === "function");
  (docsSwitch.props.onChange as (v: boolean) => void)(false);

  activeValues = [101, "missing"];
  await scheduled(env);
  assert.equal(host.notices.length, 3);
  assert.match(String(host.notices[2].options?.body), /Above 100 across 1 visible website\./);
});

test("translates dynamic error messages and range sparkline labels after locale switches, and keeps personal sites on team failure", async () => {
  setupHost({ apiKey: "bad-key", locale: "zh-Hans" });
  await event("lifecycle", { type: "start" });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ error: "nope" }), { status: 401 })),
  );

  const errEnv = { inputs: { baseURL: "https://umami.example.com" } };
  await scheduled(errEnv);
  const errView = render(errEnv);
  assert.match(collectText(errView.panel), /API 密钥被拒绝。/);

  // Team lookup 403 preserves personal websites and surfaces a localized warning.
  setupHost({ password: "secret", locale: "zh-Hans" });
  await event("lifecycle", { type: "start" });
  const nowHour = new Date().toISOString().slice(0, 13).replace("T", " ") + ":00:00";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/auth/login") {
        return new Response(JSON.stringify({ token: "tok", user: { id: "u-1" } }), { status: 200 });
      }
      if (url.pathname === "/api/websites") {
        return new Response(
          JSON.stringify({
            count: 1,
            data: [{ id: "p-1", name: "Personal Blog", domain: "p.dev" }],
          }),
          { status: 200 },
        );
      }
      if (url.pathname === "/api/users/u-1/teams") {
        return new Response("{}", { status: 403 });
      }
      if (url.pathname.endsWith("/stats")) {
        return new Response(
          JSON.stringify({
            visitors: { value: 12 },
            pageviews: { value: 34 },
            visits: { value: 15 },
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith("/active")) {
        return new Response(JSON.stringify({ visitors: 2 }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ pageviews: [{ x: nowHour, y: 5 }], sessions: [{ x: nowHour, y: 2 }] }),
        { status: 200 },
      );
    }),
  );

  const teamEnv = { inputs: { baseURL: "https://self.example.com", username: "admin" } };
  await scheduled(teamEnv);
  const teamView = render(teamEnv);
  const text = collectText(teamView.panel);
  assert.match(text, /Personal Blog/);
  assert.match(text, /无法加载团队网站/);

  // Verify SPANS.long was not frozen at module load time.
  const summaryChart = findNode(
    teamView.panel,
    (n) => n.type === "Chart" && n.props.label === "访客 · 过去 24 小时",
  );
  assert.ok(summaryChart, "expected dynamically translated sparkline range label");
});

test("keeps the tray on 24 hourly points when starting in the 7D range", async () => {
  await event("lifecycle", { type: "stop" });
  setupHost({ apiKey: "test-api-key" });
  const units: string[] = [];
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/websites")
      return Response.json({ count: 1, data: [{ id: "a", name: "Blog", domain: "blog.example" }] });
    if (url.pathname.endsWith("/active")) return Response.json({ visitors: 1 });
    if (url.pathname.endsWith("/stats"))
      return Response.json({
        visitors: { value: 100 },
        pageviews: { value: 200 },
        visits: { value: 120 },
      });
    units.push(url.searchParams.get("unit") ?? "");
    return Response.json({ pageviews: [], sessions: [] });
  });
  const env = { inputs: { baseURL: "https://umami.example.com" } };
  patchCfg({ range: 1 });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });
  await scheduled(env);
  const view = render(env);
  const chart = findNode(view.tray.content, (n) => n.type === "Chart");
  assert.ok(chart);
  const series = chart.props.series as { points: unknown[] }[];
  assert.equal(series[0].points.length, 24);
  assert.deepEqual(units.sort(), ["day", "hour"]);
});

test("opens dashboard inputs from the connection prompt", async () => {
  await event("lifecycle", { type: "stop" });
  setupHost();
  const open = vi.fn<(opts?: { section?: string }) => Promise<void>>(async () => {});
  Object.assign($metrix, { caniuse: async () => true, settings: { open } });
  await event("lifecycle", { type: "start" });
  const panel = render({ inputs: {} }).panel;
  const button = findNode(panel, (n) => n.props.label === "Open Settings");
  assert.ok(button && typeof button.props.onClick === "function");
  button.props.onClick();
  assert.deepEqual(open.mock.calls, [[{ section: "inputs" }]]);
});

test("persists segment choices and links validation to the threshold field", async () => {
  await event("lifecycle", { type: "stop" });
  const host = setupHost({ apiKey: "fixture-key" });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });
  const env = { inputs: { baseURL: "https://analytics.example" } };
  const initialPanel = render(env).panel;
  const shortcuts = initialPanel.props.shortcuts as Record<string, () => void>;
  openSettingsView(initialPanel);
  const control = (key: string) => {
    const node = findNode(render(env).panel, (n) => n.key === key);
    assert.ok(node, key);
    return node.props;
  };
  const styles = ["count", "sparkline"];
  for (const [index, style] of styles.entries()) {
    (control("tray-style").onChange as (index: number) => void)(index);
    await Promise.resolve();
    assert.equal(control("tray-style").value, index);
    const saved = JSON.parse(host.storage.get("umami.cfg") ?? "{}") as { trayStyle: string };
    assert.equal(saved.trayStyle, style);
  }
  (control("notify-enabled").onChange as (enabled: boolean) => void)(true);
  await Promise.resolve();
  assert.equal(control("notify-enabled").value, true);
  assert.equal(control("notify-save").disabled, true);
  (control("notify-threshold").onChange as (value: string) => void)("-1");
  await Promise.resolve();
  assert.equal(control("notify-save").disabled, false);
  (control("notify-save").onClick as () => void)();
  await Promise.resolve();
  const invalid = control("notify-threshold");
  assert.equal(invalid.invalid, true);
  assert.ok(findNode(render(env).panel, (n) => n.key === invalid.errorMessage && !!n.key));
  (invalid.onSubmit as (value: string) => void)("42");
  await Promise.resolve();
  assert.equal(control("notify-threshold").invalid, false);
  assert.equal(control("notify-save").disabled, true);
  shortcuts.Escape();
  await Promise.resolve();
  assert.ok(findNode(render(env).panel, (n) => n.key === "range"));
});

test("keeps extreme counts and changes readable in compact views", () => {
  assert.equal(count(0), "0");
  assert.equal(count(1_200_000_000_000), "1.2T");
  assert.equal(percent(100_000), "10M%");
  assert.equal(percent(0.00001), "<0.1%");
  assert.equal(count(Infinity), "—");
  assert.equal(percent(NaN), "—");
});

test("passes UI contracts, round-trips light/dark/light themes, and isolates fixed dark Notch colors", async () => {
  await event("lifecycle", { type: "stop" });
  const host = setupHost({ apiKey: "contract-key", notchState: "expanded" });
  Object.assign($metrix, { caniuse: async () => true });
  const nowHour = new Date().toISOString().slice(0, 13).replace("T", " ") + ":00:00";

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/websites") {
        return Response.json({
          count: 2,
          data: [
            { id: "a", name: "Blog", domain: "blog.example" },
            { id: "b", name: "Docs", domain: "docs.example" },
          ],
        });
      }
      if (url.pathname.endsWith("/stats")) {
        return Response.json({
          visitors: { value: 250, prev: 200 },
          pageviews: { value: 700, prev: 600 },
          visits: { value: 300, prev: 250 },
          bounces: { value: 60, prev: 50 },
          totaltime: { value: 18000, prev: 15000 },
        });
      }
      if (url.pathname.endsWith("/active")) return Response.json({ visitors: 6000 });
      if (url.pathname.endsWith("/pageviews")) {
        return Response.json({
          pageviews: [{ x: nowHour, y: 12 }],
          sessions: [{ x: nowHour, y: 5 }],
        });
      }
      if (url.pathname.endsWith("/metrics")) {
        const kind = url.searchParams.get("type");
        if (kind === "country") return Response.json([{ x: "IS", y: 10 }]);
        return Response.json([{ x: "/top", y: 20 }]);
      }
      return Response.json({});
    }),
  );

  await event("lifecycle", { type: "start" });
  patchCfg({ notifyThreshold: 10, notchSpikeAlert: true });
  const env = { openMode: "window" as const, inputs: { baseURL: "https://umami.example.com" } };
  await scheduled(env);

  // Light -> Dark -> Light round-trip on wide window + expanded Notch with active spike.
  const light1 = render(env);
  assertCleanUiContract(light1);
  assert.equal(light1.tray.title, "12k");
  const trayText = findNode(light1.tray.content, (n) => n.type === "Text");
  assert.equal(trayText?.props.text, "12k");
  assert.equal(trayText?.props.fontFeatures, "tnum");

  // Fixed black Notch surface must never leak light-theme dark-text/muted/accent colors in light mode.
  const forbiddenLightNotchColors = new Set([
    "#1b1b21",
    "#62626d",
    "#107255",
    "#bb3430",
    "#2680eb",
    "#1b1b2112",
    "#1b1b2122",
    "#fafafa",
    "#ffffff", // checked only for background, allowed for textColor
  ]);
  const inspectNotchColors = (node: TreeNode): void => {
    for (const key of ["textColor", "focusRingColor"]) {
      const val = node.props[key];
      if (typeof val === "string") {
        assert.equal(
          ["#1b1b21", "#62626d", "#107255", "#bb3430", "#2680eb", "text"].includes(val),
          false,
          `Notch ${key} leaked theme color: ${val}`,
        );
      }
    }
    if (typeof node.props.background === "string") {
      assert.equal(
        forbiddenLightNotchColors.has(node.props.background),
        false,
        `Notch background leaked light color: ${node.props.background}`,
      );
    }
    for (const ch of node.children) {
      if (typeof ch !== "string") inspectNotchColors(ch);
    }
  };
  assert.ok(light1.notch?.expanded);
  inspectNotchColors(light1.notch.expanded);
  if (light1.notch.compact.trailing) inspectNotchColors(light1.notch.compact.trailing);
  inspectNotchColors(light1.notch.compact.leading);

  // Round-trip light -> dark -> light produces exact match on panel colors.
  mediaState.darkQuery.matches = true;
  mediaState.darkQuery.dispatchEvent(new Event("change"));
  const darkView = render(env);
  assertCleanUiContract(darkView);
  assert.equal(darkView.panel.props.theme, "vantablack");
  assert.notEqual(darkView.panel.props.background, light1.panel.props.background);

  mediaState.darkQuery.matches = false;
  mediaState.darkQuery.dispatchEvent(new Event("change"));
  const light2 = render(env);
  assertCleanUiContract(light2);
  assert.equal(light2.panel.props.background, light1.panel.props.background);
  assert.equal(light2.panel.props.textColor, light1.panel.props.textColor);

  // Verify site detail page + Breakdown (no pseudo-hover, readable country via Intl.DisplayNames).
  const row = findNode(light2.panel, (n) => n.type === "Row" && n.props.label === "Blog");
  assert.ok(row && typeof row.props.onClick === "function");
  (row.props.onClick as () => void)();
  await vi.waitFor(() => {
    assert.match(collectText(render(env).panel), /Iceland/);
  });
  const detailView = render(env);
  assertCleanUiContract(detailView);
  const countryBox = findNode(
    detailView.panel,
    (n) => n.type === "Box" && collectText(n).includes("Iceland"),
  );
  assert.ok(countryBox);
  assert.equal(countryBox.props.hover, undefined);
  const countryText = findNode(
    countryBox,
    (n) => n.type === "Text" && collectText(n) === "Iceland",
  );
  assert.equal(countryText?.props.tooltip, "Iceland (IS)");

  // Settings page also satisfies UI contract.
  openSettingsView(detailView.panel);
  assertCleanUiContract(render(env));
  assert.equal(host.openURL.mock.calls.length, 0);
});

test("hides Notch surface, settings, and spike expansion on Linux", async () => {
  await event("lifecycle", { type: "stop" });
  const setState = vi.fn<() => Promise<string>>(async () => "expanded");
  setupHost({ apiKey: "linux-key", platform: "linux", notchState: "expanded" });
  Object.assign($metrix, { caniuse: async () => true, notch: { setState } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/websites") {
        return Response.json({
          count: 1,
          data: [{ id: "a", name: "Blog", domain: "blog.example" }],
        });
      }
      if (url.pathname.endsWith("/stats")) {
        return Response.json({
          visitors: { value: 50, prev: 40 },
          pageviews: { value: 120, prev: 100 },
          visits: { value: 60, prev: 50 },
        });
      }
      if (url.pathname.endsWith("/active")) return Response.json({ visitors: 200 });
      return Response.json({ pageviews: [], sessions: [] });
    }),
  );

  await event("lifecycle", { type: "start" });
  patchCfg({ notifyThreshold: 10, notchSpikeAlert: true, notchSpikeExpand: true });
  const env = { inputs: { baseURL: "https://umami.example.com" } };
  await scheduled(env);
  const view = render(env);

  assert.equal("notch" in view, false);
  assert.equal(activeSpike.value, null);
  assert.equal(setState.mock.calls.length, 0);

  openSettingsView(view.panel);
  const settingsView = render(env);
  assert.equal(
    findNode(settingsView.panel, (n) => n.key === "notch-spike-enabled"),
    null,
  );
  assert.equal(
    findNode(settingsView.panel, (n) => n.key === "notch-spike-expand"),
    null,
  );
});

test("adapts Windows wide small and square medium widgets and uses dash for empty rank names", async () => {
  setupHost({ apiKey: "win-key", platform: "windows" });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/websites") {
        return Response.json({
          count: 2,
          data: [
            { id: "a", name: "", domain: "" },
            { id: "b", name: "Docs", domain: "docs.example" },
          ],
        });
      }
      if (url.pathname.endsWith("/stats")) {
        return Response.json({
          visitors: { value: 0, prev: 0 },
          pageviews: { value: 0, prev: 0 },
          visits: { value: 0, prev: 0 },
        });
      }
      if (url.pathname.endsWith("/active")) return Response.json({ visitors: 0 });
      return Response.json({ pageviews: [], sessions: [] });
    }),
  );

  const env = { inputs: { baseURL: "https://umami.example.com" } };
  await scheduled(env);
  const view = render(env);

  // Windows small card is wide (Row with headline + trend); medium card is square (stacked).
  assert.equal(
    typeof view.widget.small.children[1] === "object" && view.widget.small.children[1].type,
    "Row",
  );
  assert.equal(
    typeof view.widget.medium.children[1] === "object" && view.widget.medium.children[1].type,
    "Column",
  );
  // Empty rank name renders "—" instead of "/".
  assert.match(collectText(view.widget.large), /—/);
  assert.doesNotMatch(collectText(view.widget.large), / \/ /);

  // All-zero charts carry a positive yDomain upper bound so flat lines render cleanly.
  const panelChart = findNode(view.panel, (n) => n.type === "Chart");
  assert.deepEqual(panelChart?.props.yDomain, [0, 1.08]);
  const widgetChart = findNode(view.widget.small, (n) => n.type === "Chart");
  assert.deepEqual(widgetChart?.props.yDomain, [0, 1.08]);
});

test("bucketizes non-UTC time zones accurately and avoids DST fall-back hour collisions", () => {
  // Asia/Tokyo (+09:00): 2026-06-15T16:00:00Z is 2026-06-16 01:00 JST (next calendar day).
  const tokyoNow = new Date("2026-06-16T02:30:00Z"); // 2026-06-16 11:30 JST
  const [, , dayBuckets] = spanWindow(SPANS[1], tokyoNow, "Asia/Tokyo");
  const dayCounts = bucketize(
    [{ x: "2026-06-15T16:00:00Z", y: 42 }],
    dayBuckets,
    false,
    "Asia/Tokyo",
  );
  assert.equal(dayCounts.at(-1), 42);
  assert.equal(
    dayCounts.slice(0, -1).reduce((a, b) => a + b, 0),
    0,
  );

  // America/New_York DST fall-back day (2026-11-01): 01:00 EDT (05:00Z) and 01:00 EST (06:00Z) stay separate.
  const dstNow = new Date("2026-11-01T07:20:00Z"); // 02:20 EST
  const [, , dstBuckets] = spanWindow(SPANS[0], dstNow, "America/New_York");
  const dstByOffset = bucketize(
    [
      { x: "2026-11-01T01:00:00-04:00", y: 11 },
      { x: "2026-11-01T01:00:00-05:00", y: 29 },
    ],
    dstBuckets,
    true,
    "America/New_York",
  );
  assert.equal(dstByOffset[dstByOffset.length - 3], 11);
  assert.equal(dstByOffset[dstByOffset.length - 2], 29);

  // Wall-clock duplicate 01:00 rows also land in successive physical buckets.
  const dstByWall = bucketize(
    [
      { x: "2026-11-01 01:00:00", y: 7 },
      { x: "2026-11-01 01:00:00", y: 13 },
    ],
    dstBuckets,
    true,
    "America/New_York",
  );
  assert.equal(dstByWall[dstByWall.length - 3], 7);
  assert.equal(dstByWall[dstByWall.length - 2], 13);
});

test("rejects non-HTTP and credential-bearing URLs without issuing fetch or openURL", async () => {
  const host = setupHost({ apiKey: "url-key" });
  const fetchSpy = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchSpy);

  for (const badURL of [
    "javascript:alert(1)",
    "file:///etc/passwd",
    "ftp://umami.example.com",
    "https://user:pass@umami.example.com",
  ]) {
    const env = { inputs: { baseURL: badURL } };
    await scheduled(env);
    const view = render(env);
    assert.equal(fetchSpy.mock.calls.length, 0, `expected zero fetch calls for ${badURL}`);
    assert.equal(dashboardURL("site-1"), "");
    assert.match(collectText(view.panel), /Invalid API endpoint URL\./);
  }

  openExternalURL("javascript:alert(1)");
  openExternalURL("https://user:pass@umami.example.com/websites/1");
  assert.equal(host.openURL.mock.calls.length, 0);
});

test("handles stale request races, lifecycle stop cleanup, reduced motion, localStorage failures, and 5-minute throttle on partial errors", async () => {
  await event("lifecycle", { type: "stop" });
  const host = setupHost({ apiKey: "race-key" });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });

  // Stale refresh race: first request resolves after second request; stale data is discarded.
  let resolveFirst!: (res: Response) => void;
  let callNum = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/websites") {
        callNum++;
        if (callNum === 1) {
          return new Promise<Response>((r) => {
            resolveFirst = r;
          });
        }
        return Response.json({
          count: 1,
          data: [{ id: "fresh", name: "Fresh Site", domain: "fresh.example" }],
        });
      }
      if (url.pathname.endsWith("/stats")) {
        return Response.json({
          visitors: { value: 99, prev: 50 },
          pageviews: { value: 200, prev: 100 },
          visits: { value: 110, prev: 60 },
        });
      }
      if (url.pathname.endsWith("/active")) return Response.json({ visitors: 4 });
      return Response.json({ pageviews: [], sessions: [] });
    }),
  );

  const env = { inputs: { baseURL: "https://umami.example.com" } };
  render(env);
  const firstRun = refresh();
  const secondRun = refresh();
  await secondRun;
  resolveFirst(
    Response.json({
      count: 1,
      data: [{ id: "stale", name: "Stale Site", domain: "stale.example" }],
    }),
  );
  await firstRun;
  assert.match(collectText(render(env).panel), /Fresh Site/);
  assert.doesNotMatch(collectText(render(env).panel), /Stale Site/);

  // Reduced motion disables spinner keyframes and chart appearDuration.
  mediaState.motionQuery.matches = true;
  mediaState.motionQuery.dispatchEvent(new Event("change"));
  await Promise.resolve();
  const reducedView = render(env);
  const reducedChart = findNode(reducedView.panel, (n) => n.type === "Chart");
  assert.equal((reducedChart?.props.theme as { appearDuration?: number })?.appearDuration, 0);

  // Switching back to sparkline in 7D range immediately fetches 24h hourly series.
  let hourlyRefetches = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/pageviews") && url.searchParams.get("unit") === "hour") {
        hourlyRefetches++;
      }
      if (url.pathname === "/api/websites") {
        return Response.json({
          count: 2,
          data: [
            { id: "ok", name: "OK", domain: "ok.example" },
            { id: "broken", name: "Broken", domain: "broken.example" },
          ],
        });
      }
      if (url.pathname.includes("/broken/")) return new Response("err", { status: 500 });
      if (url.pathname.endsWith("/stats")) {
        return Response.json({
          visitors: { value: 10, prev: 5 },
          pageviews: { value: 20, prev: 10 },
          visits: { value: 12, prev: 6 },
        });
      }
      if (url.pathname.endsWith("/active")) return Response.json({ visitors: 2 });
      return Response.json({ pageviews: [], sessions: [] });
    }),
  );
  patchCfg({ range: 1, trayStyle: "count" });
  const envPartial = { inputs: { baseURL: "https://umami2.example.com" } };
  await scheduled(envPartial);
  // Partial site error still sets loadedAt so 1-minute interval polls active only, not full refresh.
  assert.ok(loadedAt.value > 0);
  patchCfg({ trayStyle: "sparkline" });
  await vi.waitFor(() => assert.ok(hourlyRefetches > 0));

  // localStorage throwing errors never crashes config updates.
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("storage blocked");
    },
    setItem: () => {
      throw new Error("quota exceeded");
    },
    removeItem: () => {},
  });
  assert.doesNotThrow(() => patchCfg({ notifyThreshold: 55 }));

  // locale / caniuse throwing errors degrades gracefully.
  Object.assign($metrix, {
    caniuse: async () => {
      throw new Error("rpc down");
    },
    system: async () => {
      throw new Error("rpc down");
    },
  });
  await assert.doesNotReject(() => event("lifecycle", { type: "start" }));
  assert.equal(pathLabel("country", "DE").length > 0, true);

  // lifecycle: stop aborts in-flight active requests and detaches matchMedia listeners.
  const signals: AbortSignal[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((_input: string | URL, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      });
    }),
  );
  const pendingActive = refreshActive();
  await event("lifecycle", { type: "stop" });
  await pendingActive;
  assert.ok(signals.length > 0 && signals.every((sig) => sig.aborted));

  const callsBefore = host.invalidate.mock.calls.length;
  mediaState.darkQuery.matches = true;
  mediaState.darkQuery.dispatchEvent(new Event("change"));
  assert.equal(host.invalidate.mock.calls.length, callsBefore);
});
