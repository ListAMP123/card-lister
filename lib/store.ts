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
};

export type PricePoint = { t: number; v: number };

export type Status = "draft" | "listed" | "sold";

export type SavedCard = {
  id: string;
  createdAt: number;
  front: string;
  back: string;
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

export async function putCard(card: SavedCard, notify = true) {
  try {
    await tx("readwrite", (s) => s.put(card));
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
    window.dispatchEvent(new Event(EVENT));
  } catch {}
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
export async function checkPrice(card: SavedCard) {
  const res = await fetch("/api/price", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(card.info),
  });
  const info = await res.json();
  if (typeof info.market !== "number") return false;
  const fresh = (await allCards()).find((c) => c.id === card.id) ?? card;
  await putCard({
    ...fresh,
    market: info.market,
    marketSource: info.source ?? null,
    history: [...(fresh.history ?? []), { t: Date.now(), v: info.market }],
    price: fresh.price || info.market.toFixed(2),
  });
  return true;
}
