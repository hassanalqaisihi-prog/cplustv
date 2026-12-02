export type OfflineNewsItem = {
  id: string | number;
  title: string;
  description?: string | null;
  fullContent?: string | null;
  imageUrl?: string | null;
  category?: string | null;
  contentType?: string | null;
  createdAt: Date | string | number;
  isInfographic?: boolean | null;
};

const DB_NAME = "cplus-tv-offline";
const STORE_NAME = "saved-news";
const FALLBACK_KEY = "cplus_saved_news_v1";

function normalized(item: OfflineNewsItem): OfflineNewsItem {
  return { ...item, id: String(item.id), createdAt: new Date(item.createdAt).toISOString() };
}

function fallbackRead(): OfflineNewsItem[] {
  try {
    const value = JSON.parse(localStorage.getItem(FALLBACK_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function fallbackWrite(items: OfflineNewsItem[]) {
  localStorage.setItem(FALLBACK_KEY, JSON.stringify(items.slice(0, 100)));
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

export async function readOfflineNews(): Promise<OfflineNewsItem[]> {
  const db = await openDb();
  if (!db) return fallbackRead();
  return new Promise((resolve) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result as OfflineNewsItem[]);
    request.onerror = () => resolve(fallbackRead());
  });
}

export async function saveOfflineNews(item: OfflineNewsItem): Promise<void> {
  const value = normalized(item);
  const db = await openDb();
  if (!db) {
    const items = fallbackRead().filter((entry) => String(entry.id) !== String(value.id));
    fallbackWrite([value, ...items]);
  } else {
    await new Promise<void>((resolve) => {
      const request = db.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME).put(value);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    });
  }
  if (navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({ type: "cplus-cache-news", item: value });
  }
  await registerSavedNewsSync();
}

export async function removeOfflineNews(id: string | number): Promise<void> {
  const db = await openDb();
  if (!db) {
    fallbackWrite(fallbackRead().filter((item) => String(item.id) !== String(id)));
    return;
  }
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME).delete(String(id));
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

export async function registerSavedNewsSync(): Promise<void> {
  if (typeof navigator === "undefined" || !navigator.serviceWorker) return;
  const registration = await navigator.serviceWorker.ready.catch(() => null);
  if (!registration) return;
  const syncManager = (registration as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }).sync;
  if (syncManager) await syncManager.register("cplus-saved-news").catch(() => undefined);
}
