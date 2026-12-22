import { createLayout } from "./layout";
import { createFromTemplate, defaultScreen } from "./setup";
import type { Workspace } from "./types";

/** What a fresh installation starts with: a U-shaped strip and one layout per main mode. */
export function createWorkspace(): Workspace {
  const setup = createFromTemplate("u", "Leinwand mit U-Strip", defaultScreen());
  const layout = createLayout(setup, "Präzise");
  return {
    schema: 1,
    version: 0,
    currentSetupId: setup.id,
    activeLayoutId: null,
    wledCount: null,
    setups: [setup],
    layouts: [layout, createLayout(setup, "Vibe weich", "vibe")],
    webhooks: {},
  };
}
