import { describe, expect, it } from "vitest";
import { rankRelatedNews } from "./content";

describe("rankRelatedNews", () => {
  it("prioritizes the same editorial section, then shared meaningful keywords", () => {
    const now = new Date();
    const current = {
      id: 1,
      title: "مجلس المحافظة يعلن خطة دعم المدارس",
      description: "خطة جديدة لتطوير المدارس في المحافظة",
      category: "محليات",
      contentType: "تقرير",
      isInfographic: false,
      createdAt: now,
    };

    const ranked = rankRelatedNews(current, [
      {
        id: 2,
        title: "آخر الأخبار العامة",
        description: "تفاصيل متنوعة",
        category: "أخبار",
        contentType: "خبر",
        isInfographic: false,
        createdAt: now,
      },
      {
        id: 3,
        title: "خطة دعم المدارس تدخل حيز التنفيذ",
        description: "متابعة تطوير المدارس في المحافظة",
        category: "محليات",
        contentType: "تقرير",
        isInfographic: false,
        createdAt: now,
      },
      {
        id: 4,
        title: "أخبار محلية أخرى",
        description: "تفاصيل موجزة",
        category: "محليات",
        contentType: "خبر",
        isInfographic: false,
        createdAt: now,
      },
    ]);

    expect(ranked.map((item) => item.id)).toEqual([3, 4, 2]);
  });
});
