// نسخة احتياطية من قاعدة D1 على الإنترنت إلى مجلد backups/ (على قرص D عند تشغيله من D:\CPlusTV).
// التشغيل: pnpm db:backup   (يتطلب تسجيل الدخول مرة واحدة: npx wrangler login)
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
mkdirSync("backups", { recursive: true });
const output = join("backups", `cplustv-${stamp}.sql`);
execFileSync("npx", ["wrangler", "d1", "export", "cplustv", "--remote", "--output", output], { stdio: "inherit", shell: process.platform === "win32" });
console.log(`✔ حُفظت النسخة الاحتياطية في ${output}`);
