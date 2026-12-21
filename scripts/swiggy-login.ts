/**
 * One-time Swiggy sign-in (phone + OTP) for local development. Registers this app as an OAuth client,
 * runs PKCE through a localhost callback and saves refreshable tokens to the gitignored token file.
 *
 *   npm run swiggy:login            # opens the browser
 *   npm run swiggy:login -- --no-open
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import { config } from '../server/src/config.ts';
import { authorizeUrl, discover, exchangeCode, pkce, registerClient, SwiggyTokenFile } from '../server/src/swiggy/auth.ts';

const port = Number(process.env.SWIGGY_OAUTH_PORT ?? 8787);
const redirectUri = `http://localhost:${port}/callback`;
const resource = new URL(config.swiggyMcpUrl).origin;

const meta = await discover(config.swiggyMcpUrl);
const clientId = await registerClient(meta, redirectUri);
const { verifier, challenge, state } = pkce();
const url = authorizeUrl(meta, { clientId, redirectUri, challenge, state, resource });

const code = await new Promise<string>((resolve, reject) => {
  const timer = setTimeout(() => { server.close(); reject(new Error('Timed out after 10 minutes waiting for the Swiggy sign-in.')); }, 600_000);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', redirectUri);
    if (u.pathname !== '/callback') { res.writeHead(404).end(); return; }
    const done = (ok: boolean, msg: string) => {
      res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<p style="font:16px system-ui;margin:3rem">${msg}</p>`);
      clearTimeout(timer); server.close();
    };
    if (u.searchParams.get('state') !== state) { done(false, 'State mismatch. Start the sign-in again.'); reject(new Error('OAuth state mismatch')); return; }
    const err = u.searchParams.get('error');
    const c = u.searchParams.get('code');
    if (err || !c) { done(false, `Sign-in failed: ${err ?? 'no code'}`); reject(new Error(`Swiggy sign-in failed: ${err ?? 'no code'} ${u.searchParams.get('error_description') ?? ''}`)); return; }
    done(true, 'Signed in to Swiggy. You can close this tab.');
    resolve(c);
  });
  server.listen(port, '127.0.0.1');
  console.log(`\nOpen this link and sign in with your Swiggy phone number and OTP:\n\n  ${url}\n\nWaiting for the redirect to ${redirectUri} ...`);
  if (!process.argv.includes('--no-open')) {
    const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url.toString().replace(/&/g, '^&')]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url.toString()]];
    spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  }
});

const file = new SwiggyTokenFile(config.swiggyTokenFile);
const s = await exchangeCode(meta, { clientId, code, verifier, redirectUri, resource });
file.write(s);
console.log(`\nSaved Swiggy tokens to ${file.file} (gitignored). Access token expires ${s.expiresAt ? new Date(s.expiresAt).toISOString() : 'at an unstated time'}; refresh token ${s.refreshToken ? 'present' : 'absent'}.`);
