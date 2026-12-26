import { frontendOrigins } from '../frontend-origins';

/** The one path an application may receive authorization codes on. */
export const SSO_CALLBACK_PATH = '/api/auth/sso/callback';

export interface SsoClient {
  /** The application's exact origin. It doubles as the OpenID Connect client_id. */
  clientId: string;
  redirectUri: string;
}

export interface SsoConfig {
  issuer: string;
  clients: SsoClient[];
}

/**
 * Reads the registry of applications allowed to use single sign-on. Returns null when single
 * sign-on is not configured, which leaves every existing per-host sign-in exactly as it was.
 */
export function readSsoConfig(read: (key: string) => unknown): SsoConfig | null {
  const issuerValue = String(read('SSO_ISSUER') ?? '').trim();
  const clientValue = String(read('SSO_CLIENT_ORIGINS') ?? '').trim();
  if (!issuerValue) {
    if (clientValue) throw new Error('SSO_CLIENT_ORIGINS requires SSO_ISSUER');
    return null;
  }
  const [issuer] = frontendOrigins(issuerValue);
  if (!issuer) throw new Error('SSO_ISSUER must be an exact origin');
  const origins = frontendOrigins('', clientValue).filter((origin) => /^https?:/.test(origin));
  if (!origins.length) throw new Error('SSO_CLIENT_ORIGINS must list at least one application origin');
  // The sign-in host holds the central session itself; it never receives a code.
  if (origins.includes(issuer)) throw new Error('SSO_CLIENT_ORIGINS must not include SSO_ISSUER');
  return {
    issuer,
    clients: origins.map((origin) => ({
      clientId: origin,
      redirectUri: `${origin}${SSO_CALLBACK_PATH}`,
    })),
  };
}

/** Exact string equality only: no prefixes, wildcards, extra query strings or other paths. */
export function findSsoClient(config: SsoConfig, clientId: unknown, redirectUri: unknown) {
  return (
    config.clients.find(
      (client) => client.clientId === clientId && client.redirectUri === redirectUri,
    ) ?? null
  );
}
