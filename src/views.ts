import { signal } from "@preact/signals";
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
  isLinux,
  isWideWindow,
  launchRefresh,
  listErr,
  liveTotal,
  loading,
  moveRows,
  notifyDraft,
  notifyError,
  openExternalURL,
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

interface MediaQuery {
  matches: boolean;
  addEventListener?: (type: "change", handler: () => void) => void;
  removeEventListener?: (type: "change", handler: () => void) => void;
}

const dark = signal(false);
const reducedMotion = signal(false);
let appearanceQuery: MediaQuery | null = null;
let motionQuery: MediaQuery | null = null;
let onAppearanceChange: (() => void) | null = null;
let onMotionChange: (() => void) | null = null;

export function initViews(): void {
  const match = (globalThis as { matchMedia?: (query: string) => MediaQuery }).matchMedia;
  if (typeof match !== "function") return;
  if (!appearanceQuery) {
    appearanceQuery = match("(prefers-color-scheme: dark)");
    dark.value = Boolean(appearanceQuery?.matches);
    onAppearanceChange = () => {
      dark.value = Boolean(appearanceQuery?.matches);
      if (typeof $metrix !== "undefined") $metrix.invalidate();
    };
    appearanceQuery?.addEventListener?.("change", onAppearanceChange);
  }
  if (!motionQuery) {
    motionQuery = match("(prefers-reduced-motion: reduce)");
    reducedMotion.value = Boolean(motionQuery?.matches);
    onMotionChange = () => {
      reducedMotion.value = Boolean(motionQuery?.matches);
      if (typeof $metrix !== "undefined") $metrix.invalidate();
    };
    motionQuery?.addEventListener?.("change", onMotionChange);
  }
}

export function disposeViews(): void {
  if (appearanceQuery && onAppearanceChange) {
    appearanceQuery.removeEventListener?.("change", onAppearanceChange);
  }
  if (motionQuery && onMotionChange) {
    motionQuery.removeEventListener?.("change", onMotionChange);
  }
  appearanceQuery = null;
  motionQuery = null;
  onAppearanceChange = null;
  onMotionChange = null;
}

initViews();

const K = {
  get canvas() {
    return dark.value ? "#0b0b0c" : "#fafafa";
  },
  get surface() {
    return dark.value ? "#121214" : "#ffffff";
  },
  get line() {
    return dark.value ? "#29292e" : "#dfdfe6";
  },
  get muted() {
    return dark.value ? "#a1a1aa" : "#62626d";
  },
  get hover() {
    return dark.value ? "#ffffff14" : "#1b1b2112";
  },
  get press() {
    return dark.value ? "#ffffff26" : "#1b1b2122";
  },
  get up() {
    return dark.value ? "#62d7ad" : "#107255";
  },
  get down() {
    return dark.value ? "#ff8b80" : "#bb3430";
  },
  get accent() {
    return dark.value ? "#5ca7ff" : "#2680eb";
  },
  get viewsBar() {
    return K.accent + "72";
  },
  get text() {
    return dark.value ? "#ededed" : "#1b1b21";
  },
} as const;

// Notch always renders on a fixed black hardware cutout regardless of host appearance.
const NOTCH = {
  text: "#ffffff",
  muted: "#a1a1aa",
  up: "#62d7ad",
  down: "#ff8b80",
  accent: "#5ca7ff",
  surface: "#ffffff14",
  hover: "#ffffff1f",
  press: "#ffffff33",
} as const;

const divider = () => C("Box", { height: 1, shrink: 0, background: K.line, fillWidth: true });
const verticalDivider = () =>
  C("Box", { width: 1, shrink: 0, background: K.line, fillHeight: true });
const digits = { fontFeatures: "tnum", singleLine: true };
const ellipsis = { singleLine: true, minWidth: 0, shrink: 1 };
const PRODUCT = "Umami";

function yDomainOf(...lists: readonly (readonly number[])[]): [number, number] {
  let max = 0;
  for (const list of lists) {
    for (const v of list) {
      if (Number.isFinite(v) && v > max) max = v;
    }
  }
  return [0, Math.max(1, max) * 1.08];
}

const GUT = 16;
const PANEL_W = 380;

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

function Sparkline({
  values,
  label,
  selected,
}: {
  values: number[];
  label: string;
  selected: boolean;
}) {
  if (values.length < 2) return C("Box", { width: 46, height: 20, shrink: 0 });
  return C("Chart", {
    type: "area",
    axes: false,
    grid: false,
    hover: false,
    appear: false,
    width: 46,
    height: 20,
    shrink: 0,
    strokeWidth: 1.25,
    yDomain: yDomainOf(values),
    label: label || tr("Visitors"),
    series: [
      {
        name: tr("Visitors"),
        color: selected ? K.accent : K.muted,
        fill: { from: 0.2, to: 0.01 },
        points: values.map((y, x) => ({ x, y })),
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
  const icon =
    props.busy && !reducedMotion.value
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
    "ButtonBase",
    {
      focusRingColor: K.accent,
      width: 30,
      height: 30,
      center: true,
      radius: 6,
      label: props.label,
      tooltip: props.label,
      disabled: !!props.busy,
      dimDisabled: false,
      disabledStyle: { opacity: 0.6 },
      cursor: props.busy ? "progress" : "pointer",
      hover: props.busy ? undefined : { background: K.hover },
      pressed: props.busy ? undefined : { background: K.press },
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
  kids.push(TX(props.label, ellipsis));
  if (props.icon && !props.iconFirst) kids.push(C(IconEl, { name: props.icon, size: 12 }));
  return C(
    "ButtonBase",
    {
      focusRingColor: K.accent,
      height: 30,
      padding: [0, 8],
      shrink: 1,
      minWidth: 0,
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

function actionButton(
  key: string,
  label: string,
  icon: string,
  onClick: () => void,
  { secondary = false, disabled = false } = {},
) {
  return C(
    "ButtonBase",
    {
      key,
      label,
      onClick,
      disabled,
      height: 30,
      padding: [0, 10],
      gap: 5,
      radius: 6,
      fontSize: 12,
      fontWeight: 500,
      background: secondary ? K.surface : K.text,
      textColor: secondary ? K.text : K.canvas,
      border: [1, secondary ? K.line : K.text],
      focusRingColor: K.accent,
      cursor: disabled ? "default" : "pointer",
      dimDisabled: false,
      disabledStyle: { opacity: 0.45 },
      hover: disabled ? undefined : secondary ? { background: K.hover } : { opacity: 0.88 },
      pressed: disabled ? undefined : secondary ? { background: K.press } : { opacity: 0.72 },
    },
    C(IconEl, { name: icon, size: 14 }),
    TX(label, { noWrap: true }),
  );
}

function retryButton(key = "retry") {
  return actionButton(key, tr("Try again"), ICON.refresh, launchRefresh, {
    disabled: loading.value > 0,
  });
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
  if (!ok && props.cur === 0) return C("Row", { ...base, textColor: K.muted }, TX("—"));
  if (!ok) return C("Row", { ...base, textColor: K.muted }, TX(tr("new"), { noWrap: true }));
  if (Math.abs(fraction) < 0.005) return C("Row", { ...base, textColor: K.muted }, TX("0%"));
  const good = fraction > 0 !== Boolean(props.worse);
  return C(
    "Row",
    {
      ...base,
      textColor: good ? K.up : K.down,
      label: fill(tr(fraction > 0 ? "up {p}" : "down {p}"), { p: percent(fraction) }),
    },
    C(IconEl, { name: fraction > 0 ? ICON.up : ICON.down, size: props.size ?? 10 }),
    TX(percent(fraction), { noWrap: true }),
  );
}

interface LiveProps {
  n: number | null;
  long?: boolean;
}

function Live(props: LiveProps) {
  const n = props.n;
  if (n === null) return null;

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
    C("Box", { width: 6, height: 6, radius: 3, background: n > 0 ? K.up : K.muted }),
    TX(props.long ? fill(tr("{n} online"), { n: count(n) }) : count(n), {
      fontFeatures: "tnum",
      noWrap: true,
      textColor: K.muted,
      fontWeight: n > 0 ? 500 : undefined,
    }),
  );
}

function showSettings(): void {
  page.value = "settings";
}

function RangeControl() {
  return C(
    "SegmentedBase",
    { key: "range", value: cfg.value.range, label: tr("Range"), onChange: setRange },
    C(
      "Part",
      { name: "track", gap: 2, alignItems: "center" },
      SPANS.map(({ label }, index) =>
        C(
          "Part",
          {
            name: "segment",
            index,
            key: label,
            label,
            center: true,
            width: 38,
            height: 26,
            radius: 6,
            cursor: "pointer",
            background: index === cfg.value.range ? K.hover : undefined,
            textColor: index === cfg.value.range ? K.text : K.muted,
            focusRingColor: K.accent,
            hover: { background: K.hover },
            pressed: { background: K.press },
          },
          TX(label, { ...digits, fontSize: 12, fontWeight: 500 }),
        ),
      ),
    ),
  );
}

function Header() {
  return C(
    "Column",
    { shrink: 0, gap: 0 },
    C(
      "Row",
      { padding: [10, 12, 10, 14], gap: 6, background: K.surface, alignItems: "center" },
      C(IconEl, { svg: BRAND, size: 17, color: K.accent }),
      TX(PRODUCT, { ...ellipsis, fontWeight: 500 }),
      C("Spacer"),
      C(RangeControl),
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
    divider(),
  );
}

function Headline(props: {
  primary: MetricCell;
  secondary: MetricCell;
  live: number | null;
  pending: boolean;
  available: boolean;
}) {
  const { primary, secondary, live, pending, available } = props;
  const value =
    primary.cur >= 1e4 && primary.cur < 1e5
      ? String(Math.round(primary.cur)).replace(/(\d+)(\d{3})$/, "$1,$2")
      : primary.value;
  return C(
    "Column",
    { gap: 4, shrink: 0 },
    C(
      "Row",
      { height: 17, alignItems: "center", gap: 6 },
      TX(primary.label, { fontSize: 12, textColor: K.muted }),
      C("Spacer"),
      C(Live, { n: live, long: true }),
    ),
    C(
      "Row",
      { height: 44, gap: 8, alignItems: "center" },
      pending
        ? skeleton(96, 29)
        : TX(available ? value : "—", {
            ...digits,
            minWidth: 0,
            shrink: 1,
            fontSize: value.length > 7 ? 27 : 37,
            letterSpacing: -1,
            fontWeight: 500,
            tooltip: available && value !== String(primary.cur) ? String(primary.cur) : undefined,
          }),
      available ? C(Delta, { cur: primary.cur, prev: primary.prev, size: 12 }) : null,
      C("Spacer"),
      C(
        "Column",
        { alignItems: "end", gap: 2, shrink: 0 },
        TX(secondary.label, { fontSize: 11, textColor: K.muted }),
        pending
          ? skeleton(42, 13)
          : TX(available ? secondary.value : "—", {
              ...digits,
              fontWeight: 500,
              tooltip:
                available && secondary.value !== String(secondary.cur)
                  ? String(secondary.cur)
                  : undefined,
            }),
      ),
    ),
  );
}

function plot() {
  return {
    height: 108,
    fillWidth: true,
    minWidth: 0,
    xKind: "time",
    hover: true,
    appear: !reducedMotion.value,
    focusRingColor: K.accent,
    axes: { x: true, y: false },
    grid: true,
    gridStyle: "dashed",
    xTicks: SPANS[cfg.value.range].hours ? 5 : 3,
    yTicks: 3,
    theme: { gridColor: K.line, appearDuration: reducedMotion.value ? 0 : 200 },
  };
}

function OrderMenu() {
  const custom = cfg.value.customOrder;
  const value = custom ? "custom" : "visitors";
  const items = [
    { value: "visitors", label: tr("Most Visitors First") },
    { value: "custom", label: tr("Your Order") },
  ];
  return C(
    "SelectBase",
    {
      key: "order",
      label: tr("Order"),
      value,
      onChange: (next: string) => setCustomOrder(next === "custom"),
    },
    C(
      "Part",
      {
        name: "trigger",
        tooltip: tr("Drag websites to put them in your order"),
        height: 26,
        padding: [0, 6],
        gap: 4,
        radius: 6,
        cursor: "pointer",
        focusRingColor: K.accent,
        textColor: K.muted,
        hover: { background: K.hover, textColor: K.text },
        pressed: { background: K.press },
      },
      C(IconEl, { name: custom ? ICON.grip : "ri:sort-desc", size: 13 }),
      TX(custom ? tr("in your order") : tr("by visitors"), { noWrap: true }),
      C(IconEl, { name: "ri:arrow-down-s-line", size: 13 }),
    ),
    C(
      "Part",
      { name: "popup", padding: 4, gap: 2, radius: 8, background: K.surface, border: [1, K.line] },
      items.map((item) =>
        C(
          "Part",
          {
            name: "item",
            key: item.value,
            value: item.value,
            label: item.label,
            height: 30,
            padding: [0, 8],
            gap: 6,
            radius: 6,
            alignItems: "center",
            fontSize: 12,
            textColor: K.text,
            cursor: "pointer",
            highlighted: { background: K.hover },
            pressed: { background: K.press },
          },
          TX(item.label, { grow: 1, noWrap: true }),
          item.value === value
            ? C(IconEl, { name: "ri:check-line", size: 14, color: K.accent })
            : C("Box", { width: 14 }),
        ),
      ),
    ),
  );
}

function Summary() {
  const [cur, prev, visitors, loaded] = totals.value;
  const pending = !loaded || !visible.value.length;
  const available = !pending && visible.value.every((site) => site.statsAvailable);
  const cells = metricCells({ cur, prev });
  const times = buckets.value;
  const hasTrend = visitors.length > 1 && visitors.length === times.length;
  return C(
    "Column",
    { padding: GUT, gap: 12, shrink: 0 },
    C(Headline, {
      primary: cells[0],
      secondary: cells[2],
      live: liveTotal.value,
      pending,
      available,
    }),
    pending
      ? skeleton(0, 108, { fillWidth: true })
      : !available || !hasTrend
        ? C(
            "Column",
            { height: 108, center: true, gap: 8, background: K.hover, radius: 6 },
            TX(tr("Some websites are unavailable"), { fontSize: 12, textColor: K.muted }),
            retryButton("retry-stats"),
          )
        : C("Chart", {
            ...plot(),
            type: "area",
            strokeWidth: 1.8,
            yDomain: yDomainOf(visitors),
            label: fill(tr("Visitors · {range}"), { range: tr(SPANS[cfg.value.range].long) }),
            series: [
              {
                name: tr("Visitors"),
                color: K.accent,
                fill: { from: 0.24, to: 0.01 },
                points: times.map((bucket, index) => ({ x: bucket.getTime(), y: visitors[index] })),
              },
            ],
          }),
  );
}

const selectedId = signal("");
function SiteRow({ s, selected }: { s: SiteRecord; selected: boolean; key?: string }) {
  const cur = s.cur.visitors ?? 0;
  const prev = s.prev.visitors ?? 0;
  const displayName = s.name || s.domain;
  const title = s.domain && s.domain !== s.name ? s.name + " · " + s.domain : displayName;
  const curText = count(cur);
  return C(
    "Row",
    {
      key: s.id,
      focusRingColor: K.accent,
      height: 38,
      padding: [0, 10],
      gap: 7,
      radius: 6,
      alignItems: "center",
      label: displayName,
      tooltip: title !== displayName ? title : undefined,
      cursor: "pointer",
      // The native List paints its own selection behind each custom row.
      textColor: K.text,
      background: selected ? (dark.value ? "#222226" : "#eaeaf0") : K.canvas,
      hover: { background: dark.value ? "#28282e" : "#e6e6ec" },
      pressed: { background: dark.value ? "#313138" : "#dcdce2" },
      onClick: () => {
        selectedId.value = s.id;
        openSite(s.id);
      },
    },
    C(IconEl, { name: "ri:global-line", size: 14, color: selected ? K.accent : K.muted }),
    TX(displayName, { ...ellipsis, grow: 1, fontWeight: 500 }),
    C(
      "Row",
      { width: 42, shrink: 0, alignItems: "center" },
      C("Spacer"),
      s.active === null ? TX("—", { textColor: K.muted }) : C(Live, { n: s.active }),
    ),
    !s.loaded
      ? skeleton(46, 14)
      : s.err
        ? C(
            "Box",
            { width: 46, height: 20, center: true, shrink: 0 },
            C(IconEl, { name: ICON.alert, size: 13, color: K.down, label: s.err, tip: s.err }),
          )
        : C(Sparkline, { values: s.visitors, label: displayName, selected }),
    C(
      "Column",
      { width: 54, shrink: 0, alignItems: "end" },
      !s.loaded
        ? skeleton(36, 10)
        : TX(s.statsAvailable ? curText : "—", {
            ...digits,
            fontSize: 12,
            fontWeight: 500,
            tooltip: s.statsAvailable && curText !== String(cur) ? String(cur) : undefined,
          }),
    ),
    C(
      "Column",
      { width: 56, shrink: 0, alignItems: "end" },
      !s.loaded
        ? skeleton(27, 9)
        : s.statsAvailable
          ? C(Delta, { cur, prev })
          : TX("—", { textColor: K.muted }),
    ),
  );
}

function SkeletonRow(props: { k: number }) {
  return C(
    "Row",
    { height: 38, padding: [0, 10], gap: 7, key: props.k, alignItems: "center" },
    skeleton(14, 14),
    skeleton(76, 11),
    C("Spacer"),
    skeleton(24, 10),
    skeleton(46, 14),
    skeleton(54, 10),
    skeleton(56, 9),
  );
}

function SiteFooter({ site }: { site: SiteRecord }) {
  return C(
    "Column",
    { gap: 0, shrink: 0 },
    divider(),
    C(
      "Row",
      {
        height: 42,
        padding: [0, 12, 0, GUT],
        gap: 8,
        alignItems: "center",
        fontSize: 11,
        textColor: K.muted,
      },
      TX(site.domain || site.name, { ...ellipsis, grow: 1 }),
      C(
        "ButtonBase",
        {
          key: "view-details",
          focusRingColor: K.accent,
          cursor: "pointer",
          label: tr("View details"),
          padding: [4, 6],
          radius: 6,
          hover: { background: K.hover },
          pressed: { background: K.press },
          onClick: () => openSite(site.id),
        },
        C(
          "Row",
          { gap: 6, alignItems: "center" },
          TX(tr("View details"), { noWrap: true }),
          TX("↵", { padding: [2, 5], radius: 4, background: K.hover }),
        ),
      ),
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
    props.error ? C(IconEl, { name: ICON.alert, size: 22, color: K.down }) : null,
    TX(props.title, { fontSize: 14, fontWeight: 600, textAlign: "center" }),
    TX(props.detail, { fontSize: 12, textColor: K.muted, textAlign: "center", lineHeight: 1.35 }),
    C(
      "Row",
      { gap: 8, margin: [10, 0, 0, 0] },
      listErr.value ? retryButton() : null,
      listErr.value && canOpenSettings.value
        ? actionButton("host-settings", tr("Open Settings"), ICON.settings, openHostSettings, {
            secondary: true,
          })
        : actionButton("open-settings", tr("Settings"), ICON.settings, showSettings, {
            secondary: !!listErr.value,
          }),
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
      divider(),
      C(
        "Column",
        { padding: [8, 8] },
        C("Row", { height: 32, alignItems: "center", padding: [0, 10] }, skeleton(70, 10)),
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
        "Row",
        { padding: [8, GUT], gap: 6, alignItems: "center" },
        C(IconEl, { name: ICON.alert, size: 14, color: K.down }),
        TX(listErr.value, {
          grow: 1,
          minWidth: 0,
          shrink: 1,
          fontSize: 12,
          textColor: K.muted,
        }),
        retryButton(),
      )
    : null;
  const selected = Math.max(
    0,
    vis.findIndex((site) => site.id === selectedId.value),
  );
  const list = C(
    "Column",
    { grow: 1, minHeight: 0, minWidth: 0, gap: 0 },
    C(
      "Row",
      {
        height: 40,
        padding: [0, 12, 0, 18],
        alignItems: "center",
        gap: 4,
        fontSize: 11,
        textColor: K.muted,
      },
      TX(tr("Websites"), { fontWeight: 500, fontSize: 13, textColor: K.text }),
      C("Spacer"),
      C(OrderMenu),
    ),
    C(
      "List",
      {
        key: "sites",
        focusRingColor: K.accent,
        focusRingOffset: -2,
        grow: 1,
        minHeight: 0,
        fillWidth: true,
        padding: [0, 8, 8, 8],
        label: tr("Websites"),
        value: selected,
        onChange: (index: number) => {
          if (vis[index]) selectedId.value = vis[index].id;
        },
        onSubmit: (index: number) => {
          if (vis[index]) openSite(vis[index].id);
        },
        onReorder: (rows: number[], to: number) => reorderVisible(vis, rows, to),
      },
      // Refresh mutates each record in place. Give Preact a new snapshot when the list updates.
      vis.map((s, index) => C(SiteRow, { s: { ...s }, selected: index === selected, key: s.id })),
    ),
    C(SiteFooter, { site: { ...vis[selected] } }),
  );
  if (isWideWindow.value)
    return [
      errBanner,
      C(
        "Row",
        { grow: 1, minHeight: 0, fillWidth: true, gap: 0 },
        C("Column", { width: 332, shrink: 0, minHeight: 0 }, C(Summary)),
        verticalDivider(),
        list,
      ),
    ];
  return [errBanner, C(Summary), divider(), list];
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
    { columns: 3, fillWidth: true, minWidth: 0, gapX: 12, gapY: 12 },
    cells.map((m, index) =>
      C(
        "Column",
        { gap: 2, minHeight: index < 3 ? 58 : 51, minWidth: 0, fillWidth: true, key: m.label },
        TX(m.label, {
          fontSize: 11,
          textColor: K.muted,
          singleLine: true,
          minWidth: 0,
          shrink: 1,
        }),
        !s.loaded
          ? [skeleton(48, index < 3 ? 21 : 15, { margin: [2, 0] }), skeleton(28, 9)]
          : [
              TX(m.value, {
                fontSize: index < 3 ? 21 : 15,
                fontWeight: index < 3 ? 600 : 500,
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
    return C("Box", { height: 148, radius: 6, background: K.hover });
  }
  return C(
    "Column",
    { gap: 6 },
    C(
      "Row",
      { height: 16, gap: 12, fontSize: 11, textColor: K.muted },
      legend(K.accent, tr("Visitors")),
      legend(K.viewsBar, tr("Views")),
      C("Spacer"),
    ),
    C("Chart", {
      type: "bar",
      ...plot(),
      barGap: 0.22,
      barRadius: 1.5,
      yDomain: yDomainOf(s.views, s.visitors),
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
        textColor: K.muted,
        padding: [0, 0, 2, 0],
      },
      TX(props.title, { grow: 1, textColor: K.text }),
      TX(props.unit),
    ),
    props.loading
      ? [0, 1, 2].map((i) =>
          C("Row", { key: i, height: 36, alignItems: "center" }, skeleton(160 - i * 36, 10)),
        )
      : !rows || rows.length === 0
        ? TX(tr("Nothing in this range"), { fontSize: 12, textColor: K.muted, padding: [4, 0] })
        : rows.map((m, i) => {
            const top = Math.max(Number(rows[0].y) || 0, 1);
            const share = Math.max(0, Math.min(100, ((Number(m.y) || 0) / top) * 100));
            const label = pathLabel(props.kind, m.x);
            const raw = String(m.x ?? "");
            const tip =
              props.kind === "country" && raw && label !== raw
                ? `${label} (${raw.toUpperCase()})`
                : label.length > 28
                  ? label
                  : undefined;
            return C(
              "Box",
              { key: `${props.k}-${i}`, height: 36, radius: 6 },
              C("Box", {
                absolute: true,
                height: 2,
                bottom: 2,
                left: 0,
                widthPercent: share,
                radius: 1,
                background: K.accent,
                opacity: 0.55,
              }),
              C(
                "Row",
                { fill: true, padding: [0, 0, 2, 0], gap: 8, alignItems: "center", fontSize: 12 },
                TX(label, {
                  singleLine: true,
                  minWidth: 0,
                  grow: 1,
                  shrink: 1,
                  ...(tip ? { tooltip: tip } : {}),
                }),
                TX(count(m.y), { fontFeatures: "tnum", fontWeight: 500, noWrap: true }),
              ),
            );
          }),
  );
}

interface AlertRowProps {
  err: string | null;
  retryKey?: string;
}

function AlertRow(props: AlertRowProps) {
  return props.err
    ? C(
        "Row",
        { gap: 6, alignItems: "center", fontSize: 12, textColor: K.muted },
        C(IconEl, { name: ICON.alert, size: 14, color: K.down }),
        TX(props.err, { grow: 1, minWidth: 0, shrink: 1 }),
        retryButton(props.retryKey ?? "retry-detail"),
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
  if (!s) return C(ListPage);
  const url = dashboardURL(s.id);
  const g = currentGen();
  return [
    C(Header),
    C(
      "Row",
      { padding: [6, 10, 0, 8] },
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
            onClick: () => openExternalURL(url),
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
      C(AlertRow, { err: s.err, retryKey: "retry-site" }),
      ...(isWideWindow.value
        ? [
            C(
              "Row",
              { gap: 20, alignItems: "start", fillWidth: true },
              C(
                "Column",
                { grow: 1, minWidth: 0, gap: 18 },
                !s.loaded || s.statsAvailable ? metricsGrid(s) : null,
                !s.loaded || s.seriesAvailable ? C(DetailChart, { s }) : null,
              ),
              C(
                "Column",
                { width: 280, shrink: 0, gap: 18 },
                C(AlertRow, { err: s.detailErr, retryKey: "retry-detail" }),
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
            !s.loaded || s.seriesAvailable ? C(DetailChart, { s }) : null,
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
      background: K.hover,
      center: true,
      alignSelf: "start",
      ...props,
    },
    C(IconEl, { svg: BRAND, size: 28, color: K.accent }),
  );
}

const section = (title: string, children: ReturnType<typeof C>[]) =>
  C(
    "Column",
    { gap: 10, shrink: 0, key: title || "top" },
    title ? TX(title, { fontSize: 11, fontWeight: 500, textColor: K.muted }) : null,
    ...children,
  );

function settingSwitch(props: {
  key: string;
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  // The 0.4.7 panel treats SwitchBase as a leaf. Keep the thumb above the track and let clicks pass through.
  return C(
    "Box",
    { width: 34, height: 20, shrink: 0 },
    C("SwitchBase", {
      ...props,
      fill: true,
      radius: 10,
      cursor: "pointer",
      focusRingColor: K.accent,
      background: props.value ? K.accent : dark.value ? "#686872" : "#868690",
      hover: { opacity: 0.86 },
      pressed: { opacity: 0.7 },
    }),
    C("Box", {
      absolute: true,
      ignoreInput: true,
      top: 3,
      left: props.value ? 17 : 3,
      width: 14,
      height: 14,
      radius: 7,
      background: props.value && dark.value ? K.canvas : "#ffffff",
    }),
  );
}

function settingSegments<T extends string>(props: {
  key: string;
  label: string;
  items: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const value = props.items.findIndex((item) => item.value === props.value);
  return C(
    "SegmentedBase",
    {
      key: props.key,
      label: props.label,
      value,
      alignSelf: "start",
      onChange: (index: number) => props.onChange(props.items[index].value),
    },
    C(
      "Part",
      { name: "track", padding: 2, gap: 2, radius: 8, background: K.hover },
      props.items.map((item, index) =>
        C(
          "Part",
          {
            name: "segment",
            key: item.value,
            index,
            label: item.label,
            height: 26,
            padding: [0, 10],
            radius: 6,
            cursor: "pointer",
            focusRingColor: K.accent,
            focusRingOffset: 0,
            background: index === value ? K.surface : undefined,
            textColor: index === value ? K.text : K.muted,
            hover: index === value ? { opacity: 0.86 } : { background: K.hover },
            pressed: { background: K.press },
          },
          TX(item.label, { fontSize: 12, fontWeight: 500, noWrap: true }),
        ),
      ),
    ),
  );
}

function SettingsPage() {
  if (!configured())
    return C(
      "Scroll",
      { key: "setup", grow: 1, minHeight: 0, fillWidth: true, padding: [24, GUT], gap: 6 },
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
            actionButton(
              "open-host-settings",
              tr("Open Settings"),
              ICON.settings,
              openHostSettings,
            ),
          )
        : null,
    );
  const all = ordered.value;
  const head = C(
    "Row",
    { padding: [12, 12, 4, 8] },
    C(TextButton, {
      k: "back",
      label: tr("Websites"),
      icon: ICON.back,
      iconFirst: true,
      onClick: back,
    }),
  );
  return [
    head,
    C(
      "Scroll",
      {
        key: "settings",
        grow: 1,
        minHeight: 0,
        fillWidth: true,
        padding: [4, GUT, GUT, GUT],
      },
      C(
        "Column",
        { gap: 20, shrink: 0, fillWidth: true, minWidth: 0 },
        C("Column", { gap: 4 }, TX(tr("Settings"), { fontSize: 17, fontWeight: 650 })),
        canTrayContent.value
          ? section(tr("Menu Bar"), [
              settingSegments({
                key: "tray-style",
                items: [
                  { label: tr("Count only"), value: "count" },
                  { label: tr("Count + 24h sparkline"), value: "sparkline" },
                ],
                value: cfg.value.trayStyle,
                label: tr("Menu bar style"),
                onChange: (trayStyle) => patchCfg({ trayStyle }),
              }),
            ])
          : null,
        section(tr("Notifications"), [
          C(
            "Row",
            { gap: 8, alignItems: "center" },
            TX(tr("Live visitor alerts"), { grow: 1, shrink: 1, minWidth: 0 }),
            settingSwitch({
              key: "notify-enabled",
              label: tr("Notify when live visitors exceed the threshold"),
              value: cfg.value.notifyEnabled,
              onChange: (value: boolean) => patchCfg({ notifyEnabled: value }),
            }),
          ),
          !isLinux() && canNotchActivity.value
            ? C(
                "Row",
                { gap: 8, alignItems: "center" },
                TX(tr("Notch spike alert"), { grow: 1, shrink: 1, minWidth: 0 }),
                settingSwitch({
                  key: "notch-spike-enabled",
                  label: tr("Show a Notch activity pill when live visitors exceed the threshold"),
                  value: cfg.value.notchSpikeAlert,
                  onChange: (value: boolean) => patchCfg({ notchSpikeAlert: value }),
                }),
              )
            : null,
          !isLinux() &&
          canNotchActivity.value &&
          cfg.value.notchSpikeAlert &&
          canNotchSetState.value
            ? C(
                "Row",
                { gap: 8, alignItems: "center" },
                TX(tr("Auto-expand Notch on spike"), { grow: 1, shrink: 1, minWidth: 0 }),
                settingSwitch({
                  key: "notch-spike-expand",
                  label: tr("Auto-expand Notch on spike"),
                  value: cfg.value.notchSpikeExpand,
                  onChange: (value: boolean) => patchCfg({ notchSpikeExpand: value }),
                }),
              )
            : null,
          TX(tr("Visitor threshold"), { fontSize: 12, textColor: K.muted }),
          C(
            "Row",
            { gap: 8, alignItems: "center" },
            C("TextInputBase", {
              height: 30,
              padding: [0, 9],
              radius: 6,
              fontSize: 13,
              fontFeatures: "tnum",
              textColor: K.text,
              background: K.surface,
              placeholderColor: K.muted,
              caretColor: K.accent,
              selectionColor: K.accent + "44",
              border: [1, notifyError.value ? K.down : K.line],
              invalid: !!notifyError.value,
              errorMessage: notifyError.value ? "threshold-error" : undefined,
              focusRingColor: notifyError.value ? K.down : K.accent,
              focused: { borderColor: notifyError.value ? K.down : K.accent },
              hover: { background: K.canvas },
              key: "notify-threshold",
              label: tr("Visitor threshold"),
              placeholder: "100",
              value: notifyDraft.value,
              grow: 1,
              shrink: 1,
              minWidth: 0,
              onChange: (value: string) => {
                notifyDraft.value = value;
                notifyError.value = "";
              },
              onSubmit: saveThreshold,
            }),
            actionButton("notify-save", tr("Save"), "ri:check-line", () => saveThreshold(), {
              disabled: notifyDraft.value === String(cfg.value.notifyThreshold),
            }),
          ),
          notifyError.value
            ? TX(notifyError.value, { key: "threshold-error", fontSize: 12, textColor: K.down })
            : null,
          TX(
            tr(
              "Notify once when the live total for visible websites exceeds the threshold. After it falls back to the threshold or below, notify again on the next rise.",
            ),
            { fontSize: 12, textColor: K.muted, lineHeight: 1.4 },
          ),
        ]),
        sites.value.length > 0
          ? section(tr("Websites"), [
              settingSegments({
                key: "order-mode",
                items: [
                  { label: tr("Most visitors first"), value: "visitors" },
                  { label: tr("Your order"), value: "custom" },
                ],
                value: cfg.value.customOrder ? "custom" : "visitors",
                label: tr("Order"),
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
                    focusRingColor: K.accent,
                    focusRingOffset: -2,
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
                        radius: 6,
                        alignItems: "center",
                        cursor: "grab",
                        background: K.canvas,
                        hover: { background: dark.value ? "#28282e" : "#e6e6ec" },
                        pressed: { background: dark.value ? "#313138" : "#dcdce2" },
                      },
                      C(IconEl, { name: ICON.grip, size: 14, color: K.muted }),
                      C(
                        "Column",
                        { grow: 1, shrink: 1, minWidth: 0, gap: 1 },
                        TX(s.name, { singleLine: true, minWidth: 0, shrink: 1 }),
                        TX(s.domain || "—", {
                          ...(s.domain.length > 25 ? { tooltip: s.domain } : {}),
                          fontSize: 12,
                          textColor: K.muted,
                          singleLine: true,
                          minWidth: 0,
                          shrink: 1,
                        }),
                      ),
                      settingSwitch({
                        key: "show-" + s.id,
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
    type: "Themed",
    props: {
      theme: dark.value ? "vantablack" : "white",
      background: K.canvas,
      fontSize: 13,
      textColor: K.text,
      preferredWidth: configured() && isWideWindow.value ? 760 : PANEL_W,
      preferredHeight: configured() ? 540 : 248,
      fill: true,
      minWidth: 0,
      minHeight: 0,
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
        Escape: () => {
          if (configured() && page.value !== "sites") back();
        },
      },
    },
    children: [
      {
        type: "Column",
        props: { safeArea: true, fill: true, minWidth: 0, minHeight: 0 },
        children,
      },
    ],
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
  live: number | null;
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
      list.every((site) => site.statsAvailable) &&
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
  return widgetText(`${fraction > 0 ? "↑" : "↓"}${percent(Math.abs(fraction))}`, {
    maxLines: 1,
    fontSize: 11,
    fontWeight: 500,
    color: good ? "success" : "error",
  });
}

const widgetLive = (n: number | null): TreeNode | null =>
  n !== null
    ? widgetText(`● ${fill(tr("{n} online"), { n: count(n) })}`, {
        fontSize: 11,
        fontWeight: 500,
        color: n > 0 ? "success" : "secondary",
        maxLines: 1,
      })
    : null;

function widgetTrend(d: WidgetData, height?: number): TreeNode {
  if (d.values.length < 2) return widgetNode("Box", { height: height ?? 30 });
  return widgetNode("Chart", {
    type: d.chart,
    ...(height ? { height } : {}),
    strokeWidth: 1.6,
    yDomain: yDomainOf(d.values),
    label: fill(tr("Visitors · {range}"), { range: tr(SPANS[cfg.value.range].long) }),
    series: [{ color: Math.max(...d.values) > 0 ? K.accent : "secondary", points: d.values }],
  });
}

const widgetRanks = (title: string, unit: string, rows: MetricRow[]): TreeNode =>
  widgetNode(
    "Column",
    { gap: 10 },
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
          widgetText(row.x || "—", { maxLines: 1 }),
          widgetNode("Spacer"),
          widgetText(count(row.y), { fontWeight: 500, maxLines: 1 }),
        ),
      ),
  );

export function widgetSummary(family: "small" | "medium" | "large", d: WidgetData): TreeNode {
  const windows = $metrix.platform === "windows";
  const square = windows ? family === "medium" : family === "small";
  const compact = windows && family === "small";
  const large = family === "large";
  const caption = { fontSize: 11, color: "secondary", maxLines: 1 };
  const heading = widgetNode(
    "Row",
    { gap: 5, alignItems: "center" },
    widgetNode("Icon", { svg: BRAND, size: 15, color: K.accent }),
    widgetText(square || compact || !d.ready ? d.title : PRODUCT, {
      fontSize: 12,
      fontWeight: 600,
      maxLines: 1,
    }),
    !square && !compact && d.ready && d.title !== PRODUCT ? widgetText(d.title, caption) : null,
    widgetNode("Spacer"),
    square || compact || !d.ready
      ? widgetText(SPANS[cfg.value.range].label, caption)
      : widgetLive(d.live),
  );
  if (!d.ready)
    return widgetNode(
      "Column",
      { gap: 0 },
      heading,
      widgetNode("Spacer"),
      widgetText(d.message, { color: "secondary", textAlign: "center" }),
      widgetNode("Spacer"),
    );
  const [first, ...rest] = d.metrics;
  const label = d.label || first.label;
  const main = widgetNode(
    "Column",
    { gap: 1, ...(square ? {} : { width: compact ? 122 : 134 }) },
    widgetText(square || compact ? label : label + " · " + SPANS[cfg.value.range].label, caption),
    widgetText(first.value, {
      fontSize: first.value.length > 7 ? 21 : large ? 30 : 26,
      fontWeight: 600,
      maxLines: 1,
    }),
    compact ? widgetLive(d.live) : square ? null : widgetDelta(first),
  );
  if (square)
    return widgetNode("Column", { gap: 5 }, heading, main, widgetTrend(d), widgetLive(d.live));
  const summary = widgetNode(
    "Row",
    { gap: 12, alignItems: "center" },
    main,
    widgetTrend(d, compact ? 48 : large ? 66 : 52),
  );
  if (compact) return widgetNode("Column", { gap: 7 }, heading, summary);
  const metrics = widgetNode(
    "Grid",
    { columns: 3, gap: 8 },
    (large ? rest : rest.slice(0, 3)).map((m) =>
      widgetNode(
        "Column",
        { gap: 1 },
        widgetText(m.label, caption),
        widgetNode(
          "Row",
          { gap: 4, alignItems: "center" },
          widgetText(m.value, { fontSize: large ? 14 : 13, fontWeight: 500, maxLines: 1 }),
          large ? widgetDelta(m) : null,
        ),
      ),
    ),
  );
  return widgetNode(
    "Column",
    { gap: large ? 11 : 8 },
    heading,
    summary,
    metrics,
    large && d.ranks && d.ranks.length > 1
      ? [widgetNode("Divider"), widgetRanks(d.rankTitle, d.rankUnit, d.ranks)]
      : null,
  );
}

const notchText = (text: string | number, props?: Record<string, unknown>): TreeNode =>
  widgetNode(
    "Text",
    { fontSize: 12, singleLine: true, textColor: NOTCH.text, ...props },
    String(text),
  );

const notchMark = (size: number): TreeNode =>
  widgetNode("Icon", {
    svg: BRAND,
    width: size,
    height: size,
    fontSize: size,
    textColor: NOTCH.text,
  });

function notchExpanded(d: WidgetData, live: number | null): TreeNode {
  if (!d.ready) {
    return widgetNode(
      "Column",
      { padding: [16, 12], fillWidth: true, alignItems: "center" },
      notchText(d.message, { textColor: NOTCH.muted, textAlign: "center", singleLine: false }),
    );
  }
  const spike =
    activeSpike.value && activeSpike.value.expiresAt > Date.now() ? activeSpike.value : null;
  return widgetNode(
    "Column",
    { gap: 12, padding: [10, 14], fillWidth: true },
    spike
      ? widgetNode(
          "ButtonBase",
          {
            label: tr("Traffic spike") + " · " + spike.siteName,
            gap: 8,
            padding: [6, 10],
            radius: 6,
            focusRingColor: NOTCH.accent,
            hover: { background: NOTCH.hover },
            pressed: { background: NOTCH.press },
            background: NOTCH.surface,
            alignItems: "center",
            fillWidth: true,
            cursor: "pointer",
            onClick: () => {
              openSite(spike.siteId);
              void $metrix.panel?.open().catch(() => {});
            },
          },
          notchText(tr("Traffic spike"), { fontSize: 11, fontWeight: 600, textColor: NOTCH.up }),
          notchText(spike.siteName, {
            fontSize: 12,
            fontWeight: 600,
            grow: 1,
            minWidth: 0,
            textColor: NOTCH.text,
          }),
          spike.topPage
            ? notchText(`${tr("Top page")}: ${pathLabel("path", spike.topPage)}`, {
                fontSize: 11,
                textColor: NOTCH.muted,
              })
            : null,
        )
      : null,
    widgetNode(
      "Row",
      { gap: 8, alignItems: "center", fillWidth: true },
      notchText(d.title, {
        fontSize: 13,
        fontWeight: 600,
        grow: 1,
        minWidth: 0,
        textColor: NOTCH.text,
      }),
      live === null
        ? null
        : notchText(fill(tr("{n} online"), { n: count(live) }), {
            fontSize: 11,
            textColor: live > 0 ? NOTCH.up : NOTCH.muted,
          }),
      notchText(SPANS[cfg.value.range].label, { fontSize: 11, textColor: NOTCH.muted }),
    ),
    widgetNode(
      "Grid",
      { columns: 3, gapX: 12, gapY: 8, fillWidth: true },
      d.metrics.slice(0, 3).map((m) =>
        widgetNode(
          "Column",
          { gap: 1, minWidth: 0 },
          notchText(m.value, {
            fontSize: 17,
            fontWeight: 650,
            fontFeatures: "tnum",
            textColor: NOTCH.text,
          }),
          notchText(m.label, { fontSize: 11, textColor: NOTCH.muted }),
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
          yDomain: yDomainOf(d.values),
          label: fill(tr("Visitors · {range}"), { range: tr(SPANS[cfg.value.range].long) }),
          series: [
            {
              name: d.metrics[0].label,
              color: NOTCH.accent,
              points: d.values.map((y, x) => ({ x, y: y || 0 })),
            },
          ],
        })
      : null,
  );
}

export function notchTree(d: WidgetData) {
  const live = d.live;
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
              textColor: live > 0 ? NOTCH.up : NOTCH.text,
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
    props: { text: label, fontSize: 12, fontWeight: 600, fontFeatures: "tnum" },
    children: [],
  });
  if (showChart) {
    const clean = series.map((y) => (Number.isFinite(y) ? y : 0));
    children.push({
      type: "Chart",
      props: {
        type: "area",
        width: 38,
        height: 16,
        strokeWidth: 1.5,
        yDomain: yDomainOf(clean),
        label: fill(tr("Visitors · {range}"), { range: tr(SPANS[0].long) }),
        series: [{ name: "24h", points: clean.map((y, x) => ({ x, y })) }],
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
  const ready = configured() && live !== null;
  const title = ready ? count(live) : "";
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
