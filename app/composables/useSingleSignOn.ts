import { createDomainConfig, resolveHost, safeReturnPath } from "~/lib/product-domains";
import { signInUrl } from "~/lib/sso";

/**
 * Central sign-in for this host. `signInUrl` is null wherever the host keeps its own sign-in:
 * while single sign-on is off, on the sign-in host itself, and on preview deployments.
 */
export function useSingleSignOn() {
  const config = createDomainConfig(useRuntimeConfig().public.domains);
  const context = resolveHost(useRequestURL().host, config);
  return {
    onAuthHost: context.kind === "auth",
    mainOrigin: config.mainOrigin,
    signInUrl: (returnPath: string) => signInUrl(config.authOrigin, context.kind, returnPath),
    /** Leaves the sign-in page: resuming an application's sign-in is a server route, not a page. */
    continueTo: (value: unknown) => {
      const path = safeReturnPath(value);
      return navigateTo(path, { external: context.kind === "auth" && path.startsWith("/authorize?") });
    },
  };
}
