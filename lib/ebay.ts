// eBay connection helpers.
// Env (set in Vercel): EBAY_ENV ("sandbox" or "production"), EBAY_CLIENT_ID (App ID),
// EBAY_CLIENT_SECRET (Cert ID), EBAY_RUNAME (the RuName from eBay's User Tokens page).

import { cookies } from "next/headers";

const isSandbox = () => (process.env.EBAY_ENV ?? "sandbox") !== "production";
export const authHost = () => (isSandbox() ? "https://auth.sandbox.ebay.com" : "https://auth.ebay.com");
export const apiHost = () => (isSandbox() ? "https://api.sandbox.ebay.com" : "https://api.ebay.com");
export const ebaySite = () => (isSandbox() ? "https://sandbox.ebay.com" : "https://www.ebay.com");

export const SCOPES = [
  "https://api.ebay.com/oauth/api_scope",
  "https://api.ebay.com/oauth/api_scope/sell.inventory",
  "https://api.ebay.com/oauth/api_scope/sell.account",
].join(" ");

export function ebayConfig() {
  const clientId = process.env.EBAY_CLIENT_ID;
  const clientSecret = process.env.EBAY_CLIENT_SECRET;
  const ruName = process.env.EBAY_RUNAME;
  if (!clientId || !clientSecret || !ruName) return null;
  return { clientId, clientSecret, ruName };
}

const COOKIE = "fs_ebay";

// The seller's eBay refresh token is kept in an encrypted, http-only cookie on their own browser.
async function key() {
  const secret = process.env.EBAY_CLIENT_SECRET ?? "";
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`flipslab:${secret}`));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

const b64 = (buf: ArrayBuffer | Uint8Array) => Buffer.from(buf as ArrayBuffer).toString("base64url");

export async function saveRefreshToken(token: string, expiresInSec: number) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(token));
  (await cookies()).set(COOKIE, `${b64(iv)}.${b64(enc)}`, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.min(expiresInSec, 60 * 60 * 24 * 365),
  });
}

export async function readRefreshToken() {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  try {
    const [iv, data] = raw.split(".").map((s) => Buffer.from(s, "base64url"));
    const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await key(), data);
    return new TextDecoder().decode(dec);
  } catch {
    return null;
  }
}

export async function clearRefreshToken() {
  (await cookies()).delete(COOKIE);
}

function basicAuth(cfg: { clientId: string; clientSecret: string }) {
  return "Basic " + Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
}

export async function exchangeCode(code: string) {
  const cfg = ebayConfig();
  if (!cfg) throw new Error("eBay isn't set up yet");
  const res = await fetch(`${apiHost()}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: basicAuth(cfg), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: cfg.ruName }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error_description ?? "eBay sign-in failed");
  return json as { access_token: string; refresh_token: string; refresh_token_expires_in: number };
}

export async function accessToken() {
  const cfg = ebayConfig();
  const refresh = await readRefreshToken();
  if (!cfg || !refresh) return null;
  const res = await fetch(`${apiHost()}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: basicAuth(cfg), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, scope: SCOPES }),
  });
  if (!res.ok) return null;
  return ((await res.json()) as { access_token: string }).access_token;
}

export async function ebayFetch(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${apiHost()}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "content-language": "en-US",
      "accept-language": "en-US",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { ok: res.ok, status: res.status, body };
}

export function ebayError(body: unknown, fallback: string) {
  const errs = (body as { errors?: { message?: string; longMessage?: string }[] })?.errors;
  return errs?.[0]?.longMessage ?? errs?.[0]?.message ?? fallback;
}
