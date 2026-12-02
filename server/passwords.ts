/**
 * تشفير كلمات المرور بـ PBKDF2-SHA256 عبر WebCrypto (مدعوم أصلاً في Cloudflare Workers).
 * عدد الدورات قابل للضبط عبر PASSWORD_ITERATIONS لأن خطة Workers المجانية تحدّ وقت المعالج لكل طلب.
 * الصيغة المخزّنة: pbkdf2v1$<iterations>$<saltHex>$<hashHex>
 */
const PREFIX = "pbkdf2v1";
const DEFAULT_ITERATIONS = 60_000;

function iterations(): number {
  const raw = Number((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.PASSWORD_ITERATIONS);
  return Number.isInteger(raw) && raw >= 10_000 && raw <= 600_000 ? raw : DEFAULT_ITERATIONS;
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function derive(password: string, saltHex: string, rounds: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: rounds }, key, 256);
  return toHex(new Uint8Array(bits));
}

/** مقارنة بزمن ثابت لتجنّب هجمات التوقيت. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const rounds = iterations();
  const salt = randomHex(16);
  return `${PREFIX}$${rounds}$${salt}$${await derive(password, salt, rounds)}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored || !stored.startsWith(`${PREFIX}$`)) return false;
  const [, roundsRaw, salt, expected] = stored.split("$");
  const rounds = Number(roundsRaw);
  if (!Number.isInteger(rounds) || !salt || !expected) return false;
  return constantTimeEqual(await derive(password, salt, rounds), expected);
}
