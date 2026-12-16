import { batch, computed, signal } from "@preact/signals";
import {
  bucketize,
  SPANS,
  spanWindow,
  statNum,
  statPrev,
  type SeriesPoint,
  type SiteStats,
  type StatKey,
} from "./format.ts";
import { fill, tr } from "./i18n.ts";
import type { MetrixEnv, OpenMode } from "./metrix.d.ts";

export interface MetricRow {
  x: string;
  y: number;
}

export interface SiteRecord {
  id: string;
  name: string;
  domain: string;
  cur: SiteStats;
  prev: SiteStats;
  views: number[];
  visitors: number[];
  active: number | null;
  loaded: boolean;
  statsAvailable: boolean;
  seriesAvailable: boolean;
  err: string | null;
  detailGen: number;
  detailRequest?: AbortController;
  pages: MetricRow[] | null;
  referrers: MetricRow[] | null;
  countries: MetricRow[] | null;
  detailErr: string | null;
}

export interface StoredConfig {
  range: number;
  hidden: string[];
  order: string[];
  customOrder: boolean;
  notifyEnabled: boolean;
  notifyThreshold: number;
  trayStyle: "count" | "sparkline";
  notchSpikeAlert: boolean;
  notchSpikeExpand: boolean;
}

export interface TrafficSpike {
  id: string;
  siteId: string;
  siteName: string;
  active: number;
  total: number;
  topPage: string | null;
  expiresAt: number;
}

export type PageName = "sites" | "site" | "settings";

interface Session {
  base: string;
  key: string;
  username: string;
  password: string;
  token: string;
  login: Promise<string> | null;
  retries: Map<string, Promise<string>>;
  userId: string;
}

interface RangeSnapshot {
  sites: SiteRecord[];
  buckets: Date[];
  loadedAt: number;
}

interface AlertBatch {
  g: number;
  revision: number;
  ids: string[];
  visible: string[];
}

interface ActiveResult {
  id: string;
  active: number | null;
}

interface HttpError extends Error {
  status?: number;
}

const STAT_KEYS: readonly StatKey[] = ["pageviews", "visitors", "visits", "bounces", "totaltime"];

const API_MESSAGE_KEYS: Record<number, string> = {
  401: "The API key was rejected.",
  403: "The API key was rejected.",
  404: "Nothing found at this endpoint.",
  429: "Too many requests. Try again in a minute.",
};

function loadConfig(): StoredConfig {
  const base: StoredConfig = {
    range: 0,
    hidden: [],
    order: [],
    customOrder: false,
    notifyEnabled: false,
    notifyThreshold: 100,
    trayStyle: "sparkline",
    notchSpikeAlert: true,
    notchSpikeExpand: false,
  };
  try {
    const parsed = JSON.parse(localStorage.getItem("umami.cfg") || "{}") as Partial<StoredConfig>;
    Object.assign(base, parsed);
  } catch {
    // Use defaults when localStorage is empty or unavailable.
  }
  base.range = Math.min(Math.max(base.range | 0, 0), SPANS.length - 1);
  base.hidden = Array.isArray(base.hidden) ? base.hidden : [];
  base.order = Array.isArray(base.order) ? base.order : [];
  base.customOrder = base.customOrder === true;
  base.notifyEnabled = base.notifyEnabled === true;
  if (!Number.isSafeInteger(base.notifyThreshold) || base.notifyThreshold < 0) {
    base.notifyThreshold = 100;
  }
  base.trayStyle = base.trayStyle === "count" ? "count" : "sparkline";
  base.notchSpikeAlert = base.notchSpikeAlert !== false;
  base.notchSpikeExpand = base.notchSpikeExpand === true;
  return base;
}

export const cfg = signal<StoredConfig>(loadConfig());

function saveCfg(): void {
  try {
    localStorage.setItem("umami.cfg", JSON.stringify(cfg.value));
  } catch {
    // Ignore quota or disabled localStorage errors.
  }
}

let alertRevision = 0;
let alertLatched = false;
export const activeSpike = signal<TrafficSpike | null>(null);

function resetAlert(): void {
  alertRevision++;
  alertLatched = false;
  activeSpike.value = null;
}

const sameIDs = (a: readonly string[], b: readonly string[]): boolean =>
  JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());

export const notifyDraft = signal(String(cfg.value.notifyThreshold));
export const notifyError = signal("");

export const isLinux = (): boolean =>
  typeof $metrix !== "undefined" && $metrix.platform === "linux";

function addDefaultScheme(s: string): string {
  if (s.includes("://")) return s;
  // Add https:// only for bare hosts or host:port, never wrapping non-HTTP schemes like javascript:.
  if (/^(?:[^/:?#]+(?::\d+)?|\[[^\]]+\](?::\d+)?)(?:[/?#]|$)/.test(s)) {
    return `https://${s}`;
  }
  return s;
}

export function parseSafeHttpURL(raw: string): URL | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  return u;
}

export function openExternalURL(url: string): void {
  const safe = parseSafeHttpURL(url);
  if (!safe) return;
  $metrix.openURL(safe.toString());
}

export function patchCfg(patch: Partial<StoredConfig>): void {
  const old = cfg.value;
  const next: StoredConfig = { ...old, ...patch };
  if (
    old.notifyEnabled !== next.notifyEnabled ||
    old.notchSpikeAlert !== next.notchSpikeAlert ||
    old.notifyThreshold !== next.notifyThreshold ||
    !sameIDs(old.hidden, next.hidden)
  ) {
    resetAlert();
  }
  cfg.value = next;
  saveCfg();
  if (
    old.trayStyle !== "sparkline" &&
    next.trayStyle === "sparkline" &&
    canTrayContent.value &&
    configured() &&
    sites.value.length > 0 &&
    sparkline24h.value.length < 2
  ) {
    launch(refreshHourly24h());
  }
}

export function saveThreshold(value: string | number = notifyDraft.value): void {
  notifyDraft.value = String(value);
  const n = Number(notifyDraft.value);
  if (!notifyDraft.value.trim() || !Number.isSafeInteger(n) || n < 0) {
    notifyError.value = tr("Enter a non-negative whole number.");
    return;
  }
  notifyError.value = "";
  if (n !== cfg.value.notifyThreshold) patchCfg({ notifyThreshold: n });
}

function optionalSecret(name: string): string {
  try {
    return $metrix.secret(name) || "";
  } catch {
    return "";
  }
}

let siteBase = "";
let envRef: MetrixEnv = { inputs: {} };
let session: Session | null = null;

export const sites = signal<SiteRecord[]>([]);
export const page = signal<PageName>("settings");
export const openId = signal("");
export const listErr = signal("");
export const loading = signal(0);
export const loadedAt = signal(0);
export const buckets = signal<Date[]>([]);
export const openMode = signal<OpenMode | undefined>(undefined);
export const isWideWindow = computed(
  () => openMode.value === "window" || openMode.value === "fullscreen",
);

export const canTrayContent = signal(false);
export const canTrayContentIcon = signal(false);
export const canNotchActivity = signal(false);
export const canNotchSetState = signal(false);
export const canOpenSettings = signal(false);

let capsInit: Promise<void> | null = null;

export function initCapabilities(): Promise<void> {
  if (capsInit) return capsInit;
  if (typeof $metrix === "undefined" || typeof $metrix.caniuse !== "function") {
    capsInit = Promise.resolve();
    return capsInit;
  }
  const probe = async (name: string): Promise<boolean> => {
    try {
      return Boolean(await $metrix.caniuse?.(name));
    } catch {
      return false;
    }
  };
  capsInit = Promise.all([
    probe("render.tray.content"),
    probe("render.tray.content.icon"),
    probe("render.notch.activity"),
    probe("notch.setState"),
    probe("settings.open"),
  ]).then(([trayContent, trayIcon, notchAct, notchState, settingsOpen]) => {
    batch(() => {
      canTrayContent.value = trayContent;
      canTrayContentIcon.value = trayIcon;
      canNotchActivity.value = notchAct;
      canNotchSetState.value = notchState;
      canOpenSettings.value = settingsOpen;
    });
    $metrix.invalidate();
  });
  return capsInit;
}

export function openHostSettings(): void {
  if (!canOpenSettings.value) return;
  void $metrix.settings?.open({ section: "inputs" }).catch(() => {});
}

let gen = 0;
let refreshController: AbortController | null = null;
let detailController: AbortController | null = null;
let activeController: AbortController | null = null;
let spikeController: AbortController | null = null;
let hourlyController: AbortController | null = null;
let activeRequest: Promise<void> | null = null;
const activeTimers = new Set<ReturnType<typeof setTimeout>>();
const rangeCache = new Map<number, RangeSnapshot>();

function scheduleTimeout(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
  const id = setTimeout(() => {
    activeTimers.delete(id);
    fn();
  }, ms);
  activeTimers.add(id);
  return id;
}

function clearManagedTimeout(id: ReturnType<typeof setTimeout>): void {
  activeTimers.delete(id);
  clearTimeout(id);
}

export const currentGen = (): number => gen;

export function configured(): boolean {
  const username = envRef.inputs?.username;
  return Boolean(
    optionalSecret("apiKey").trim() ||
    (String(typeof username === "string" ? username : "").trim() && optionalSecret("password")),
  );
}

function abortRequests(): void {
  for (const id of activeTimers) clearTimeout(id);
  activeTimers.clear();
  if (refreshController) refreshController.abort();
  if (detailController) detailController.abort();
  if (activeController) activeController.abort();
  if (spikeController) spikeController.abort();
  if (hourlyController) hourlyController.abort();
  refreshController = null;
  detailController = null;
  activeController = null;
  spikeController = null;
  hourlyController = null;
  activeRequest = null;
}

export function stop(): void {
  gen++;
  capsInit = null;
  abortRequests();
  loading.value = 0;
}

// normalizeEndpoint completes what the user typed: a scheme, and the /api
// of a server of their own given by its address alone.
export function normalizeEndpoint(raw: unknown): string {
  let s = (typeof raw === "string" ? raw : "").trim().replace(/\/+$/, "");
  if (!s) s = "api.umami.is";
  s = addDefaultScheme(s);
  const u = parseSafeHttpURL(s);
  if (!u) return "";
  if (u.hostname === "cloud.umami.is") return "https://api.umami.is/v1";
  if (u.hostname === "api.umami.is" && (u.pathname === "" || u.pathname === "/")) {
    u.pathname = "/v1";
  } else if (u.hostname !== "api.umami.is" && (u.pathname === "" || u.pathname === "/")) {
    u.pathname = "/api";
  }
  return u.toString().replace(/\/$/, "");
}

export function initEndpoints(env?: MetrixEnv): void {
  envRef = env ?? { inputs: {} };
  if (env && "openMode" in env && openMode.value !== env.openMode) {
    openMode.value = env.openMode;
  }
  const inputs = envRef.inputs ?? {};
  const base = normalizeEndpoint(inputs.baseURL);
  const key = optionalSecret("apiKey").trim();
  const rawUser = inputs.username;
  const username = (typeof rawUser === "string" ? rawUser : "").trim();
  const password = optionalSecret("password");
  if (
    !session ||
    session.base !== base ||
    session.key !== key ||
    session.username !== username ||
    session.password !== password
  ) {
    session = {
      base,
      key,
      username,
      password,
      token: "",
      login: null,
      retries: new Map(),
      userId: "",
    };
    // Invalidate pending loads and data belonging to the previous account.
    gen++;
    resetAlert();
    abortRequests();
    rangeCache.clear();
    hourlyBySite.value = new Map();
    activeRequest = null;
    batch(() => {
      loading.value = 0;
      sites.value = [];
      openId.value = "";
      listErr.value = "";
      loadedAt.value = 0;
      page.value = configured() ? "sites" : "settings";
    });
  }
  const safeBase = parseSafeHttpURL(base);
  siteBase = safeBase
    ? safeBase.hostname === "api.umami.is"
      ? "https://cloud.umami.is"
      : safeBase.origin + safeBase.pathname.replace(/\/api(\/v\d+)?\/?$/, "")
    : "";
}

function redactError(error: unknown, account: Session | null): string {
  const raw = error instanceof Error ? error.message : String(error);
  let out = raw;
  if (account) {
    for (const secret of [account.key, account.password, account.token]) {
      if (secret) out = out.split(secret).join("•••");
    }
  }
  return out.slice(0, 200);
}

async function login(account: Session, signal: AbortSignal): Promise<string> {
  if (account.token) return account.token;
  if (account.login) return account.login;
  const baseUrl = parseSafeHttpURL(account.base);
  if (!baseUrl) {
    throw new Error(tr("Invalid API endpoint URL."));
  }
  if (baseUrl.hostname === "api.umami.is") {
    throw new Error(tr("Umami Cloud requires an API key."));
  }
  const loginUrl = parseSafeHttpURL(`${account.base}/auth/login`);
  if (!loginUrl) {
    throw new Error(tr("Invalid API endpoint URL."));
  }
  account.login = (async () => {
    let res: Response;
    try {
      res = await fetch(loginUrl.toString(), {
        method: "POST",
        signal,
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ username: account.username, password: account.password }),
      });
    } catch (e) {
      if (signal.aborted) throw signal.reason || e;
      throw new Error(tr("Could not connect to sign in."));
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(
        res.status === 401
          ? tr("The username or password was rejected.")
          : tr("Couldn't sign in to Umami. Check the endpoint and account details."),
      );
    }
    let data: { token?: unknown; user?: { id?: unknown } } | undefined;
    try {
      data = (await res.json()) as { token?: unknown; user?: { id?: unknown } };
    } catch {
      // Handled below as an invalid sign-in response.
    }
    if (!data || typeof data.token !== "string" || !data.token) {
      throw new Error(tr("Invalid sign-in response."));
    }
    account.userId = data.user && typeof data.user.id === "string" ? data.user.id : "";
    account.token = data.token;
    return account.token;
  })();
  try {
    return await account.login;
  } finally {
    account.login = null;
  }
}

async function api(
  path: string,
  query: Record<string, string | number>,
  signal: AbortSignal,
): Promise<unknown> {
  const account = session;
  if (!account) throw new Error(tr("Could not reach the server."));
  const u = parseSafeHttpURL(account.base + path);
  if (!u) throw new Error(tr("Invalid API endpoint URL."));
  for (const [k, v] of Object.entries(query)) u.searchParams.set(k, String(v));
  let token = account.key || (await login(account, signal));
  const request = async (): Promise<Response> => {
    try {
      return await fetch(u.toString(), {
        signal,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          ...(account.key ? { "x-umami-api-key": account.key } : {}),
        },
      });
    } catch (e) {
      if (signal.aborted) throw signal.reason || e;
      throw new Error(tr("Could not reach the server."));
    }
  };
  let res = await request();
  if (res.status === 401 && !account.key) {
    await res.body?.cancel();
    // A late 401 from an old request must not discard a refreshed token.
    const oldToken = token;
    let retry = account.retries.get(oldToken);
    if (!retry) {
      retry = (async () => {
        if (account.token === oldToken) account.token = "";
        return login(account, signal);
      })();
      account.retries.set(oldToken, retry);
    }
    token = await retry;
    res = await request();
  }
  if (!res.ok) {
    await res.body?.cancel();
    const msgKey = API_MESSAGE_KEYS[res.status];
    const msg =
      !account.key && (res.status === 401 || res.status === 403)
        ? tr("Your Umami session was rejected. Check the account permissions.")
        : msgKey
          ? tr(msgKey)
          : undefined;
    const err: HttpError = new Error(
      msg || fill(tr("The server answered {status}."), { status: res.status }),
    );
    err.status = res.status;
    throw err;
  }
  try {
    return await res.json();
  } catch {
    throw new Error(tr("Invalid Umami response."));
  }
}

// Umami 2 lists personal websites separately from team websites.
async function apiPages<T>(
  path: string,
  query: Record<string, string | number>,
  signal: AbortSignal,
): Promise<T[]> {
  const all: T[] = [];
  for (let p = 1; p <= 20; p++) {
    const res = (await api(path, { ...query, page: p, pageSize: 100 }, signal)) as
      | { data?: T[]; count?: number }
      | T[];
    signal.throwIfAborted();
    const data = Array.isArray(res) ? res : (res?.data ?? []);
    const count = Array.isArray(res) ? data.length : (res?.count ?? 0);
    all.push(...data);
    if (data.length === 0 || all.length >= count) break;
  }
  return all;
}

interface WebsiteSummary {
  id: string;
  name: string;
  domain?: string;
}

async function apiWebsites(signal: AbortSignal): Promise<WebsiteSummary[]> {
  const account = session;
  const all = await apiPages<WebsiteSummary>("/websites", { includeTeams: "true" }, signal);
  signal.throwIfAborted();
  if (account && !account.key && account.userId) {
    try {
      const teams = await apiPages<{ id: string }>(
        `/users/${encodeURIComponent(account.userId)}/teams`,
        {},
        signal,
      );
      for (const team of teams) {
        signal.throwIfAborted();
        all.push(
          ...(await apiPages<WebsiteSummary>(
            `/teams/${encodeURIComponent(team.id)}/websites`,
            {},
            signal,
          )),
        );
      }
    } catch (e) {
      if (account === session && !signal.aborted) {
        listErr.value = fill(tr("Couldn't load team websites. {error}"), {
          error: redactError(e, account),
        });
      }
    }
  }
  return [...new Map(all.map((site) => [site.id, site])).values()];
}

async function apiStats(
  id: string,
  from: number,
  to: number,
  signal: AbortSignal,
): Promise<[SiteStats, SiteStats]> {
  const raw = (await api(
    `/websites/${encodeURIComponent(id)}/stats`,
    { startAt: from, endAt: to },
    signal,
  )) as Record<string, unknown> | null;
  const cur: SiteStats = {};
  const prev: SiteStats = {};
  for (const k of STAT_KEYS) {
    cur[k] = statNum(raw, k);
    prev[k] = statPrev(raw, k);
  }
  return [cur, prev];
}

function activeNumber(value: unknown): number {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && !value.trim())
  ) {
    throw new Error(tr("Invalid live count"));
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error(tr("Invalid live count"));
  return n;
}

async function apiActive(id: string, signal: AbortSignal): Promise<number> {
  const res = (await api(`/websites/${encodeURIComponent(id)}/active`, {}, signal)) as {
    visitors?: unknown;
    x?: unknown;
  } | null;
  return activeNumber(res?.visitors ?? res?.x);
}

async function apiSeries(
  id: string,
  from: number,
  to: number,
  unit: string,
  tz: string | undefined,
  signal: AbortSignal,
): Promise<[SeriesPoint[], SeriesPoint[]]> {
  const q: Record<string, string | number> = { startAt: from, endAt: to, unit };
  if (tz) q.timezone = tz;
  const res = (await api(`/websites/${encodeURIComponent(id)}/pageviews`, q, signal)) as {
    pageviews?: SeriesPoint[];
    sessions?: SeriesPoint[];
  } | null;
  return [res?.pageviews ?? [], res?.sessions ?? []];
}

async function apiMetrics(
  id: string,
  kind: string,
  from: number,
  to: number,
  limit: number,
  signal: AbortSignal,
): Promise<MetricRow[]> {
  const q: Record<string, string | number> = { startAt: from, endAt: to, type: kind, limit };
  try {
    return (await api(`/websites/${encodeURIComponent(id)}/metrics`, q, signal)) as MetricRow[];
  } catch (e) {
    // Umami 2 named "path" "url".
    if (kind === "path" && (e as HttpError).status === 400) {
      return (await api(
        `/websites/${encodeURIComponent(id)}/metrics`,
        { ...q, type: "url" },
        signal,
      )) as MetricRow[];
    }
    throw e;
  }
}

export function dashboardURL(id: string): string {
  if (!siteBase) return "";
  const candidate = `${siteBase.replace(/\/+$/, "")}/websites/${encodeURIComponent(id)}`;
  return parseSafeHttpURL(candidate)?.toString() ?? "";
}

function emptySite(w: {
  id: string;
  name: string;
  domain?: string;
  active?: number | null;
}): SiteRecord {
  return {
    id: w.id,
    name: w.name,
    domain: w.domain || "",
    cur: {},
    prev: {},
    views: [],
    visitors: [],
    active: w.active ?? null,
    loaded: false,
    statsAvailable: false,
    seriesAvailable: false,
    err: null,
    detailGen: -1,
    pages: null,
    referrers: null,
    countries: null,
    detailErr: null,
  };
}

function cloneSites(list: readonly SiteRecord[]): SiteRecord[] {
  return list.map((s) => ({
    ...s,
    cur: { ...s.cur },
    prev: { ...s.prev },
    views: s.views.slice(),
    visitors: s.visitors.slice(),
    pages: s.pages ? s.pages.map((x) => ({ ...x })) : null,
    referrers: s.referrers ? s.referrers.map((x) => ({ ...x })) : null,
    countries: s.countries ? s.countries.map((x) => ({ ...x })) : null,
  }));
}

function cacheRange(): void {
  rangeCache.set(cfg.value.range, {
    sites: cloneSites(sites.value),
    buckets: buckets.value.slice(),
    loadedAt: loadedAt.value,
  });
}

export function launch(task: Promise<unknown>): void {
  // UI handlers return immediately so the host can render the loading frame.
  void Promise.resolve(task).catch(() => {});
}

export function launchRefresh(): void {
  launch(refresh());
}

export const siteById = (id: string): SiteRecord | null =>
  sites.value.find((s) => s.id === id) ?? null;

export const openSiteData = computed<SiteRecord | null>(() => {
  const s = siteById(openId.value);
  return s ? { ...s } : null;
});

const byName = (x: SiteRecord, y: SiteRecord): number => {
  const a = (x.name || "").toLowerCase();
  const b = (y.name || "").toLowerCase();
  return a < b ? -1 : a > b ? 1 : 0;
};

// ordered returns every site: the user's own order, or most visitors first.
export const ordered = computed<SiteRecord[]>(() => {
  const out = sites.value.slice();
  if (cfg.value.customOrder) {
    const rank = (s: SiteRecord): number => {
      const i = cfg.value.order.indexOf(s.id);
      return i >= 0 ? i : cfg.value.order.length;
    };
    out.sort((x, y) => {
      const rx = rank(x);
      const ry = rank(y);
      return rx !== ry ? rx - ry : byName(x, y);
    });
    return out;
  }
  out.sort((x, y) => {
    const xv = x.cur.visitors;
    const yv = y.cur.visitors;
    if (xv !== yv) return (yv ?? 0) - (xv ?? 0);
    return byName(x, y);
  });
  return out;
});

export const visible = computed<SiteRecord[]>(() =>
  ordered.value.filter((s) => !cfg.value.hidden.includes(s.id)),
);

export const totals = computed<[SiteStats, SiteStats, number[], boolean]>(() => {
  const cur: SiteStats = { pageviews: 0, visitors: 0, visits: 0 };
  const prev: SiteStats = { pageviews: 0, visitors: 0, visits: 0 };
  let visitors: number[] | null = null;
  let loaded = true;
  let complete = true;
  for (const s of visible.value) {
    if (!s.loaded) loaded = false;
    for (const k of ["pageviews", "visitors", "visits"] as const) {
      cur[k] = (cur[k] ?? 0) + (s.cur[k] ?? 0);
      prev[k] = (prev[k] ?? 0) + (s.prev[k] ?? 0);
    }
    if (!s.seriesAvailable) complete = false;
    if (!complete) continue;
    if (visitors === null) visitors = Array.from({ length: s.visitors.length }, () => 0);
    for (let i = 0; i < Math.min(visitors.length, s.visitors.length); i++) {
      visitors[i] += s.visitors[i];
    }
  }
  return [cur, prev, complete ? (visitors ?? []) : [], loaded];
});

const hourlyBySite = signal(new Map<string, number[]>());
export const sparkline24h = computed(() => {
  const lines = visible.value.map((site) => hourlyBySite.value.get(site.id));
  if (!lines.length || lines.some((line) => !line)) return [];
  return lines[0]!.map((_, i) => lines.reduce((sum, line) => sum + line![i], 0));
});

async function hourlyVisitors(signal: AbortSignal): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  const [from, to, hourBuckets] = spanWindow(SPANS[0], new Date(), $metrix.timeZone);
  await Promise.all(
    sites.value.map(async (site) => {
      if (cfg.value.range === 0) {
        if (site.seriesAvailable) result.set(site.id, site.visitors);
      } else if (canTrayContent.value && cfg.value.trayStyle === "sparkline") {
        const series = await apiSeries(site.id, from, to, "hour", $metrix.timeZone, signal).catch(
          () => null,
        );
        if (series) result.set(site.id, bucketize(series[1], hourBuckets, true, $metrix.timeZone));
      }
    }),
  );
  return result;
}

async function refreshHourly24h(): Promise<void> {
  if (!configured() || !session || sites.value.length === 0) return;
  if (hourlyController) hourlyController.abort();
  const ctrl = new AbortController();
  hourlyController = ctrl;
  const g = gen;
  const timer = scheduleTimeout(() => ctrl.abort(), 12_000);
  try {
    const hourly = await hourlyVisitors(ctrl.signal);
    if (g !== gen || hourlyController !== ctrl) return;
    if (hourly.size > 0) {
      const merged = new Map(hourlyBySite.value);
      for (const [id, series] of hourly) merged.set(id, series);
      hourlyBySite.value = merged;
      $metrix.invalidate();
    }
  } catch {
    // Keep existing sparkline data when background 24h fetch fails.
  } finally {
    clearManagedTimeout(timer);
    if (hourlyController === ctrl) hourlyController = null;
  }
}

export const liveTotal = computed(() => {
  if (!visible.value.length) return null;
  let total = 0;
  for (const site of visible.value) {
    if (site.active === null) return null;
    total += site.active;
  }
  return total;
});

function alertBatch(g: number, revision: number, list: readonly SiteRecord[]): AlertBatch {
  return {
    g,
    revision,
    ids: list.map((s) => s.id),
    visible: list.filter((s) => !cfg.value.hidden.includes(s.id)).map((s) => s.id),
  };
}

function evaluateAlert(
  batchInfo: AlertBatch,
  results: readonly (ActiveResult | undefined)[],
): void {
  const wantNotif = cfg.value.notifyEnabled;
  const wantNotch = !isLinux() && cfg.value.notchSpikeAlert && canNotchActivity.value;
  if (
    batchInfo.g !== gen ||
    batchInfo.revision !== alertRevision ||
    (!wantNotif && !wantNotch) ||
    !sameIDs(
      batchInfo.ids,
      sites.value.map((s) => s.id),
    ) ||
    !batchInfo.visible.length
  ) {
    return;
  }
  let total = 0;
  let topId = batchInfo.visible[0];
  let topCount = -1;
  for (const id of batchInfo.visible) {
    const result = results.find((r) => r && r.id === id);
    if (!result || result.active === null) return;
    total += result.active;
    if (result.active > topCount) {
      topCount = result.active;
      topId = id;
    }
  }
  if (total <= cfg.value.notifyThreshold) {
    alertLatched = false;
    if (activeSpike.value) {
      activeSpike.value = null;
      $metrix.invalidate();
    }
    return;
  }
  if (alertLatched) return;
  alertLatched = true;
  if (wantNotif && typeof Notification === "function") {
    const body = fill(
      tr(
        batchInfo.visible.length === 1
          ? "Above {threshold} across 1 visible website."
          : "Above {threshold} across {n} visible websites.",
      ),
      {
        threshold: cfg.value.notifyThreshold,
        n: batchInfo.visible.length,
      },
    );
    try {
      new Notification(`Umami · ${fill(tr("{n} online"), { n: total })}`, {
        body,
        tag: "live-visitors",
        silent: true,
      });
    } catch {
      // Ignore host notification delivery failures.
    }
  }
  if (wantNotch) {
    const topSite = siteById(topId);
    const spikeId = `spike-${Date.now()}`;
    activeSpike.value = {
      id: spikeId,
      siteId: topId,
      siteName: topSite?.name || topSite?.domain || "Umami",
      active: Math.max(topCount, 0),
      total,
      topPage: topSite?.pages?.[0]?.x ?? null,
      expiresAt: Date.now() + 120_000,
    };
    $metrix.invalidate();
    if (topSite && !topSite.pages) {
      const [from, to] = spanWindow(SPANS[0], new Date(), $metrix.timeZone);
      if (spikeController) spikeController.abort();
      const ctrl = new AbortController();
      spikeController = ctrl;
      const t = scheduleTimeout(() => ctrl.abort(), 8_000);
      void apiMetrics(topSite.id, "path", from, to, 1, ctrl.signal)
        .then((rows) => {
          if (batchInfo.g === gen && activeSpike.value?.id === spikeId && rows[0]?.x) {
            activeSpike.value = { ...activeSpike.value, topPage: rows[0].x };
            $metrix.invalidate();
          }
        })
        .catch(() => {})
        .finally(() => {
          clearManagedTimeout(t);
          if (spikeController === ctrl) spikeController = null;
        });
    }
    if (cfg.value.notchSpikeExpand && canNotchSetState.value) {
      void $metrix.notch?.setState("expanded", { durationMs: 8000 }).catch(() => {});
    }
  }
}

// Each generation owns its busy state; superseded requests cannot hold it open.
export async function refresh(knownSites = false): Promise<void> {
  if (!configured() || !session) return;
  abortRequests();
  const controller = new AbortController();
  refreshController = controller;
  const signal = controller.signal;
  const timer = scheduleTimeout(
    () => controller.abort(new Error(tr("The request timed out."))),
    12_000,
  );
  const account = session;
  account.retries = new Map();
  activeRequest = null;
  const g = ++gen;
  let revision = alertRevision;
  const sp = SPANS[cfg.value.range];
  const [from, to, bks] = spanWindow(sp, new Date(), $metrix.timeZone);
  batch(() => {
    buckets.value = bks;
    loading.value = 1;
    listErr.value = "";
  });
  $metrix.invalidate();
  try {
    if (!knownSites || sites.value.length === 0) {
      const list = await apiWebsites(signal);
      if (g !== gen) return;
      const unchanged = revision === alertRevision;
      merge(list);
      if (unchanged) revision = alertRevision;
      $metrix.invalidate();
    }
    const list = sites.value
      .slice()
      .sort((a, b) => (a.id === openId.value ? -1 : b.id === openId.value ? 1 : 0));
    const detail = page.value === "site" && openId.value ? loadDetail(signal) : null;
    const batchAlert = alertBatch(g, revision, list);
    const results = await Promise.all([
      ...list.map((w) => loadSite(g, w.id, sp, from, to, bks, signal)),
      detail ? detail.then(() => undefined) : Promise.resolve(undefined),
    ]);
    if (g !== gen) return;
    evaluateAlert(batchAlert, results);
    const hourly = await hourlyVisitors(signal);
    if (g === gen) {
      if (hourly.size > 0) {
        const merged = new Map(hourlyBySite.value);
        for (const [id, series] of hourly) merged.set(id, series);
        hourlyBySite.value = merged;
      }
      // Keep the 5-minute full-refresh throttle even when an individual site keeps failing.
      if (!listErr.value) {
        loadedAt.value = Date.now();
      }
      cacheRange();
    }
  } catch (e) {
    if (g === gen) listErr.value = redactError(e, account);
  } finally {
    clearManagedTimeout(timer);
    if (refreshController === controller) refreshController = null;
    if (g === gen) {
      loading.value--;
      $metrix.invalidate();
    }
  }
}

// merge keeps the sites the server listed, and what is known of them.
function merge(list: readonly WebsiteSummary[]): void {
  if (
    !sameIDs(
      list.map((s) => s.id),
      sites.value.map((s) => s.id),
    )
  ) {
    resetAlert();
  }
  const keep = new Map(sites.value.map((s) => [s.id, s]));
  const next = list.map((w) => {
    const s = keep.get(w.id) || emptySite(w);
    s.name = w.name;
    s.domain = w.domain || "";
    return s;
  });
  batch(() => {
    sites.value = next;
    if (page.value === "site" && !siteById(openId.value)) {
      page.value = "sites";
      openId.value = "";
    }
  });
}

async function loadSite(
  g: number,
  id: string,
  sp: (typeof SPANS)[number],
  from: number,
  to: number,
  bks: readonly Date[],
  signal: AbortSignal,
): Promise<ActiveResult | undefined> {
  const account = session;
  const [stats, series, active] = await Promise.allSettled([
    apiStats(id, from, to, signal),
    apiSeries(id, from, to, sp.hours ? "hour" : "day", $metrix.timeZone, signal),
    apiActive(id, signal),
  ]);
  if (g !== gen) return undefined;
  const next = sites.value.slice();
  const s = next.find((x) => x.id === id);
  if (!s) return undefined;
  s.err = null;
  for (const r of [stats, series, active]) {
    if (r.status === "rejected") {
      s.err = redactError(r.reason, account);
      break;
    }
  }
  s.statsAvailable = stats.status === "fulfilled";
  s.seriesAvailable = series.status === "fulfilled";
  if (stats.status === "fulfilled") [s.cur, s.prev] = stats.value;
  if (series.status === "fulfilled") {
    s.views = bucketize(series.value[0], bks, sp.hours, $metrix.timeZone);
    s.visitors = bucketize(series.value[1], bks, sp.hours, $metrix.timeZone);
  }
  s.active = active.status === "fulfilled" ? active.value : null;
  s.loaded = true;
  sites.value = next;
  $metrix.invalidate();
  return { id, active: active.status === "fulfilled" ? active.value : null };
}

// refreshActive updates how many people are on each site now.
export async function refreshActive(): Promise<void> {
  if (!configured() || !session || sites.value.length === 0 || loading.value > 0) return;
  if (activeRequest) return activeRequest;
  session.retries = new Map();
  const g = gen;
  const current = sites.value.slice();
  const batchInfo = alertBatch(g, alertRevision, current);
  if (activeController) activeController.abort();
  const controller = new AbortController();
  activeController = controller;
  const timer = scheduleTimeout(() => controller.abort(), 12_000);
  const task = (async () => {
    const counts = await Promise.all(
      current.map((s) => apiActive(s.id, controller.signal).catch(() => null)),
    );
    if (g !== gen || controller.signal.aborted) return;
    current.forEach((s, i) => {
      s.active = counts[i];
    });
    sites.value = sites.value.slice();
    evaluateAlert(
      batchInfo,
      current.map((s, i) => ({ id: s.id, active: counts[i] })),
    );
    $metrix.invalidate();
  })();
  activeRequest = task;
  try {
    await task;
  } finally {
    clearManagedTimeout(timer);
    if (activeController === controller) activeController = null;
    if (activeRequest === task) activeRequest = null;
  }
}

export function openSite(id: string): void {
  batch(() => {
    page.value = "site";
    openId.value = id;
  });
  launch(loadDetail());
  $metrix.invalidate();
}

// loadDetail loads the breakdowns the site's page shows, once per range.
export async function loadDetail(parentSignal?: AbortSignal): Promise<void> {
  const s = siteById(openId.value);
  if (!s || s.detailGen === gen) return;
  const account = session;
  const g = gen;
  s.detailGen = g;
  s.detailErr = null;
  sites.value = sites.value.slice();
  const sp = SPANS[cfg.value.range];
  const [from, to] = spanWindow(sp, new Date(), $metrix.timeZone);
  if (detailController) detailController.abort();
  const controller = new AbortController();
  detailController = controller;
  s.detailRequest = controller;
  controller.signal.addEventListener(
    "abort",
    () => {
      if (s.detailRequest === controller) s.detailGen = -1;
    },
    { once: true },
  );
  const abort = (): void => controller.abort();
  if (parentSignal) parentSignal.addEventListener("abort", abort, { once: true });
  // Capture this detail request's budget independently of subsequent refreshes.
  const timer = scheduleTimeout(
    () => controller.abort(new Error(tr("The request timed out."))),
    12_000,
  );
  loading.value++;
  $metrix.invalidate();
  const [pages, referrers, countries] = await Promise.allSettled([
    apiMetrics(s.id, "path", from, to, 6, controller.signal),
    apiMetrics(s.id, "referrer", from, to, 6, controller.signal),
    apiMetrics(s.id, "country", from, to, 6, controller.signal),
  ]);
  clearManagedTimeout(timer);
  if (parentSignal) parentSignal.removeEventListener("abort", abort);
  const superseded = detailController !== controller;
  if (!superseded) detailController = null;
  if (g === gen) loading.value--;
  const cur = siteById(s.id);
  if (
    !cur ||
    g !== gen ||
    cur.detailRequest !== controller ||
    superseded ||
    controller.signal.aborted
  ) {
    return;
  }
  if (pages.status === "fulfilled") cur.pages = pages.value;
  if (referrers.status === "fulfilled") cur.referrers = referrers.value;
  if (countries.status === "fulfilled") cur.countries = countries.value;
  for (const r of [pages, referrers, countries]) {
    if (r.status === "rejected") {
      cur.detailErr = redactError(r.reason, account);
      break;
    }
  }
  sites.value = sites.value.slice();
  $metrix.invalidate();
}

export function setRange(i: number): void {
  if (i === cfg.value.range || i < 0 || i >= SPANS.length) return;
  cacheRange();
  const cached = rangeCache.get(i);
  batch(() => {
    patchCfg({ range: i });
    sites.value = cached ? cloneSites(cached.sites) : sites.value.map(emptySite);
    loadedAt.value = cached ? cached.loadedAt : 0;
    if (cached) buckets.value = cached.buckets.slice();
  });
  launch(refresh(true));
}

export const stale = (): boolean => loadedAt.value === 0 || Date.now() - loadedAt.value > 60e3;

export function setCustomOrder(on: boolean): void {
  if (on === cfg.value.customOrder) return;
  const patch: Partial<StoredConfig> = { customOrder: on };
  if (on && cfg.value.order.length === 0) patch.order = ordered.value.map((s) => s.id);
  patchCfg(patch);
}

export function setOrder(order: string[]): void {
  patchCfg({ order, customOrder: true });
}

export function toggleHidden(id: string): void {
  const hidden = cfg.value.hidden.slice();
  const idx = hidden.indexOf(id);
  if (idx >= 0) hidden.splice(idx, 1);
  else hidden.push(id);
  patchCfg({ hidden });
}

// moveRows moves the items at `rows` together, in order, before the item at
// `to` counted in the original list (`to` may equal items.length for the end).
export function moveRows(
  items: readonly SiteRecord[],
  rows: readonly number[],
  to: number,
): string[] {
  const inRows = (i: number): boolean => (rows ?? []).includes(i);
  const picked: string[] = [];
  const rest: string[] = [];
  let at = to;
  items.forEach((s, i) => {
    if (inRows(i)) {
      picked.push(s.id);
      if (i < to) at--;
    } else {
      rest.push(s.id);
    }
  });
  at = Math.min(Math.max(at, 0), rest.length);
  return [...rest.slice(0, at), ...picked, ...rest.slice(at)];
}

// reorderVisible moves dragged rows of shown sites while keeping hidden sites
// in their existing slots within the persisted order.
export function reorderVisible(
  vis: readonly SiteRecord[],
  rows: readonly number[],
  to: number,
): void {
  const moved = moveRows(vis, rows, to);
  const all = ordered.value.map((s) => s.id);
  let j = 0;
  for (let i = 0; i < all.length; i++) {
    if (!cfg.value.hidden.includes(all[i])) {
      all[i] = moved[j++];
    }
  }
  setOrder(all);
}

export function back(): void {
  batch(() => {
    page.value = "sites";
    openId.value = "";
  });
}
