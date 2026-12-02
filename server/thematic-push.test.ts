import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { filterPushSubscriptions } from "./content";

describe("Unified PWA notifications and thematic news contracts", () => {
  it("keeps omitted preferences opt-in while filtering only explicitly disabled recipients", () => {
    const subscriptions = [
      { endpoint: "a", breakingNewsEnabled: true, programAlertsEnabled: true, importantStreamAlertsEnabled: true },
      { endpoint: "b", breakingNewsEnabled: false, programAlertsEnabled: true, importantStreamAlertsEnabled: true },
      { endpoint: "c", breakingNewsEnabled: true, programAlertsEnabled: false, importantStreamAlertsEnabled: false },
      { endpoint: "legacy", breakingNewsEnabled: undefined, programAlertsEnabled: undefined, importantStreamAlertsEnabled: undefined },
    ];

    expect(filterPushSubscriptions(subscriptions, "breakingNews").map((s) => s.endpoint)).toEqual(["a", "c", "legacy"]);
    expect(filterPushSubscriptions(subscriptions, "programAlerts").map((s) => s.endpoint)).toEqual(["a", "b", "legacy"]);
    expect(filterPushSubscriptions(subscriptions, "importantStreamAlerts").map((s) => s.endpoint)).toEqual(["a", "b", "legacy"]);
  });

  it("exposes public thematic collection and taxonomy procedures", async () => {
    const { appRouter } = await import("./routers");
    expect(appRouter._def.procedures["newsCollection"]).toBeDefined();
    expect(appRouter._def.procedures["newsTaxonomy"]).toBeDefined();
  });

  it("preserves the three thematic routes and does not overlap the Lamma namespace", () => {
    const app = readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8");
    expect(app).toContain('path={"/topics/:slug"}');
    expect(app).toContain('path={"/provinces/:slug"}');
    expect(app).toContain('path={"/events/:slug"}');
    expect(app).toContain('path={"/lamma"}');
  });

  it("opens notification deep-links through the service worker", () => {
    const sw = readFileSync(resolve(process.cwd(), "client/public/sw.js"), "utf8");
    expect(sw).toContain("notificationclick");
    expect(sw).toContain("payload?.url");
    expect(sw).toContain("clients.openWindow");
  });
});

