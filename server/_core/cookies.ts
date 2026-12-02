import type { CookieOptionsLike, ReqLike } from "./httpShim";

function isSecureRequest(req: Pick<ReqLike, "protocol" | "headers">) {
  if (req.protocol === "https") return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;
  return forwardedProto.split(",").some(proto => proto.trim().toLowerCase() === "https");
}

export function getSessionCookieOptions(req: Pick<ReqLike, "protocol" | "headers">): CookieOptionsLike {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: isSecureRequest(req),
  };
}
