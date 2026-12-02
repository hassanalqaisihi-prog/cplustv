import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const assetsPath = new URL("../dist/public/assets/", import.meta.url);
const files = readdirSync(assetsPath);

function gzipKb(fileName) {
  return gzipSync(readFileSync(join(assetsPath.pathname, fileName))).length / 1024;
}

function findChunk(prefix) {
  const match = files.find(file => file.startsWith(prefix) && file.endsWith(".js"));
  if (!match) throw new Error(`لم يتم العثور على حزمة ${prefix} في إنتاج Vite.`);
  return match;
}

const budgets = [
  { label: "الحزمة الرئيسية", file: findChunk("index-"), maxKb: 360 },
  { label: "حزمة لوحة الإدارة المؤجلة", file: findChunk("Admin-"), maxKb: 120 },
  { label: "ورقة الأنماط", file: files.find(file => file.startsWith("index-") && file.endsWith(".css")), maxKb: 60 },
];

let failed = false;
for (const budget of budgets) {
  if (!budget.file) throw new Error(`لم يتم العثور على أصل ${budget.label}.`);
  const size = gzipKb(budget.file);
  const withinBudget = size <= budget.maxKb;
  console.log(`${withinBudget ? "✓" : "✗"} ${budget.label}: ${size.toFixed(1)}KB gzip (الحد ${budget.maxKb}KB)`);
  if (!withinBudget) failed = true;
}

if (failed) {
  console.error("تجاوزت إحدى الحزم ميزانية الأداء. راجع التحميل المؤجل أو الأصول الثقيلة قبل النشر.");
  process.exitCode = 1;
}
