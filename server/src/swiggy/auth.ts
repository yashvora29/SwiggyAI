import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * OAuth 2.1 (PKCE, dynamic client registration, rotating refresh tokens) for Swiggy MCP, as documented at
 * https://mcp.swiggy.com/builders/docs/start/authenticate/. Tokens live in a local JSON file that is
 * gitignored (server/.data/). Nothing here is ever sent to the browser.
 */

export interface SwiggyOAuthState {
  /** Origin of the MCP server the tokens belong to, e.g. https://mcp.swiggy.com */
  resource: string;
  tokenEndpoint: string;
  clientId: string;
  redirectUri: string;
  accessToken: string;
  refreshToken: string | null;
  /** Epoch ms. Null when the server did not say. */
  expiresAt: number | null;
}

interface AuthServerMetadata { issuer: string; authorization_endpoint: string; token_endpoint: string; registration_endpoint?: string }
interface TokenResponse { access_token: string; refresh_token?: string; expires_in?: number; token_type?: string; scope?: string }

export class SwiggyAuthError extends Error {
  /** True when only a new phone + OTP sign-in can fix it (refresh token rejected or session revoked). */
  constructor(message: string, readonly needsLogin: boolean) { super(message); }
}

/** Reads `/.well-known/oauth-protected-resource`, then the authorization server's RFC 8414 metadata. */
export async function discover(mcpUrl: string): Promise<AuthServerMetadata> {
  const origin = new URL(mcpUrl).origin;
  const pr = await getJson<{ authorization_servers?: string[] }>(`${origin}/.well-known/oauth-protected-resource`);
  const issuer = new URL(pr.authorization_servers?.[0] ?? origin);
  // RFC 8414 puts the well-known segment before the issuer path; Swiggy also serves it at the origin root.
  for (const u of [`${issuer.origin}/.well-known/oauth-authorization-server${issuer.pathname.replace(/\/$/, '')}`, `${issuer.origin}/.well-known/oauth-authorization-server`]) {
    try { return await getJson<AuthServerMetadata>(u); } catch { /* try the next form */ }
  }
  throw new Error('Could not read Swiggy OAuth metadata.');
}

/** RFC 7591 dynamic client registration for a public (PKCE) client. */
export async function registerClient(meta: AuthServerMetadata, redirectUri: string): Promise<string> {
  if (!meta.registration_endpoint) throw new Error('Swiggy does not advertise dynamic client registration.');
  const res = await fetch(meta.registration_endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ client_name: 'CampusBite prototype', redirect_uris: [redirectUri], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: 'mcp:tools' }),
  });
  const body = await res.json().catch(() => ({})) as { client_id?: string; error_description?: string };
  if (!res.ok || !body.client_id) throw new Error(`Client registration failed (${res.status}): ${body.error_description ?? 'no client_id returned'}`);
  return body.client_id;
}

export function pkce() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), state: crypto.randomBytes(16).toString('base64url') };
}

export function authorizeUrl(meta: AuthServerMetadata, p: { clientId: string; redirectUri: string; challenge: string; state: string; resource: string }) {
  const u = new URL(meta.authorization_endpoint);
  u.search = new URLSearchParams({ response_type: 'code', client_id: p.clientId, redirect_uri: p.redirectUri, code_challenge: p.challenge, code_challenge_method: 'S256', state: p.state, scope: 'mcp:tools', resource: p.resource }).toString();
  return u;
}

/**
 * POST to the token endpoint. Swiggy documents a JSON body; standard OAuth uses form encoding. JSON is tried
 * first and form encoding only if the server rejects the format, so either server behaviour works.
 */
async function tokenRequest(endpoint: string, params: Record<string, string>): Promise<TokenResponse> {
  let res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(params) });
  if (res.status === 415 || (res.status === 400 && (await res.clone().json().catch(() => ({})) as { error?: string }).error === 'invalid_request')) {
    res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(params) });
  }
  const body = await res.json().catch(() => ({})) as TokenResponse & { error?: string; error_description?: string };
  if (!res.ok || !body.access_token) {
    const msg = `Swiggy token request failed (${res.status} ${body.error ?? ''}): ${body.error_description ?? 'no access_token'}`;
    // invalid_grant means the refresh token or code is dead: retrying will not help, the student must sign in again.
    throw new SwiggyAuthError(msg, body.error === 'invalid_grant' || res.status === 419);
  }
  return body;
}

export async function exchangeCode(meta: AuthServerMetadata, p: { clientId: string; code: string; verifier: string; redirectUri: string; resource: string }): Promise<SwiggyOAuthState> {
  const t = await tokenRequest(meta.token_endpoint, { grant_type: 'authorization_code', code: p.code, code_verifier: p.verifier, redirect_uri: p.redirectUri, client_id: p.clientId });
  return { resource: p.resource, tokenEndpoint: meta.token_endpoint, clientId: p.clientId, redirectUri: p.redirectUri, ...fromToken(t, null) };
}

function fromToken(t: TokenResponse, previousRefresh: string | null) {
  return { accessToken: t.access_token, refreshToken: t.refresh_token ?? previousRefresh, expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : null };
}

/** File-backed token store. Refresh tokens rotate, so every refresh is written back at once. */
export class SwiggyTokenFile {
  private refreshing: Promise<SwiggyOAuthState> | null = null;
  constructor(readonly file: string) {}

  exists() { return fs.existsSync(this.file); }
  read(): SwiggyOAuthState {
    if (!this.exists()) throw new SwiggyAuthError('Not signed in to Swiggy. Run `npm run swiggy:login`.', true);
    return JSON.parse(fs.readFileSync(this.file, 'utf8')) as SwiggyOAuthState;
  }
  write(s: SwiggyOAuthState) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(s, null, 2), { mode: 0o600 });
  }

  /** A usable access token, refreshed first if it expires within a minute. */
  async accessToken(): Promise<string> {
    const s = this.read();
    if (s.expiresAt !== null && s.expiresAt - Date.now() < 60_000 && s.refreshToken) return (await this.refresh()).accessToken;
    return s.accessToken;
  }

  /** One refresh at a time, so two requests never spend the same rotating refresh token. */
  refresh(): Promise<SwiggyOAuthState> {
    this.refreshing ??= (async () => {
      const s = this.read();
      if (!s.refreshToken) throw new SwiggyAuthError('Swiggy access token expired and there is no refresh token. Run `npm run swiggy:login`.', true);
      const t = await tokenRequest(s.tokenEndpoint, { grant_type: 'refresh_token', refresh_token: s.refreshToken, client_id: s.clientId });
      const next = { ...s, ...fromToken(t, s.refreshToken) };
      this.write(next);
      return next;
    })().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  /** `fetch` for the MCP transport: adds the bearer token, and on 401 refreshes once and retries. */
  fetch = async (url: string | URL, init?: RequestInit): Promise<Response> => {
    const send = (token: string) => {
      const headers = new Headers(init?.headers);
      headers.set('Authorization', `Bearer ${token}`);
      return fetch(url, { ...init, headers });
    };
    const res = await send(await this.accessToken());
    if (res.status === 419) throw new SwiggyAuthError('Swiggy revoked this session. Run `npm run swiggy:login` again.', true);
    if (res.status !== 401) return res;
    return send((await this.refresh()).accessToken);
  };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return await res.json() as T;
}
