import { h } from "preact";
import { C, renderRootChildren, type TreeNode } from "./bridge.ts";
import {
  bounceRate,
  change,
  count,
  duration,
  pathLabel,
  percent,
  SPANS,
  visitDur,
  type SiteStats,
} from "./format.ts";
import { fill, tr } from "./i18n.ts";
import { BRAND, ICON } from "./icons.ts";
import {
  activeSpike,
  back,
  buckets,
  canNotchActivity,
  canNotchSetState,
  canOpenSettings,
  canTrayContent,
  canTrayContentIcon,
  cfg,
  configured,
  currentGen,
  dashboardURL,
  isWideWindow,
  launchRefresh,
  listErr,
  liveTotal,
  loading,
  moveRows,
  notifyDraft,
  notifyError,
  openHostSettings,
  openSite,
  openSiteData,
  ordered,
  page,
  patchCfg,
  reorderVisible,
  saveThreshold,
  setCustomOrder,
  setOrder,
  setRange,
  sites,
  sparkline24h,
  toggleHidden,
  totals,
  visible,
  type MetricRow,
  type SiteRecord,
} from "./state.ts";

const K = {
  muted: "textMuted",
  faint: "textMuted",
  hover: "surfaceHover",
  press: "surfacePressed",
  up: "success",
  down: "danger",
  viewsBar: "accentSubtle",
  accent: "accent",
  text: "text",
} as const;

const GUT = 16;
const PANEL_W = 360;

export interface MetricCell {
  label: string;
  value: string;
  cur: number;
  prev: number;
  worse?: boolean;
}

const TX = (text: string | number, props?: Record<string, unknown>) =>
  C("Text", props ?? {}, String(text));

interface IconElProps {
  name?: string;
  svg?: string;
  size?: number;
  color?: string;
  label?: string;
  tip?: string;
}

function IconEl(props: IconElProps) {
  const size = props.size || 14;
  return C("Icon", {
    ...(props.name ? { name: props.name } : { svg: props.svg }),
    fontSize: size,
    width: size,
    height: size,
    shrink: 0,
    ...(props.color ? { textColor: props.color } : {}),
    label: props.label,
    tooltip: props.tip,
  });
}

const skeleton = (w: number, hgt: number, extra?: Record<string, unknown>) =>
  C("Box", { width: w, height: hgt, radius: 4, background: K.hover, ...extra });

interface SparklineProps {
  values?: number[];
  height?: number;
  width?: number;
  wide?: boolean;
  color?: string;
  label?: string;
  name?: string;
}

function Sparkline(props: SparklineProps) {
  const values = props.values ?? [];
  const hgt = props.height || 20;
  const sizing = props.width
    ? { width: props.width, shrink: 0 }
    : { grow: 1, minWidth: 0, fillWidth: true };
  if (values.length < 2) return C("Box", { height: hgt, ...sizing });
  const hi = Math.max(...values, 0);
  const color = hi === 0 ? K.faint : (props.color ?? K.accent);
  return C("Chart", {
    type: "area",
    axes: false,
    grid: false,
    curve: "monotone",
    height: hgt,
    strokeWidth: props.wide ? 1.75 : 1.5,
    label: props.label,
    ...sizing,
    series: [
      {
        name: props.name || "",
        color,
        fill: { from: 0.2, to: 0.02 },
        points: values.map((y, i) => ({ x: i, y })),
      },
    ],
  });
}

interface IconButtonProps {
  k: string;
  name: string;
  label: string;
  busy?: boolean;
  onClick: () => void;
}

function IconButton(props: IconButtonProps) {
  const icon = props.busy
    ? C("Icon", {
        name: props.name,
        fontSize: 15,
        width: 15,
        height: 15,
        shrink: 0,
        textColor: K.muted,
        label: props.label,
        keyframes: {
          duration: 900,
          repeat: -1,
          ease: "linear",
          frames: [
            { at: 0, rotate: 0 },
            { at: 1, rotate: 360 },
          ],
        },
      })
    : C(IconEl, { name: props.name, size: 15, color: K.muted });
  return C(
    "Column",
    {
      width: 28,
      height: 28,
      center: true,
      radius: 7,
      label: props.label,
      tooltip: props.label,
      cursor: "pointer",
      hover: { background: K.hover },
      pressed: { background: K.press },
      onClick: props.onClick,
      key: props.k,
    },
    icon,
  );
}

interface TextButtonProps {
  k: string;
  label: string;
  icon?: string;
  iconFirst?: boolean;
  tip?: string;
  onClick: () => void;
}

function TextButton(props: TextButtonProps) {
  const kids = [];
  if (props.icon && props.iconFirst) kids.push(C(IconEl, { name: props.icon, size: 14 }));
  kids.push(TX(props.label, { noWrap: true }));
  if (props.icon && !props.iconFirst) kids.push(C(IconEl, { name: props.icon, size: 12 }));
  return C(
    "Row",
    {
      padding: [4, 8],
      gap: 3,
      radius: 6,
      fontSize: 12,
      fontWeight: 500,
      alignItems: "center",
      textColor: K.muted,
      cursor: "pointer",
      hover: { background: K.hover, textColor: K.text },
      pressed: { background: K.press, textColor: K.text },
      label: props.label,
      tooltip: props.tip,
      onClick: props.onClick,
      key: props.k,
    },
    ...kids,
  );
}

interface DeltaProps {
  cur: number;
  prev: number;
  size?: number;
  worse?: boolean;
}

function Delta(props: DeltaProps) {
  const [fraction, ok] = change(props.cur, props.prev);
  const base = {
    gap: 1,
    alignItems: "center",
    fontSize: props.size || 11,
    fontWeight: 500,
    fontFeatures: "tnum",
  };
  if (!ok && props.cur === 0) return C("Row", { ...base, textColor: K.faint }, TX("—"));
  if (!ok) return C("Row", { ...base, textColor: K.faint }, TX(tr("new"), { noWrap: true }));
  if (Math.abs(fraction) < 0.005) return C("Row", { ...base, textColor: K.muted }, TX("0%"));
  const good = fraction > 0 !== Boolean(props.worse);
  return C(
    "Row",
    {
      ...base,
      textColor: good ? K.up : K.down,
      label: fill(tr(fraction > 0 ? "up {p}" : "down {p}"), { p: percent(fraction) }),
    },
    C(IconEl, { name: fraction > 0 ? ICON.up : ICON.down, size: 10 }),
    TX(percent(fraction), { noWrap: true }),
  );
}

interface LiveProps {
  n: number;
  long?: boolean;
}

function Live(props: LiveProps) {
  const n = props.n | 0;
  if (n <= 0 && !props.long) return null;
  return C(
    "Row",
    {
      gap: 5,
      alignItems: "center",
      fontSize: 11,
      tooltip: fill(
        tr(n === 1 ? "{n} visitor in the last 5 minutes" : "{n} visitors in the last 5 minutes"),
        { n },
      ),
    },
    C("Box", { width: 6, height: 6, radius: 3, background: n > 0 ? K.up : K.faint }),
    TX(props.long ? fill(tr("{n} online"), { n }) : String(n), {
      fontFeatures: "tnum",
      noWrap: true,
      textColor: n > 0 ? K.up : K.muted,
      fontWeight: n > 0 ? 500 : undefined,
    }),
  );
}

// Keep top-level handler identities stable across renders.
function rangeChanged(value: string): void {
  setRange(SPANS.findIndex((span) => span.label === value));
}

function showSettings(): void {
  page.value = "settings";
}

function Header() {
  return C(
    "Column",
    { gap: 0 },
    C(
      "Row",
      { padding: [12, 12, 8, GUT], gap: 4 },
      C("Segmented", {
        key: "range",
        options: SPANS.map((span) => span.label),
        value: SPANS[cfg.value.range].label,
        label: tr("Range"),
        onChange: rangeChanged,
      }),
      C("Spacer"),
      C(IconButton, {
        k: "refresh",
        name: ICON.refresh,
        label: tr("Refresh"),
        busy: loading.value > 0,
        onClick: launchRefresh,
      }),
      C(IconButton, {
        k: "settings",
        name: ICON.settings,
        label: tr("Settings"),
        onClick: showSettings,
      }),
    ),
    C("Divider"),
  );
}

function OrderMenu() {
  const custom = cfg.value.customOrder;
  return C("MenuButton", {
    key: "order",
    label: custom ? tr("in your order") : tr("by visitors"),
    tooltip: tr("Drag websites to put them in your order"),
    padding: [2, 5],
    gap: 3,
    radius: 5,
    alignItems: "center",
    hover: { background: K.hover, textColor: K.muted },
    menu: [
      {
        label: tr("Most Visitors First"),
        checked: !custom,
        onClick: () => setCustomOrder(false),
      },
      {
        label: tr("Your Order"),
        checked: custom,
        onClick: () => setCustomOrder(true),
      },
    ],
  });
}

function Summary() {
  const [cur, prev, visitors, active, loaded] = totals.value;
  const hasSites = sites.value.length > 0;
  return C(
    "Column",
    { padding: [12, GUT, 4, GUT], gap: 6 },
    C(
      "Row",
      { gap: 6 },
      TX(tr("Visitors"), { fontSize: 12, fontWeight: 500, textColor: K.muted }),
      C("Spacer"),
      C(Live, { n: active, long: true }),
    ),
    C(
      "Row",
      { alignItems: "end", gap: 10 },
      loaded && hasSites
        ? [
            TX(count(cur.visitors ?? 0), {
              fontSize: 30,
              fontWeight: 650,
              fontFeatures: "tnum",
              letterSpacing: -0.6,
              noWrap: true,
            }),
            C(
              "Row",
              { margin: [0, 0, 6, 0] },
              C(Delta, { cur: cur.visitors ?? 0, prev: prev.visitors ?? 0 }),
            ),
          ]
        : skeleton(96, 26, { margin: [6, 0, 4, 0] }),
      C("Spacer"),
      loaded && hasSites
        ? C(
            "Column",
            { alignItems: "end", margin: [0, 0, 5, 0] },
            C(
              "Row",
              { gap: 4, alignItems: "center" },
              TX(count(cur.pageviews ?? 0), { fontWeight: 600, fontFeatures: "tnum" }),
              TX(tr("views"), { textColor: K.muted }),
            ),
          )
        : null,
    ),
    C(
      "Row",
      { margin: [8, 0, 0, 0] },
      visitors.length > 1
        ? C(Sparkline, {
            values: visitors,
            height: 52,
            wide: true,
            label: fill(tr("Visitors · {range}"), { range: tr(SPANS[cfg.value.range].long) }),
            name: tr("Visitors"),
          })
        : skeleton(0, 52, { grow: 1, fillWidth: true, minWidth: 0 }),
    ),
  );
}

interface SiteRowProps {
  s: SiteRecord;
}

function SiteRow(props: SiteRowProps) {
  const s = props.s;
  return C(
    "Row",
    {
      key: s.id,
      padding: [10, 10],
      gap: 8,
      radius: 8,
      alignItems: "center",
      label: s.name,
      cursor: "pointer",
      hover: { background: K.hover },
      pressed: { background: K.press },
      onClick: () => openSite(s.id),
    },
    C(
      "Column",
      { grow: 1, shrink: 1, minWidth: 0, gap: 1 },
      C(
        "Row",
        { gap: 6, grow: 1, shrink: 1, minWidth: 0 },
        TX(s.name, {
          tooltip: s.name,
          grow: 1,
          fontWeight: 500,
          singleLine: true,
          minWidth: 0,
          shrink: 1,
        }),
        s.active > 0 ? C(Live, { n: s.active }) : null,
      ),
      TX(s.domain || "—", {
        tooltip: s.domain || "—",
        fontSize: 12,
        textColor: K.muted,
        singleLine: true,
        minWidth: 0,
        shrink: 1,
      }),
    ),
    !s.loaded
      ? skeleton(48, 20)
      : s.err && !s.cur.visitors
        ? C(IconEl, { name: ICON.alert, size: 13, color: K.down, label: s.err, tip: s.err })
        : C(Sparkline, {
            values: s.visitors,
            width: 48,
            height: 20,
            label: s.name,
            name: tr("Visitors"),
          }),
    C(
      "Column",
      { width: 58, shrink: 0, minWidth: 0, alignItems: "end", gap: 1 },
      !s.loaded
        ? [skeleton(32, 11, { margin: [2, 0] }), skeleton(24, 9, { margin: [2, 0] })]
        : [
            TX(count(s.cur.visitors ?? 0), {
              fontWeight: 600,
              fontFeatures: "tnum",
              singleLine: true,
              minWidth: 0,
            }),
            C(Delta, { cur: s.cur.visitors ?? 0, prev: s.prev.visitors ?? 0 }),
          ],
    ),
  );
}

interface SkeletonRowProps {
  k: number;
}

function SkeletonRow(props: SkeletonRowProps) {
  return C(
    "Row",
    { padding: [10, 10], gap: 8, key: props.k },
    C("Column", { grow: 1, shrink: 1, minWidth: 0, gap: 6 }, skeleton(120, 11), skeleton(80, 9)),
    skeleton(48, 20),
    C(
      "Column",
      { width: 58, shrink: 0, minWidth: 0, alignItems: "end", gap: 6 },
      skeleton(32, 11),
      skeleton(24, 9),
    ),
  );
}

interface ProblemProps {
  title: string;
  detail: string;
  error?: boolean;
}

function Problem(props: ProblemProps) {
  return C(
    "Column",
    { grow: 1, center: true, gap: 6, padding: [24, 32] },
    props.error ? C(IconEl, { name: ICON.alert, size: 22, color: "danger" }) : null,
    TX(props.title, { fontSize: 14, fontWeight: 600, textAlign: "center" }),
    TX(props.detail, { fontSize: 12, textColor: K.muted, textAlign: "center", lineHeight: 1.35 }),
    C(
      "Row",
      { gap: 8, margin: [10, 0, 0, 0] },
      listErr.value ? C("Button", { key: "retry", onClick: launchRefresh }, tr("Try again")) : null,
      listErr.value && canOpenSettings.value
        ? C("Button", { key: "host-settings", onClick: openHostSettings }, tr("Open Settings"))
        : null,
      C("Button", { key: "open-settings", onClick: showSettings }, tr("Settings")),
    ),
  );
}

function ListBody() {
  const vis = visible.value;
  if (listErr.value && sites.value.length === 0) {
    return C(Problem, {
      title: tr("Couldn't load your websites"),
      detail: listErr.value,
      error: true,
    });
  }
  if (sites.value.length === 0 && loading.value > 0) {
    return [
      C(Summary),
      C(
        "Column",
        { padding: [4, 6] },
        [0, 1, 2, 3].map((i) => C(SkeletonRow, { k: i })),
      ),
    ];
  }
  if (vis.length === 0) {
    return sites.value.length === 0
      ? C(Problem, {
          title: tr("No websites yet"),
          detail: tr("Add a website in Umami, and it shows up here."),
        })
      : C(Problem, {
          title: tr("Every website is hidden"),
          detail: tr("Choose the websites to show in Settings."),
        });
  }
  const errBanner = listErr.value
    ? C(
        "Column",
        { padding: [8, GUT], gap: 4 },
        TX(listErr.value, { fontSize: 12, textColor: K.muted }),
        C("Button", { onClick: launchRefresh }, tr("Try again")),
      )
    : null;
  const listHeader = C(
    "Row",
    {
      padding: [8, GUT, 2, GUT],
      gap: 2,
      alignItems: "center",
      fontSize: 11,
      fontWeight: 500,
      textColor: K.faint,
    },
    TX(tr("Websites")),
    C(OrderMenu),
    C("Spacer"),
    TX(tr("Visitors")),
  );
  const listEl = C(
    "List",
    {
      key: "sites",
      grow: 1,
      minHeight: 0,
      fillWidth: true,
      padding: [0, 6, 6, 6],
      label: tr("Websites"),
      onReorder: (rows: number[], to: number) => reorderVisible(vis, rows, to),
    },
    vis.map((s) => C(SiteRow, { s, key: s.id })),
  );
  if (isWideWindow.value) {
    return [
      errBanner,
      C(
        "Row",
        { grow: 1, minHeight: 0, fillWidth: true, gap: 0 },
        C("Column", { width: 320, shrink: 0, minHeight: 0 }, C(Summary)),
        C("Divider", { orientation: "vertical" }),
        C("Column", { grow: 1, minWidth: 0, minHeight: 0 }, listHeader, listEl),
      ),
    ];
  }
  return [errBanner, C(Summary), listHeader, listEl];
}

function ListPage() {
  return [C(Header), C(ListBody)];
}

function metricCells(s: { cur: SiteStats; prev: SiteStats }): MetricCell[] {
  const perVisit = (st: SiteStats): number => (st.visits ? (st.pageviews ?? 0) / st.visits : 0);
  const curVisitors = s.cur.visitors ?? 0;
  const prevVisitors = s.prev.visitors ?? 0;
  const curVisits = s.cur.visits ?? 0;
  const prevVisits = s.prev.visits ?? 0;
  const curPageviews = s.cur.pageviews ?? 0;
  const prevPageviews = s.prev.pageviews ?? 0;
  return [
    { label: tr("Visitors"), value: count(curVisitors), cur: curVisitors, prev: prevVisitors },
    { label: tr("Visits"), value: count(curVisits), cur: curVisits, prev: prevVisits },
    { label: tr("Views"), value: count(curPageviews), cur: curPageviews, prev: prevPageviews },
    {
      label: tr("Views per visit"),
      value: perVisit(s.cur).toFixed(1),
      cur: perVisit(s.cur),
      prev: perVisit(s.prev),
    },
    {
      label: tr("Bounce rate"),
      value: percent(bounceRate(s.cur)),
      cur: bounceRate(s.cur),
      prev: bounceRate(s.prev),
      worse: true,
    },
    {
      label: tr("Visit duration"),
      value: duration(visitDur(s.cur)),
      cur: visitDur(s.cur),
      prev: visitDur(s.prev),
    },
  ];
}

function metricsGrid(s: SiteRecord) {
  const cells = metricCells(s);
  return C(
    "Grid",
    { columns: 3, fillWidth: true, minWidth: 0, gapX: 12, gapY: 18 },
    cells.map((m) =>
      C(
        "Column",
        { gap: 3, minWidth: 0, fillWidth: true, key: m.label },
        TX(m.label, {
          fontSize: 11,
          textColor: K.muted,
          singleLine: true,
          minWidth: 0,
          shrink: 1,
        }),
        !s.loaded
          ? [skeleton(48, 16, { margin: [2, 0] }), skeleton(28, 9)]
          : [
              TX(m.value, {
                fontSize: 17,
                fontWeight: 600,
                fontFeatures: "tnum",
                singleLine: true,
                minWidth: 0,
                letterSpacing: -0.2,
              }),
              C(Delta, { cur: m.cur, prev: m.prev, worse: m.worse }),
            ],
      ),
    ),
  );
}

const legend = (color: string, label: string) =>
  C(
    "Row",
    { gap: 5, alignItems: "center" },
    C("Box", { width: 8, height: 8, radius: 2, background: color }),
    TX(label, { noWrap: true }),
  );

interface DetailChartProps {
  s: SiteRecord;
}

function DetailChart(props: DetailChartProps) {
  const s = props.s;
  const bks = buckets.value;
  if (bks.length === 0 || s.views.length !== bks.length || s.visitors.length !== bks.length) {
    return C("Box", { height: 150, radius: 8, background: K.hover });
  }
  return C(
    "Column",
    { gap: 8 },
    C(
      "Row",
      { gap: 12, fontSize: 11, textColor: K.muted },
      legend(K.accent, tr("Visitors")),
      legend(K.viewsBar, tr("Views")),
      C("Spacer"),
    ),
    C("Chart", {
      type: "bar",
      xKind: "time",
      height: 150,
      fillWidth: true,
      minWidth: 0,
      hover: true,
      label: tr(
        SPANS[cfg.value.range].hours ? "Visitors and views by hour" : "Visitors and views by day",
      ),
      series: [
        {
          name: tr("Views"),
          color: K.viewsBar,
          points: bks.map((b, i) => ({ x: b.getTime(), y: s.views[i] })),
        },
        {
          name: tr("Visitors"),
          color: K.accent,
          points: bks.map((b, i) => ({ x: b.getTime(), y: s.visitors[i] })),
        },
      ],
    }),
  );
}

interface BreakdownProps {
  k: string;
  title: string;
  unit: string;
  kind: string;
  rows: MetricRow[] | null;
  loading: boolean;
}

function Breakdown(props: BreakdownProps) {
  const rows = props.rows;
  return C(
    "Column",
    { gap: 4, key: props.k },
    C(
      "Row",
      {
        fontSize: 12,
        fontWeight: 500,
        textColor: K.faint,
        padding: [0, 0, 2, 0],
      },
      TX(props.title, { grow: 1 }),
      TX(props.unit),
    ),
    props.loading
      ? [0, 1, 2].map((i) =>
          C("Row", { key: i, height: 26, alignItems: "center" }, skeleton(160 - i * 36, 10)),
        )
      : !rows || rows.length === 0
        ? TX(tr("Nothing in this range"), { fontSize: 12, textColor: K.faint, padding: [4, 0] })
        : rows.map((m, i) => {
            const top = Math.max(Number(rows[0].y) || 0, 1);
            const share = Math.max(0, Math.min(100, ((Number(m.y) || 0) / top) * 100));
            return C(
              "Box",
              { key: i, height: 26 },
              C("Box", {
                absolute: true,
                top: 0,
                bottom: 0,
                left: 0,
                widthPercent: share,
                radius: 5,
                background: K.accent,
                opacity: 0.1,
              }),
              C(
                "Row",
                { fill: true, padding: [0, 8], gap: 8, alignItems: "center", fontSize: 12 },
                TX(pathLabel(props.kind, m.x), {
                  singleLine: true,
                  minWidth: 0,
                  grow: 1,
                  shrink: 1,
                  tooltip: String(m.x),
                }),
                TX(count(m.y), { fontFeatures: "tnum", textColor: K.muted, noWrap: true }),
              ),
            );
          }),
  );
}

interface AlertRowProps {
  err: string | null;
}

function AlertRow(props: AlertRowProps) {
  return props.err
    ? C(
        "Row",
        { gap: 6, alignItems: "center", fontSize: 12, textColor: K.muted },
        C(IconEl, { name: ICON.alert, size: 14, color: K.down }),
        TX(props.err, { grow: 1 }),
      )
    : null;
}

const BREAKDOWNS: ReadonlyArray<{
  k: "pages" | "referrers" | "countries";
  title: string;
  unit: string;
  kind: string;
}> = [
  { k: "pages", title: "Pages", unit: "Views", kind: "path" },
  { k: "referrers", title: "Referrers", unit: "Visitors", kind: "referrer" },
  { k: "countries", title: "Countries", unit: "Visitors", kind: "country" },
];

function SitePage() {
  const s = openSiteData.value;
  if (!s) {
    back();
    return null;
  }
  const url = dashboardURL(s.id);
  const g = currentGen();
  return [
    C(Header),
    C(
      "Row",
      { padding: [0, 10, 4, 8] },
      C(TextButton, {
        k: "back",
        label: tr("Websites"),
        icon: ICON.back,
        iconFirst: true,
        onClick: back,
      }),
      C("Spacer"),
      url
        ? C(TextButton, {
            k: "open",
            label: tr("Open in Umami"),
            icon: ICON.external,
            tip: url,
            onClick: () => $metrix.openURL(url),
          })
        : null,
    ),
    C(
      "Scroll",
      {
        key: `detail-${s.id}`,
        grow: 1,
        minHeight: 0,
        fillWidth: true,
        padding: [4, GUT, GUT, GUT],
        gap: 18,
      },
      C(
        "Column",
        { gap: 2 },
        C(
          "Row",
          { gap: 8, alignItems: "center" },
          TX(s.name, { fontSize: 17, fontWeight: 650, singleLine: true, minWidth: 0, shrink: 1 }),
          C(Live, { n: s.active, long: true }),
        ),
        s.domain
          ? TX(s.domain, {
              fontSize: 12,
              textColor: K.muted,
              singleLine: true,
              minWidth: 0,
              shrink: 1,
            })
          : null,
      ),
      C(AlertRow, { err: s.err }),
      ...(isWideWindow.value
        ? [
            C(
              "Row",
              { gap: 20, alignItems: "start", fillWidth: true },
              C(
                "Column",
                { grow: 1, minWidth: 0, gap: 18 },
                !s.loaded || s.statsAvailable ? metricsGrid(s) : null,
                s.seriesAvailable ? C(DetailChart, { s }) : null,
              ),
              C(
                "Column",
                { width: 280, shrink: 0, gap: 18 },
                C(AlertRow, { err: s.detailErr }),
                ...BREAKDOWNS.map((b) =>
                  C(Breakdown, {
                    k: b.k,
                    title: tr(b.title),
                    unit: tr(b.unit),
                    kind: b.kind,
                    rows: s[b.k],
                    loading: s.detailGen === g && s[b.k] === null && !s.detailErr,
                  }),
                ),
              ),
            ),
          ]
        : [
            !s.loaded || s.statsAvailable ? metricsGrid(s) : null,
            s.seriesAvailable ? C(DetailChart, { s }) : null,
            C(AlertRow, { err: s.detailErr }),
            ...BREAKDOWNS.map((b) =>
              C(Breakdown, {
                k: b.k,
                title: tr(b.title),
                unit: tr(b.unit),
                kind: b.kind,
                rows: s[b.k],
                loading: s.detailGen === g && s[b.k] === null && !s.detailErr,
              }),
            ),
          ]),
    ),
  ];
}

function Mark(props?: Record<string, unknown>) {
  return C(
    "Column",
    {
      width: 44,
      height: 44,
      radius: 11,
      background: "surfaceHover",
      center: true,
      alignSelf: "start",
      ...props,
    },
    C(IconEl, { svg: BRAND, size: 30, color: "text" }),
  );
}

const section = (title: string, children: ReturnType<typeof C>[]) =>
  C(
    "Column",
    { gap: 10, shrink: 0, key: title || "top" },
    title ? TX(title, { fontSize: 11, fontWeight: 500, textColor: K.faint }) : null,
    ...children,
  );

function SettingsPage() {
  const connected = configured();
  const all = ordered.value;
  const mode = cfg.value.customOrder ? 1 : 0;
  const head = connected
    ? C(
        "Row",
        { padding: [12, 12, 4, 8] },
        C(TextButton, {
          k: "back",
          label: tr("Websites"),
          icon: ICON.back,
          iconFirst: true,
          onClick: back,
        }),
      )
    : null;
  return [
    head,
    C(
      "Scroll",
      {
        key: "settings",
        grow: 1,
        minHeight: 0,
        fillWidth: true,
        padding: [connected ? 4 : 28, GUT, GUT, GUT],
      },
      C(
        "Column",
        { gap: 20, shrink: 0, fillWidth: true, minWidth: 0 },
        C(
          "Column",
          { gap: 4 },
          connected
            ? TX(tr("Settings"), { fontSize: 17, fontWeight: 650 })
            : [
                C(Mark, { margin: [0, 0, 12, 0] }),
                TX(tr("Connect to Umami"), { fontSize: 17, fontWeight: 650 }),
                TX(
                  tr(
                    "Set the API endpoint and either an API key or your self-hosted username and password in this dashboard's inputs.",
                  ),
                  { fontSize: 12, textColor: K.muted, lineHeight: 1.4 },
                ),
                canOpenSettings.value
                  ? C(
                      "Row",
                      { margin: [8, 0, 0, 0] },
                      C(
                        "Button",
                        {
                          key: "open-host-settings",
                          variant: "primary",
                          onClick: openHostSettings,
                        },
                        TX(tr("Open Settings")),
                      ),
                    )
                  : null,
              ],
        ),
        canTrayContent.value
          ? section(tr("Menu Bar"), [
              C("Segmented", {
                key: "tray-style",
                items: [
                  { label: tr("Count only"), value: "count" },
                  { label: tr("Count + 24h sparkline"), value: "sparkline" },
                ],
                value: cfg.value.trayStyle,
                label: tr("Menu bar style"),
                alignSelf: "start",
                onChange: (v: string) =>
                  patchCfg({ trayStyle: v === "count" ? "count" : "sparkline" }),
              }),
            ])
          : null,
        section(tr("Notifications"), [
          C(
            "Row",
            { gap: 8, alignItems: "center" },
            TX(tr("Live visitor alerts"), { grow: 1, shrink: 1, minWidth: 0 }),
            C("Switch", {
              key: "notify-enabled",
              label: tr("Notify when live visitors exceed the threshold"),
              shrink: 0,
              value: cfg.value.notifyEnabled,
              onChange: (value: boolean) => patchCfg({ notifyEnabled: value }),
            }),
          ),
          canNotchActivity.value
            ? C(
                "Row",
                { gap: 8, alignItems: "center" },
                TX(tr("Notch spike alert"), { grow: 1, shrink: 1, minWidth: 0 }),
                C("Switch", {
                  key: "notch-spike-enabled",
                  label: tr("Show a Notch activity pill when live visitors exceed the threshold"),
                  shrink: 0,
                  value: cfg.value.notchSpikeAlert,
                  onChange: (value: boolean) => patchCfg({ notchSpikeAlert: value }),
                }),
              )
            : null,
          canNotchActivity.value && cfg.value.notchSpikeAlert && canNotchSetState.value
            ? C(
                "Row",
                { gap: 8, alignItems: "center" },
                TX(tr("Auto-expand Notch on spike"), { grow: 1, shrink: 1, minWidth: 0 }),
                C("Switch", {
                  key: "notch-spike-expand",
                  label: tr("Auto-expand Notch on spike"),
                  shrink: 0,
                  value: cfg.value.notchSpikeExpand,
                  onChange: (value: boolean) => patchCfg({ notchSpikeExpand: value }),
                }),
              )
            : null,
          TX(tr("Visitor threshold"), { fontSize: 12, textColor: K.muted }),
          C(
            "Row",
            { gap: 8, alignItems: "center" },
            C("TextInput", {
              key: "notify-threshold",
              label: tr("Visitor threshold"),
              placeholder: "100",
              value: notifyDraft.value,
              grow: 1,
              shrink: 1,
              minWidth: 0,
              onChange: (value: string) => {
                notifyDraft.value = String(value);
                notifyError.value = "";
              },
              onSubmit: (value: string) => saveThreshold(value),
            }),
            C(
              "Button",
              { key: "notify-save", shrink: 0, onClick: () => saveThreshold() },
              TX(tr("Save")),
            ),
          ),
          notifyError.value ? TX(notifyError.value, { fontSize: 12, textColor: K.down }) : null,
          TX(
            tr(
              "Notify once when the live total for visible websites exceeds the threshold. After it falls back to the threshold or below, notify again on the next rise.",
            ),
            { fontSize: 12, textColor: K.muted, lineHeight: 1.4 },
          ),
        ]),
        connected && sites.value.length > 0
          ? section(tr("Websites"), [
              C("Segmented", {
                key: "order-mode",
                items: [
                  { label: tr("Most visitors first"), value: "visitors" },
                  { label: tr("Your order"), value: "custom" },
                ],
                value: mode ? "custom" : "visitors",
                label: tr("Order"),
                alignSelf: "start",
                onChange: (v: string) => setCustomOrder(v === "custom"),
              }),
              TX(tr("Drag websites to put them in your order, here or in the list."), {
                fontSize: 11,
                textColor: K.muted,
              }),
              C(
                "Column",
                { height: all.length * 48, shrink: 0, fillWidth: true, minWidth: 0 },
                C(
                  "List",
                  {
                    key: "all-sites",
                    margin: [0, -6],
                    label: tr("Websites"),
                    grow: 1,
                    minHeight: 0,
                    onReorder: (rows: number[], to: number) => setOrder(moveRows(all, rows, to)),
                  },
                  all.map((s) =>
                    C(
                      "Row",
                      {
                        key: s.id,
                        gap: 8,
                        height: 48,
                        shrink: 0,
                        padding: [0, 6],
                        radius: 8,
                        alignItems: "center",
                        cursor: "grab",
                      },
                      C(IconEl, { name: ICON.grip, size: 14, color: K.faint }),
                      C(
                        "Column",
                        { grow: 1, shrink: 1, minWidth: 0, gap: 1 },
                        TX(s.name, { singleLine: true, minWidth: 0, shrink: 1 }),
                        TX(s.domain || "—", {
                          tooltip: s.domain || "—",
                          fontSize: 12,
                          textColor: K.muted,
                          singleLine: true,
                          minWidth: 0,
                          shrink: 1,
                        }),
                      ),
                      C("Switch", {
                        value: !cfg.value.hidden.includes(s.id),
                        label: fill(tr("Show {name}"), { name: s.name }),
                        onChange: () => toggleHidden(s.id),
                      }),
                    ),
                  ),
                ),
              ),
            ])
          : null,
      ),
    ),
  ];
}

function App() {
  if (page.value === "settings") return C(SettingsPage);
  if (page.value === "site" && openSiteData.value) return C(SitePage);
  return C(ListPage);
}

export function panelTree(): TreeNode {
  const children = renderRootChildren(h(App, null));
  if (children.length === 0) {
    children.push({ type: "Text", props: { padding: 16 }, children: [tr("Loading Umami…")] });
  }
  return {
    type: "Column",
    props: {
      fontSize: 13,
      textColor: K.text,
      preferredWidth: isWideWindow.value ? 760 : PANEL_W,
      fill: true,
      minWidth: 0,
      minHeight: 0,
      safeArea: true,
      gap: 0,
      shortcuts: {
        "CmdOrCtrl+R": () => {
          if (configured()) launchRefresh();
        },
        "CmdOrCtrl+1": () => {
          if (configured()) setRange(0);
        },
        "CmdOrCtrl+2": () => {
          if (configured()) setRange(1);
        },
        "CmdOrCtrl+3": () => {
          if (configured()) setRange(2);
        },
        "CmdOrCtrl+4": () => {
          if (configured()) setRange(3);
        },
        "CmdOrCtrl+,": () => {
          if (configured()) page.value = "settings";
        },
        Escape: () => {
          if (configured() && page.value !== "sites") back();
        },
      },
    },
    children,
  };
}

export interface WidgetData {
  title: string;
  label: string;
  ready: boolean;
  message: string;
  metrics: MetricCell[];
  values: number[];
  chart: "area";
  live: number;
  ranks: MetricRow[];
  rankTitle: string;
  rankUnit: string;
}

export function widgetData(): WidgetData {
  const list = visible.value;
  const [cur, prev, visitors] = totals.value;
  return {
    title:
      list.length === 1
        ? list[0].domain || list[0].name || "Umami"
        : list.length > 1
          ? fill(tr("{n} websites"), { n: list.length })
          : "Umami",
    label: list.length > 1 ? tr("Visitors · sum") : "",
    ready:
      configured() &&
      list.length > 0 &&
      list.every((s) =>
        (["pageviews", "visitors", "visits"] as const).every((key) => Number.isFinite(s.cur[key])),
      ),
    message: !configured()
      ? tr("Open Umami to configure your websites.")
      : listErr.value ||
        (list.some((s) => s.err)
          ? tr("Couldn't load statistics. Open the dashboard to retry.")
          : loading.value > 0
            ? tr("Loading websites…")
            : tr("No websites to show. Open the dashboard to choose websites.")),
    // Aggregated totals contain counts, not the numerators for bounce rate or duration.
    metrics: metricCells({ cur, prev }).slice(0, 4),
    values: visitors,
    chart: "area",
    live: liveTotal.value,
    ranks: list
      .filter((s) => Number.isFinite(s.cur.visitors))
      .map((s) => ({ x: s.domain || s.name, y: s.cur.visitors ?? 0 }))
      .sort((a, b) => b.y - a.y),
    rankTitle: tr("Websites"),
    rankUnit: tr("Visitors"),
  };
}

type WidgetChild = TreeNode | string | null | undefined | false | WidgetChild[];

function widgetNode(
  type: string,
  props: Record<string, unknown> = {},
  ...children: WidgetChild[]
): TreeNode {
  const flat: Array<TreeNode | string> = [];
  const push = (items: WidgetChild[]): void => {
    for (const item of items) {
      if (Array.isArray(item)) push(item);
      else if (item !== null && item !== undefined && item !== false) flat.push(item);
    }
  };
  push(children);
  return { type, props, children: flat };
}

const widgetText = (text: string | number, props: Record<string, unknown> = {}): TreeNode =>
  widgetNode("Text", { fontSize: 12, ...props }, String(text));

function widgetDelta(metric: MetricCell): TreeNode {
  const [fraction, comparable] = change(metric.cur, metric.prev);
  if (!comparable) {
    return widgetText(metric.cur === 0 ? "—" : tr("new"), { fontSize: 11, color: "secondary" });
  }
  if (Math.abs(fraction) < 0.005) return widgetText("0%", { fontSize: 11, color: "secondary" });
  const good = fraction > 0 !== Boolean(metric.worse);
  return widgetText(`${fraction > 0 ? "↑ " : "↓ "}${percent(Math.abs(fraction))}`, {
    fontSize: 11,
    fontWeight: 500,
    color: good ? "success" : "error",
  });
}

const widgetPrimary = (metric: MetricCell, label: string, size: number): TreeNode =>
  widgetNode(
    "Column",
    { gap: 2 },
    widgetText(metric.value, { fontSize: size, fontWeight: 700, maxLines: 1 }),
    widgetNode(
      "Row",
      { gap: 6, alignItems: "center" },
      widgetText(label, { fontSize: 11, color: "secondary", maxLines: 1 }),
      widgetDelta(metric),
    ),
  );

const widgetMetric = (metric: MetricCell): TreeNode =>
  widgetNode(
    "Column",
    { gap: 2 },
    widgetText(metric.label, { fontSize: 11, color: "secondary", maxLines: 1 }),
    widgetNode(
      "Row",
      { gap: 5, alignItems: "center" },
      widgetText(metric.value, { fontSize: 15, fontWeight: 600, maxLines: 1 }),
      widgetDelta(metric),
    ),
  );

const widgetLive = (n: number): TreeNode | null =>
  Number.isFinite(n)
    ? widgetText(`● ${fill(tr("{n} online"), { n: count(n) })}`, {
        fontSize: 11,
        fontWeight: 500,
        color: n > 0 ? "success" : "secondary",
        maxLines: 1,
      })
    : null;

function widgetTrend(values: number[], type: "area", height?: number): TreeNode | null {
  if (!values || values.length < 2) return null;
  const step = Math.ceil(values.length / 60);
  const points: number[] = [];
  for (let i = 0; i < values.length; i += step) {
    points.push(values.slice(i, i + step).reduce((a, b) => a + (b || 0), 0));
  }
  return widgetNode("Chart", {
    type,
    ...(height ? { height } : {}),
    series: [{ color: Math.max(...points) > 0 ? "accent" : "secondary", points }],
  });
}

const widgetRanks = (title: string, unit: string, rows: MetricRow[]): TreeNode =>
  widgetNode(
    "Column",
    { gap: 7 },
    widgetNode(
      "Row",
      { gap: 6 },
      widgetText(title, { fontSize: 11, fontWeight: 600, color: "secondary" }),
      widgetNode("Spacer"),
      widgetText(unit, { fontSize: 11, color: "secondary" }),
    ),
    rows
      .slice(0, 3)
      .map((row) =>
        widgetNode(
          "Row",
          { gap: 8 },
          widgetText(row.x || "/", { maxLines: 1 }),
          widgetNode("Spacer"),
          widgetText(count(row.y), { fontWeight: 600 }),
        ),
      ),
  );

export function widgetSummary(family: "small" | "medium" | "large", d: WidgetData): TreeNode {
  const windows = $metrix.platform === "windows";
  const heading = widgetNode(
    "Row",
    { gap: 6, alignItems: "center" },
    widgetNode("Icon", { svg: BRAND, size: 14 }),
    widgetText(d.title, { fontSize: 13, fontWeight: 600, maxLines: 1 }),
    widgetNode("Spacer"),
    widgetText(SPANS[cfg.value.range].label, { fontSize: 11, fontWeight: 600, color: "secondary" }),
  );
  if (!d.ready) {
    return widgetNode(
      "Column",
      { gap: 0 },
      heading,
      widgetNode("Spacer"),
      widgetText(d.message, { color: "secondary", textAlign: "center" }),
      widgetNode("Spacer"),
    );
  }
  const [first, ...rest] = d.metrics;
  const label = d.label || first.label;
  const live = widgetLive(d.live);
  const metrics = (list: MetricCell[], cell: (m: MetricCell) => TreeNode) =>
    widgetNode(
      "Grid",
      { columns: windows ? Math.max(1, Math.min(3, list.length)) : 3, gap: 12 },
      list.map(cell),
    );
  if (windows && family === "small") {
    return widgetNode(
      "Column",
      { gap: 8 },
      heading,
      widgetNode(
        "Row",
        { gap: 12, alignItems: "center" },
        widgetNode("Column", { gap: 3, width: 112 }, widgetPrimary(first, label, 28), live),
        widgetTrend(d.values, d.chart),
      ),
    );
  }
  if (family === "small") {
    return widgetNode(
      "Column",
      { gap: 8 },
      heading,
      widgetNode("Column", { gap: 3 }, widgetPrimary(first, label, 30), live),
      widgetTrend(d.values, d.chart),
    );
  }
  if (family === "medium" && !windows) {
    return widgetNode(
      "Column",
      { gap: 10 },
      heading,
      widgetNode(
        "Row",
        { gap: 16, alignItems: "end" },
        widgetNode("Column", { gap: 3, width: 124 }, widgetPrimary(first, label, 30), live),
        widgetTrend(d.values, d.chart),
      ),
      metrics(rest.slice(0, 3), (m) =>
        widgetNode(
          "Column",
          { gap: 1 },
          widgetText(m.value, { fontSize: 13, fontWeight: 600, maxLines: 1 }),
          widgetText(m.label, { fontSize: 11, color: "secondary", maxLines: 1 }),
        ),
      ),
    );
  }
  return widgetNode(
    "Column",
    { gap: 12 },
    heading,
    widgetNode(
      "Row",
      { gap: 8, alignItems: "end" },
      widgetPrimary(first, label, 34),
      widgetNode("Spacer"),
      live,
    ),
    widgetTrend(d.values, d.chart),
    metrics(rest.slice(0, family === "medium" ? 3 : 6), widgetMetric),
    // A single row ranks nothing; the trend keeps its space instead.
    family === "large" && d.ranks && d.ranks.length > 1
      ? widgetNode(
          "Column",
          { gap: 10 },
          widgetNode("Divider"),
          widgetRanks(d.rankTitle, d.rankUnit, d.ranks),
        )
      : null,
  );
}

const notchText = (text: string | number, props?: Record<string, unknown>): TreeNode =>
  widgetNode("Text", { fontSize: 12, singleLine: true, ...props }, String(text));

const notchMark = (size: number): TreeNode =>
  widgetNode("Icon", { svg: BRAND, width: size, height: size, fontSize: size, textColor: "text" });

function notchExpanded(d: WidgetData, live: number | null): TreeNode {
  if (!d.ready) {
    return widgetNode(
      "Column",
      { padding: [16, 12], fillWidth: true, alignItems: "center" },
      notchText(d.message, { textColor: K.muted, textAlign: "center", singleLine: false }),
    );
  }
  const spike =
    activeSpike.value && activeSpike.value.expiresAt > Date.now() ? activeSpike.value : null;
  return widgetNode(
    "Column",
    { gap: 12, padding: [10, 14], fillWidth: true },
    spike
      ? widgetNode(
          "Row",
          {
            gap: 8,
            padding: [6, 10],
            radius: 8,
            background: K.hover,
            alignItems: "center",
            fillWidth: true,
            cursor: "pointer",
            onClick: () => {
              openSite(spike.siteId);
              void $metrix.panel?.open().catch(() => {});
            },
          },
          notchText(tr("Traffic spike"), { fontSize: 11, fontWeight: 600, textColor: K.up }),
          notchText(spike.siteName, { fontSize: 12, fontWeight: 600, grow: 1, minWidth: 0 }),
          spike.topPage
            ? notchText(`${tr("Top page")}: ${pathLabel("path", spike.topPage)}`, {
                fontSize: 11,
                textColor: K.muted,
              })
            : null,
        )
      : null,
    widgetNode(
      "Row",
      { gap: 8, alignItems: "center", fillWidth: true },
      notchText(d.title, { fontSize: 13, fontWeight: 600, grow: 1, minWidth: 0 }),
      live === null
        ? null
        : notchText(fill(tr("{n} online"), { n: count(live) }), {
            fontSize: 11,
            textColor: live > 0 ? K.up : K.muted,
          }),
      notchText(SPANS[cfg.value.range].label, { fontSize: 11, textColor: K.muted }),
    ),
    widgetNode(
      "Grid",
      { columns: 3, gapX: 12, gapY: 8, fillWidth: true },
      d.metrics
        .slice(0, 3)
        .map((m) =>
          widgetNode(
            "Column",
            { gap: 1, minWidth: 0 },
            notchText(m.value, { fontSize: 17, fontWeight: 650, fontFeatures: "tnum" }),
            notchText(m.label, { fontSize: 11, textColor: K.muted }),
          ),
        ),
    ),
    d.values && d.values.length > 1
      ? widgetNode("Chart", {
          type: d.chart,
          height: 56,
          fillWidth: true,
          axes: false,
          grid: false,
          hover: false,
          appear: false,
          series: [
            {
              name: d.metrics[0].label,
              color: K.accent,
              points: d.values.map((y, x) => ({ x, y: y || 0 })),
            },
          ],
        })
      : null,
  );
}

export function notchTree(d: WidgetData) {
  const live = Number.isFinite(d.live) ? d.live : null;
  const spike =
    canNotchActivity.value && activeSpike.value && activeSpike.value.expiresAt > Date.now()
      ? activeSpike.value
      : null;
  return {
    compact: {
      leading: notchMark(16),
      trailing:
        live === null
          ? null
          : notchText(count(live), {
              fontWeight: 650,
              fontFeatures: "tnum",
              textColor: live > 0 ? K.up : "text",
            }),
    },
    minimal: notchMark(15),
    expanded: $metrix.outputs?.().notch === "expanded" ? notchExpanded(d, live) : undefined,
    ...(spike ? { activity: { id: spike.id, expiresAt: spike.expiresAt } } : {}),
  };
}

function trayContentNode(live: number): TreeNode | undefined {
  if (!canTrayContent.value || cfg.value.trayStyle !== "sparkline") return undefined;
  const series = sparkline24h.value;
  const label = count(live);
  const showIcon = canTrayContentIcon.value;
  const showChart = series.length >= 2;
  const textW = Math.max(16, label.length * 8 + 4);
  const width = Math.min(240, Math.max(24, (showIcon ? 18 : 0) + textW + (showChart ? 42 : 0) + 6));
  const children: TreeNode[] = [];
  if (showIcon) {
    children.push({
      type: "Icon",
      props: { svg: BRAND, fontSize: 13, width: 13, height: 13 },
      children: [],
    });
  }
  children.push({
    type: "Text",
    props: { text: label, fontSize: 12, fontWeight: 600 },
    children: [],
  });
  if (showChart) {
    children.push({
      type: "Chart",
      props: {
        type: "area",
        width: 38,
        height: 16,
        strokeWidth: 1.5,
        series: [
          { name: "24h", points: series.map((y, x) => ({ x, y: Number.isFinite(y) ? y : 0 })) },
        ],
      },
      children: [],
    });
  }
  return {
    type: "Row",
    props: { width, height: 22, gap: 4, alignItems: "center" },
    children,
  };
}

export function trayTree() {
  const live = liveTotal.value;
  // Never show a count that wasn't loaded: a failed or pending list isn't zero visitors.
  const failed = configured() && Boolean(listErr.value) && sites.value.length === 0;
  const ready = configured() && sites.value.length > 0;
  const title = ready ? String(live) : "";
  const tooltip = ready
    ? fill(tr(live === 1 ? "{n} visitor online" : "{n} visitors online"), { n: live })
    : "Umami";
  const content = ready ? trayContentNode(live) : undefined;
  return {
    icon: `data:image/svg+xml,${encodeURIComponent(BRAND)}`,
    iconTemplate: true,
    title,
    ...(content ? { content } : {}),
    tooltip,
    error: failed ? listErr.value : "",
    menu: [
      { label: tr("Open Umami"), onClick: () => $metrix.togglePanel() },
      { label: tr("Refresh"), onClick: launchRefresh },
    ],
  };
}
