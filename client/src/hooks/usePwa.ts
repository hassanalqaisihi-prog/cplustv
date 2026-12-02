import { useEffect, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

/**
 * Captures the browser's beforeinstallprompt event so the app can offer a
 * one-tap "Install CPlus TV" button, and provides a helper to trigger it.
 */
export function usePwa() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    // Standalone display = already installed (PWA or app).
    const onDisplayChange = () => setIsInstalled(window.matchMedia("(display-mode: standalone)").matches);
    window.addEventListener("beforeinstallprompt", onPrompt);
    const mq = window.matchMedia("(display-mode: standalone)");
    mq.addEventListener("change", onDisplayChange);
    onDisplayChange();
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      mq.removeEventListener("change", onDisplayChange);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    return outcome === "accepted";
  };

  return { canInstall: !!deferredPrompt, isInstalled, install };
}
