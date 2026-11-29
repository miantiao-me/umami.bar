import { initLocale } from "./i18n.ts";
import type { MetrixEnv, MetrixEventPayload } from "./metrix.d.ts";
import {
  back,
  configured,
  ensureActiveTimer,
  initEndpoints,
  launchRefresh,
  loading,
  refresh,
  stale,
} from "./state.ts";
import { notchTree, panelTree, trayTree, widgetData, widgetSummary } from "./views.ts";

export async function scheduled(env: MetrixEnv): Promise<void> {
  initEndpoints(env);
  ensureActiveTimer();
  if (!env.reason || env.reason === "initial") await refresh();
  else launchRefresh();
}

export function render(env: MetrixEnv) {
  initEndpoints(env);
  const data = widgetData();
  return {
    tray: trayTree(),
    panel: panelTree(),
    notch: notchTree(data),
    widget: {
      small: widgetSummary("small", data),
      medium: widgetSummary("medium", data),
      large: widgetSummary("large", data),
    },
  };
}

export async function event(name: string, payload?: MetrixEventPayload): Promise<void> {
  if (name === "lifecycle" && payload?.type === "start") {
    await initLocale();
    return;
  }
  if (
    name === "system" &&
    payload?.type === "notification.click" &&
    payload.tag === "live-visitors"
  ) {
    back();
    await $metrix.panel?.open().catch(() => {});
    return;
  }
  if (
    name === "lifecycle" &&
    payload?.type === "expand" &&
    configured() &&
    stale() &&
    loading.value === 0
  ) {
    launchRefresh();
  }
}

export default { scheduled, render, event };
