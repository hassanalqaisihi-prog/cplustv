/**
 * محوّل خفيف يقدّم للكود القديم (المكتوب لـ Express) شكل req/res المألوف
 * فوق طلب Fetch القياسي في Cloudflare Workers.
 */
export interface ReqLike {
  headers: Record<string, string | undefined>;
  method: string;
  url: string;
  protocol: "http" | "https";
  hostname: string;
  ip: string;
  socket: { remoteAddress: string };
  get(name: string): string | undefined;
}

export interface CookieOptionsLike {
  path?: string;
  domain?: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none" | boolean;
  maxAge?: number;
}

export interface ResLike {
  setHeader(name: string, value: string | string[]): void;
  clearCookie(name: string, options?: CookieOptionsLike): void;
}

export function toReqLike(request: Request): ReqLike {
  const url = new URL(request.url);
  const headers: Record<string, string | undefined> = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "0.0.0.0";
  return {
    headers,
    method: request.method,
    url: url.pathname + url.search,
    protocol: url.protocol === "https:" ? "https" : "http",
    hostname: url.hostname,
    ip,
    socket: { remoteAddress: ip },
    get: (name: string) => headers[name.toLowerCase()],
  };
}

/** يجمع رؤوس الاستجابة (خصوصاً Set-Cookie) ليضيفها الـ Worker إلى الرد. */
export function createResLike(target: Headers): ResLike {
  return {
    setHeader(name, value) {
      const values = Array.isArray(value) ? value : [value];
      if (name.toLowerCase() === "set-cookie") values.forEach(v => target.append("Set-Cookie", v));
      else target.set(name, values.join(", "));
    },
    clearCookie(name, options = {}) {
      const parts = [`${name}=`, `Path=${options.path ?? "/"}`, "Max-Age=0", "Expires=Thu, 01 Jan 1970 00:00:00 GMT"];
      if (options.domain) parts.push(`Domain=${options.domain}`);
      if (options.secure || name.startsWith("__Host-")) parts.push("Secure");
      if (options.httpOnly !== false) parts.push("HttpOnly");
      const sameSite = options.sameSite === true ? "Strict" : options.sameSite ? String(options.sameSite) : "Lax";
      parts.push(`SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`);
      target.append("Set-Cookie", parts.join("; "));
    },
  };
}
