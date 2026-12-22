import { expect, it } from "vitest";
import { compileLayout } from "./layout";
import { homeAssistantConfig, homeAssistantOrigin, newWebhookToken, withCompiledWebhooks } from "./webhooks";
import { createWorkspace } from "./workspace";

const TOKEN = "a".repeat(64);

it("sends the finished zones only for layouts with a webhook", () => {
  const workspace = createWorkspace();
  const [setup] = workspace.setups;
  const [layout] = workspace.layouts;
  if (!setup || !layout) throw new Error("the starter workspace is empty");
  const sent = withCompiledWebhooks({ ...workspace, webhooks: { [layout.id]: TOKEN, gone: "b".repeat(64) } });
  expect(sent.webhooks).toEqual({ [layout.id]: TOKEN });
  expect(Object.keys(sent.compiled)).toEqual([layout.id]);
  const zones = sent.compiled[layout.id];
  const leds = compileLayout(setup, layout);
  expect(zones).toHaveLength(leds.length);
  expect(leds[7]).toMatchObject(zones?.[7] ?? {});
});

it("creates tokens the server accepts", () => {
  expect(newWebhookToken()).toMatch(/^[0-9a-f]{64}$/);
  expect(newWebhookToken()).not.toBe(newWebhookToken());
});

it("avoids names that Home Assistant cannot resolve", () => {
  expect(homeAssistantOrigin("http://raspberrypi.local:8097")).toBe("http://127.0.0.1:8097");
  expect(homeAssistantOrigin("https://studio.example.org")).toBe("https://studio.example.org");
});

it("writes valid and unique names for Home Assistant", () => {
  const config = homeAssistantConfig([
    { name: "Präzise", url: "http://pi/hook/1" },
    { name: "präzise!", url: "http://pi/hook/2" },
  ]);
  expect(config).toContain('  ambilight_layout_praezise:\n    url: "http://pi/hook/1"\n    method: post');
  expect(config).toContain("  ambilight_layout_praezise_2:\n");
});
