"use client";

// The seller's card inventory, saved in this browser (IndexedDB).
// Each card keeps its photos, details, price checks over time, and sale info for profit tracking.

export type CardInfo = {
  cardName?: string;
  setName?: string | null;
  cardNumber?: string | null;
  rarity?: string | null;
  language?: string | null;
  isGraded?: boolean;
  grader?: string | null;
  grade?: string | null;
  condition?: string | null;
  flags?: string[];
  // Extra eBay item specifics the seller can fill in
  finish?: string | null; // Regular, Holo, Reverse Holo
  features?: string[]; // 1st Edition, Shadowless, Full Art…
  year?: string | null;
  glare?: boolean;
};

// How the eBay listing itself is set up.
export type ListingOptions = {
  description?: string;
  bestOffer?: boolean;
  quantity?: number;
};

export type PricePoint = { t: number; v: number };

export type Status = "draft" | "listed" | "sold";

export type SavedCard = {
  id: string;
  createdAt: number;
  front: string;
  back: string;
  extras?: string[]; // more photos: corners, edges, close-ups (front and back are always first)
  info: CardInfo;
  title: string;
  price: string; // asking price
  market: number | null; // latest market price
  marketSource?: string | null;
  history: PricePoint[];
  status: Status;
  listingUrl?: string;
  cost?: number | null; // what the seller paid
  soldPrice?: number | null;
  soldAt?: number | null;
  fees?: number | null;
  shipping?: number | null;
  listing?: ListingOptions;
};

const DB = "flipslab";
const STORE = "cards";
const EVENT = "flipslab:cards";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error);
  });
}

export async function allCards(): Promise<SavedCard[]> {
  try {
    const list = await tx<SavedCard[]>("readonly", (s) => s.getAll() as IDBRequest<SavedCard[]>);
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function putCard(card: SavedCard, notify = true, track = true) {
  try {
    await tx("readwrite", (s) => s.put(card));
    if (track) markDirty(card.id);
    if (notify) window.dispatchEvent(new Event(EVENT));
  } catch {}
}

// Writes run one at a time so fast typing never saves out of order.
// Other screens hear about the change once the last queued write lands.
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;
export function patchCard(id: string, patch: Partial<SavedCard>) {
  waiting++;
  const run = queue.then(async () => {
    const cur = (await allCards()).find((c) => c.id === id);
    if (cur) await putCard({ ...cur, ...patch }, false);
  });
  queue = run
    .catch(() => {})
    .finally(() => {
      waiting--;
      if (waiting === 0) window.dispatchEvent(new Event(EVENT));
    });
  return run;
}

export async function deleteCard(id: string) {
  try {
    await tx("readwrite", (s) => s.delete(id));
    markDeleted(id);
    window.dispatchEvent(new Event(EVENT));
  } catch {}
}

async function clearLocal() {
  try {
    await tx("readwrite", (s) => s.clear());
  } catch {}
}

/* ---------- Account sync ----------
   Cards always live in this browser first (fast, works offline). When signed in,
   every change is also pushed to the account, and opening the app pulls the account's
   cards down, so the same inventory shows up on every device. */

export type Account = { enabled: boolean; user: { id: string; email: string } | null };
export const ACCOUNT_EVENT = "flipslab:account";

let accountP: Promise<Account> | null = null;
export function getAccount(fresh = false): Promise<Account> {
  if (!accountP || fresh) {
    accountP = fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => ({ enabled: false, user: null }));
  }
  return accountP;
}

const ls = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
const readSet = (k: string) => new Set<string>(JSON.parse(ls.get(k) ?? "[]"));
const writeSet = (k: string, s: Set<string>) => ls.set(k, JSON.stringify([...s]));

function markDirty(id: string) {
  const d = readSet("fs_dirty");
  d.add(id);
  writeSet("fs_dirty", d);
  schedulePush();
}
function markDeleted(id: string) {
  const d = readSet("fs_dirty");
  d.delete(id);
  writeSet("fs_dirty", d);
  const x = readSet("fs_deleted");
  x.add(id);
  writeSet("fs_deleted", x);
  schedulePush();
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void push(), 800);
}

let pushing: Promise<void> | null = null;
export function push(): Promise<void> {
  if (pushing) return pushing.then(() => push());
  pushing = (async () => {
    const acct = await getAccount();
    if (!acct.user) return;
    const local = await allCards();
    for (const id of readSet("fs_dirty")) {
      const card = local.find((c) => c.id === id);
      const res = card
        ? await fetch("/api/cards", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ card }),
          }).catch(() => null)
        : null;
      if (!card || res?.ok) {
        const d = readSet("fs_dirty");
        d.delete(id);
        writeSet("fs_dirty", d);
      }
    }
    for (const id of readSet("fs_deleted")) {
      const res = await fetch(`/api/cards?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
      if (res?.ok) {
        const x = readSet("fs_deleted");
        x.delete(id);
        writeSet("fs_deleted", x);
      }
    }
  })().finally(() => {
    pushing = null;
  });
  return pushing;
}

let syncing: Promise<void> | null = null;
export function syncDown(): Promise<void> {
  if (syncing) return syncing;
  syncing = (async () => {
    const acct = await getAccount();
    if (!acct.user) return;
    const owner = ls.get("fs_owner") ?? "";
    if (owner && owner !== acct.user.id) {
      // Cards on this device belong to someone else's account: start clean.
      await clearLocal();
      writeSet("fs_dirty", new Set());
      writeSet("fs_deleted", new Set());
    } else if (!owner) {
      // Cards scanned before signing in move into the account.
      const d = readSet("fs_dirty");
      for (const c of await allCards()) d.add(c.id);
      writeSet("fs_dirty", d);
    }
    ls.set("fs_owner", acct.user.id);
    await push();

    const server: SavedCard[] = [];
    for (let offset = 0; ; offset += 5) {
      const res = await fetch(`/api/cards?offset=${offset}&limit=5`, { cache: "no-store" });
      if (!res.ok) return;
      const page = (await res.json()) as { cards: SavedCard[]; more: boolean };
      server.push(...page.cards);
      if (!page.more) break;
    }
    const dirty = readSet("fs_dirty");
    const ids = new Set(server.map((c) => c.id));
    for (const c of server) if (!dirty.has(c.id)) await putCard(c, false, false);
    for (const c of await allCards()) {
      if (!ids.has(c.id) && !dirty.has(c.id)) await tx("readwrite", (s) => s.delete(c.id)).catch(() => {});
    }
    window.dispatchEvent(new Event(EVENT));
  })()
    .catch(() => {})
    .finally(() => {
      syncing = null;
    });
  return syncing;
}

export async function signOut() {
  await push().catch(() => {});
  await fetch("/api/auth/logout", { method: "POST" });
  await clearLocal();
  writeSet("fs_dirty", new Set());
  writeSet("fs_deleted", new Set());
  ls.set("fs_owner", "");
  await getAccount(true);
  window.dispatchEvent(new Event(ACCOUNT_EVENT));
  window.dispatchEvent(new Event(EVENT));
}

export async function afterSignIn() {
  await getAccount(true);
  await syncDown();
  window.dispatchEvent(new Event(ACCOUNT_EVENT));
}

export function onCardsChange(fn: () => void) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

// eBay's fee for trading cards: 13.25% of the total plus $0.40 per order (estimate; seller can edit).
export const estimateFees = (sold: number) => Math.round((sold * 0.1325 + 0.4) * 100) / 100;

export function profitOf(c: SavedCard) {
  if (c.status !== "sold" || c.soldPrice == null) return null;
  return (c.soldPrice ?? 0) - (c.cost ?? 0) - (c.fees ?? 0) - (c.shipping ?? 0);
}

export const money = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD" });

// Shrinks a photo so it stores and uploads quickly.
export function shrinkImage(dataUrl: string, max = 900): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

// Looks up the current market price and adds it to the card's price history.
export async function checkPrice(card: SavedCard): Promise<SavedCard | null> {
  const res = await fetch("/api/price", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(card.info),
  });
  const info = await res.json();
  if (typeof info.market !== "number") return null;
  await queue; // let any pending edits land first
  const fresh = (await allCards()).find((c) => c.id === card.id) ?? card;
  const next: SavedCard = {
    ...fresh,
    market: info.market,
    marketSource: info.source ?? null,
    history: [...(fresh.history ?? []), { t: Date.now(), v: info.market }],
    price: fresh.price || info.market.toFixed(2),
  };
  await putCard(next);
  return next;
}
