import { tr } from "./i18n.ts";

export interface Span {
  label: string;
  long: string;
  hours: boolean;
  n: number;
}

export interface SeriesPoint {
  x: string | number | null | undefined;
  y: unknown;
}

export type StatKey = "pageviews" | "visitors" | "visits" | "bounces" | "totaltime";

export type SiteStats = Partial<Record<StatKey, number>>;

// Store English keys in `long` so translations stay dynamic after locale changes.
export const SPANS: readonly Span[] = [
  { label: "24H", long: "previous 24 hours", hours: true, n: 24 },
  { label: "7D", long: "previous 7 days", hours: false, n: 7 },
  { label: "30D", long: "previous 30 days", hours: false, n: 30 },
  { label: "90D", long: "previous 90 days", hours: false, n: 90 },
];

export function count(value: unknown): string {
  const v = Math.round(Number(value));
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const short = (x: number): string => {
    if (Math.abs(x) >= 100) return String(Math.floor(x));
    return (Math.floor(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
  };
  if (a < 1e4) return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (a < 1e6) return `${short(v / 1e3)}k`;
  if (a < 1e9) return `${short(v / 1e6)}M`;
  if (a < 1e12) return `${short(v / 1e9)}B`;
  if (a < 1e15) return `${short(v / 1e12)}T`;
  return v.toExponential(1);
}

export function percent(fraction: number): string {
  const p = Math.abs(fraction * 100);
  if (!Number.isFinite(p)) return "—";
  if (p >= 10000) return `${count(p)}%`;
  if (p >= 10 || p === 0) return `${Math.round(p)}%`;
  if (p >= 0.1) {
    const s = p.toFixed(1);
    return `${s.endsWith(".0") ? s.slice(0, -2) : s}%`;
  }
  return "<0.1%";
}

export function duration(sec: unknown): string {
  const s = Math.round(Number(sec) || 0);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

// change is how much cur grew from prev, as a fraction; ok is false when
// there was nothing before to compare with.
export function change(cur: number, prev: number): [number, boolean] {
  if (prev === 0 || Number.isNaN(prev)) return [0, false];
  return [(cur - prev) / prev, true];
}

const COUNTRIES: Record<string, string> = {
  US: "United States",
  GB: "United Kingdom",
  DE: "Germany",
  FR: "France",
  CN: "China",
  JP: "Japan",
  IN: "India",
  CA: "Canada",
  AU: "Australia",
  BR: "Brazil",
  NL: "Netherlands",
  ES: "Spain",
  IT: "Italy",
  SE: "Sweden",
  KR: "South Korea",
  TW: "Taiwan",
  HK: "Hong Kong",
  SG: "Singapore",
  RU: "Russia",
  PL: "Poland",
  CH: "Switzerland",
  AT: "Austria",
  BE: "Belgium",
  DK: "Denmark",
  NO: "Norway",
  FI: "Finland",
  IE: "Ireland",
  PT: "Portugal",
  MX: "Mexico",
  AR: "Argentina",
  ID: "Indonesia",
  VN: "Vietnam",
  TH: "Thailand",
  PH: "Philippines",
  MY: "Malaysia",
  TR: "Türkiye",
  UA: "Ukraine",
  IL: "Israel",
  ZA: "South Africa",
  NZ: "New Zealand",
  CZ: "Czechia",
  RO: "Romania",
  HU: "Hungary",
  GR: "Greece",
  EG: "Egypt",
  NG: "Nigeria",
  PK: "Pakistan",
  BD: "Bangladesh",
  AE: "United Arab Emirates",
  SA: "Saudi Arabia",
  CL: "Chile",
  CO: "Colombia",
  PE: "Peru",
};

export function pathLabel(kind: string, value: string | number | null | undefined): string {
  const x = value == null ? "" : String(value);
  if (x === "" && kind === "referrer") return tr("Direct");
  if (x === "") return tr("Unknown");
  if (kind === "referrer") return x.replace(/^www\./, "");
  if (kind === "country") return COUNTRIES[x.toUpperCase()] ?? x;
  return x;
}

export function spanWindow(sp: Span, now: Date): [number, number, Date[]] {
  const from = new Date(now);
  const buckets: Date[] = [];
  if (sp.hours) {
    from.setMinutes(0, 0, 0);
    from.setHours(from.getHours() - (sp.n - 1));
  } else {
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (sp.n - 1));
  }
  for (let i = 0; i < sp.n; i++) {
    const bucket = new Date(from);
    if (sp.hours) bucket.setHours(from.getHours() + i);
    else bucket.setDate(from.getDate() + i);
    buckets.push(bucket);
  }
  return [from.getTime(), now.getTime(), buckets];
}

export function parseTime(raw: string | number | null | undefined): Date | null {
  if (raw == null) return null;
  if (typeof raw === "number") return new Date(raw);
  const s = String(raw).trim();
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && (s.includes("T") || s.includes("Z"))) return parsed;
  const wall = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (wall) {
    return new Date(+wall[1], +wall[2] - 1, +wall[3], +wall[4], +wall[5], +(wall[6] || 0));
  }
  const dateOnly = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return new Date(+dateOnly[1], +dateOnly[2] - 1, +dateOnly[3]);
  return null;
}

export function bucketize(
  points: readonly SeriesPoint[] | null | undefined,
  buckets: readonly Date[],
  hours: boolean,
): number[] {
  const out = Array.from({ length: buckets.length }, () => 0);
  const key = (d: Date): string =>
    hours
      ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`
      : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const idx = new Map(buckets.map((bucket, i) => [key(bucket), i]));
  for (const point of points ?? []) {
    const time = parseTime(point.x);
    if (!time) continue;
    const i = idx.get(key(time));
    if (i !== undefined) out[i] += Number(point.y) || 0;
  }
  return out;
}

// stats fields, Umami 2 ({value, prev}) and 3 (flat + comparison).
export function statNum(stats: Record<string, unknown> | null | undefined, name: StatKey): number {
  const cell = (stats ?? {})[name];
  const value =
    typeof cell === "object" && cell !== null && "value" in cell
      ? (cell as { value?: unknown }).value
      : cell;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function statPrev(stats: Record<string, unknown> | null | undefined, name: StatKey): number {
  const s = stats ?? {};
  const comparison = s.comparison;
  if (
    typeof comparison === "object" &&
    comparison !== null &&
    (comparison as Record<string, unknown>)[name] !== undefined
  ) {
    const n = Number((comparison as Record<string, unknown>)[name]);
    return Number.isFinite(n) ? n : 0;
  }
  const cell = s[name];
  const prev =
    typeof cell === "object" && cell !== null && "prev" in cell
      ? (cell as { prev?: unknown }).prev
      : undefined;
  const n = Number(prev);
  return Number.isFinite(n) ? n : 0;
}

export function bounceRate(stats: SiteStats): number {
  const visits = statNum(stats, "visits");
  return visits ? Math.min(1, statNum(stats, "bounces") / visits) : 0;
}

export function visitDur(stats: SiteStats): number {
  const visits = statNum(stats, "visits");
  return visits ? statNum(stats, "totaltime") / visits : 0;
}
