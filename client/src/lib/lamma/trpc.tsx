import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import superjson from "superjson";
import type { ReactNode } from "react";
import type { AppRouter } from "../../../../server/routers";

export const lammaTrpc = createTRPCReact<AppRouter>();

function getBaseUrl() {
  if (typeof window !== "undefined") return window.location.origin;
  if (process.env.VITE_API_URL) return process.env.VITE_API_URL;
  return "http://localhost:3000";
}

export function LammaTRPCProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5_000,
            retry: 1,
          },
        },
      }),
  );
  const [trpcClient] = useState(() =>
    lammaTrpc.createClient({
      links: [
        httpBatchLink({
          url: `${getBaseUrl()}/api/trpc`,
          transformer: superjson,
          fetch(url, options) {
            return fetch(url, {
              ...options,
              credentials: "include",
            });
          },
        }),
      ],
    }),
  );
  return (
    <lammaTrpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </lammaTrpc.Provider>
  );
}

export function useLammaAuth() {
  const utils = lammaTrpc.useUtils();
  const { data, isLoading } = lammaTrpc.lamma.auth.me.useQuery(undefined, {
    retry: false,
    staleTime: 2_000,
  });
  const logoutMutation = lammaTrpc.lamma.auth.logout.useMutation({
    onSuccess: () => {
      utils.lamma.auth.me.setData(undefined, { user: null });
    },
  });
  return {
    user: data?.user ?? null,
    isAuthenticated: Boolean(data?.user),
    isLoading,
    invalidate: () => utils.invalidate(),
    logout: () => logoutMutation.mutate(),
  };
}
