type FocusTarget = {
  focus: () => void;
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
};

type FocusDocument = {
  getElementById: (id: string) => FocusTarget | null;
  querySelector: (selector: string) => FocusTarget | null;
  body: FocusTarget;
};

/**
 * يعيد التركيز بعد إغلاق بوابة أو نافذة إلى محتوى الصفحة، حتى في الصفحات التي
 * لا تملك مرساة #main-content مستقلة. نضيف tabindex=-1 عند الحاجة كي لا يدخل
 * العنصر في تسلسل Tab الطبيعي، لكنه يظل هدفًا صالحًا للتركيز البرمجي.
 */
export function restorePrimaryFocus(documentLike: FocusDocument): "main-content" | "main" | "body" {
  const namedMain = documentLike.getElementById("main-content");
  const main = namedMain ?? documentLike.querySelector("main");

  if (main) {
    if (main.getAttribute("tabindex") === null) main.setAttribute("tabindex", "-1");
    main.focus();
    return namedMain ? "main-content" : "main";
  }

  documentLike.body.focus();
  return "body";
}
