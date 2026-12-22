import { compileLayout } from "./layout";
import type { Workspace, Zone } from "./types";

const TOKEN_BYTES = 32;

export const newWebhookToken = () =>
  [...crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** Adds the finished zones of every layout with a webhook, and drops webhooks whose layout is gone. */
export function withCompiledWebhooks(workspace: Workspace) {
  const webhooks: Record<string, string> = {};
  const compiled: Record<string, Zone[]> = {};
  for (const layout of workspace.layouts) {
    const token = workspace.webhooks[layout.id];
    const setup = workspace.setups.find((item) => item.id === layout.setupId);
    if (!token || !setup) continue;
    webhooks[layout.id] = token;
    compiled[layout.id] = compileLayout(setup, layout).map(({ hmin, hmax, vmin, vmax, disabled }) => ({
      hmin,
      hmax,
      vmin,
      vmax,
      disabled,
    }));
  }
  return { ...workspace, webhooks, compiled };
}

export interface NamedWebhook {
  readonly name: string;
  readonly url: string;
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "") || "layout";

/** rest_command entries for Home Assistant's configuration.yaml. */
export function homeAssistantConfig(webhooks: readonly NamedWebhook[]): string {
  const used = new Set<string>();
  const entries = webhooks.map(({ name, url }) => {
    const base = `ambilight_layout_${slug(name)}`;
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
    used.add(key);
    // Switching includes a backup and reading the result back.
    return `  ${key}:\n    url: "${url}"\n    method: post\n    timeout: 30`;
  });
  return `rest_command:\n${entries.join("\n")}\n`;
}
