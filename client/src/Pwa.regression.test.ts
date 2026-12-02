import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const manifest = readFileSync(`${publicDir}manifest.json`, "utf8");
const serviceWorker = readFileSync(`${publicDir}sw.js`, "utf8");
const offlinePage = readFileSync(`${publicDir}offline.html`, "utf8");
const mainSource = readFileSync(fileURLToPath(new URL("./main.tsx", import.meta.url)), "utf8");

describe("CPlus TV PWA safeguards", () => {
  it("defines an installable Arabic standalone app with shortcuts", () => {
    expect(manifest).toContain('"display": "standalone"');
    expect(manifest).toContain('"start_url": "/"');
    expect(manifest).toContain('"dir": "rtl"');
    expect(manifest).toContain('"shortcuts"');
    expect(manifest).toContain("/icon-192.png");
    expect(manifest).toContain("/icon-512.png");
  });

  it("provides safe offline navigation while bypassing live APIs", () => {
    expect(serviceWorker).toContain('const PWA_CACHE = "cplus-pwa-v2"');
    expect(serviceWorker).toContain('"/offline.html"');
    expect(serviceWorker).toContain('url.pathname.startsWith("/api/")');
    expect(serviceWorker).toContain('caches.match("/offline.html")');
    expect(offlinePage).toContain("أنت غير متصل بالإنترنت");
  });

  it("registers the worker globally at application startup", () => {
    expect(mainSource).toContain('navigator.serviceWorker.register("/sw.js", { scope: "/" })');
  });
});
