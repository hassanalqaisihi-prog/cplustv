import { NOT_ADMIN_ERR_MSG } from "@shared/const";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { SignJWT, jwtVerify } from "jose";
import { ADMIN_COOKIE_NAME, adminCookieSecret } from "@shared/adminAuth";
import type { User } from "../../drizzle/schema";
import type { TrpcContext } from "./context";
import { getSessionCookieOptions } from "./cookies";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

// ---------- جلسة الإدارة (اسم مستخدم/كلمة مرور) ----------
// كوكي HttpOnly موقّع بسرّ JWT_SECRET يُتحقق منه على الخادم في كل طلب.

export async function createAdminSessionCookie(req: TrpcContext["req"]): Promise<string> {
  const cookie = getSessionCookieOptions(req);
  const token = await new SignJWT({ admin: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(new TextEncoder().encode(adminCookieSecret()));
  return `${ADMIN_COOKIE_NAME}=${token}; Path=/; Max-Age=${30 * 24 * 3600}; SameSite=None; ${cookie.secure ? "Secure; " : ""}HttpOnly`;
}

function readAdminCookieHeader(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const entry = cookieHeader.split(";").map(p => p.trim()).find(p => p.startsWith(`${ADMIN_COOKIE_NAME}=`));
  if (!entry) return null;
  return decodeURIComponent(entry.slice(ADMIN_COOKIE_NAME.length + 1));
}

async function verifyAdminCookie(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(adminCookieSecret()));
    return payload.admin === true;
  } catch {
    return false;
  }
}

export async function isAdminRequest(ctx: TrpcContext): Promise<boolean> {
  if (ctx.user?.role === "admin") return true;
  const raw = readAdminCookieHeader(ctx.req.headers.cookie);
  return raw ? verifyAdminCookie(raw) : false;
}

/** مستخدم إداري ممثّل داخلياً حتى يعمل الكود الذي يقرأ ctx.user (سجل التدقيق مثلاً). */
const SITE_ADMIN: User = {
  id: 0,
  openId: "site-admin",
  name: "إدارة الموقع",
  email: null,
  loginMethod: "admin-cookie",
  role: "admin",
  createdAt: new Date(0),
  updatedAt: new Date(0),
  lastSignedIn: new Date(0),
};

const requireAdmin = t.middleware(async ({ ctx, next }) => {
  if (!(await isAdminRequest(ctx))) {
    throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
  return next({ ctx: { ...ctx, user: ctx.user ?? SITE_ADMIN } });
});

export const cplusAdminProcedure = t.procedure.use(requireAdmin);
export const adminProcedure = cplusAdminProcedure;
/** كان يعني «مستخدم Manus مسجّل»؛ صار يعني «مدير الموقع» لأن كل استخداماته إدارية. */
export const protectedProcedure = cplusAdminProcedure;
