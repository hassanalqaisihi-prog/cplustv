import type { User } from "../../drizzle/schema";
import type { ReqLike, ResLike } from "./httpShim";

/**
 * سياق tRPC. لم يعد هناك مستخدمو Manus؛ الإدارة تُثبت بكوكي موقّع،
 * وحسابات الزوار هي حسابات لمّة (جلستها في كوكي خاص بها).
 */
export type TrpcContext = {
  req: ReqLike;
  res: ResLike;
  user: User | null;
};

export async function createContext(opts: { req: ReqLike; res: ResLike }): Promise<TrpcContext> {
  return { req: opts.req, res: opts.res, user: null };
}
