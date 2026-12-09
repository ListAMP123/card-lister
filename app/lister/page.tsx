"use client";

import { useEffect, useState } from "react";

type Card = {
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
  confidence?: number;
  error?: string;
};

type PriceInfo = { market?: number | null; matchedSet?: string | null; source?: string | null; error?: string };

type Item = {
  id: number;
  front: string;
  back: string;
  busy: boolean;
  result?: Card;
  pricing?: boolean;
  priceInfo?: PriceInfo;
  title: string;
  price: string;
  posting?: boolean;
  posted?: string;
  postError?: string;
  postLink?: string;
};

type EbayStatus = { configured: boolean; connected: boolean; sandbox: boolean };

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });

// eBay titles max out at 80 characters.
function buildTitle(c: Card) {
  const bits = [
    c.cardName,
    c.cardNumber ? `#${c.cardNumber}` : null,
    c.setName,
    c.rarity,
    c.isGraded && c.grader ? `${c.grader} ${c.grade ?? ""}`.trim() : null,
    c.language && c.language.toLowerCase() !== "english" ? c.language : null,
    "Pokemon TCG",
  ].filter(Boolean);
  let title = bits.join(" ");
  if (title.length > 80) title = title.slice(0, 80).replace(/\s+\S*$/, "");
  return title;
}

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

export default function Lister() {
  const [items, setItems] = useState<Item[]>([]);
  const [pendingFront, setPendingFront] = useState<string | null>(null);
  const [ebay, setEbay] = useState<EbayStatus | null>(null);
  const [zip, setZip] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ebay/status")
      .then((r) => r.json())
      .then(setEbay)
      .catch(() => setEbay(null));
    try {
      setZip(localStorage.getItem("fs_zip") ?? "");
    } catch {}
    const flag = new URLSearchParams(window.location.search).get("ebay");
    if (flag === "connected") setNotice("eBay connected. You can post cards straight to eBay now.");
    if (flag === "declined") setNotice("eBay connection was cancelled.");
    if (flag === "error") setNotice("Couldn't connect to eBay. Try again.");
  }, []);

  function saveZip(v: string) {
    setZip(v);
    try {
      localStorage.setItem("fs_zip", v);
    } catch {}
  }

  async function disconnect() {
    await fetch("/api/ebay/disconnect", { method: "POST" });
    setEbay((e) => (e ? { ...e, connected: false } : e));
  }

  async function postToEbay(item: Item) {
    update(item.id, { posting: true, postError: undefined, postLink: undefined });
    try {
      const res = await fetch("/api/ebay/list", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: item.title, price: item.price, zip, front: item.front, back: item.back, card: item.result }),
      });
      const data = await res.json();
      if (data.url) update(item.id, { posting: false, posted: data.url });
      else update(item.id, { posting: false, postError: data.error ?? "Posting failed", postLink: data.link });
    } catch {
      update(item.id, { posting: false, postError: "Posting failed" });
    }
  }

  const update = (id: number, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  async function priceCheck(id: number, card: Card) {
    update(id, { pricing: true });
    try {
      const res = await fetch("/api/price", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(card),
      });
      const info: PriceInfo = await res.json();
      setItems((prev) =>
        prev.map((i) =>
          i.id === id
            ? {
                ...i,
                pricing: false,
                priceInfo: info,
                price: i.price || (info.market ? info.market.toFixed(2) : ""),
              }
            : i,
        ),
      );
    } catch {
      update(id, { pricing: false, priceInfo: { error: "Price check failed" } });
    }
  }

  // Photos come in front then back, one card at a time.
  async function addPhoto(file: File) {
    const data = await readFile(file);
    if (!pendingFront) {
      setPendingFront(data);
      return;
    }
    const id = Date.now();
    const item: Item = { id, front: pendingFront, back: data, busy: true, title: "", price: "" };
    setItems((prev) => [item, ...prev]);
    setPendingFront(null);

    let result: Card;
    try {
      const res = await fetch("/api/identify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ front: item.front, back: item.back }),
      });
      result = await res.json();
    } catch {
      result = { error: "Couldn't read this card. Try a clearer photo." };
    }
    update(id, { busy: false, result, title: result.error ? "" : buildTitle(result) });
    if (!result.error && result.cardName) priceCheck(id, result);
  }

  function exportCsv() {
    const ready = items.filter((i) => i.title && i.price);
    const header = ["Title", "Price", "Condition", "Set", "Card Number", "Quantity"];
    const rows = ready.map((i) =>
      [i.title, i.price, i.result?.condition ?? "", i.result?.setName ?? "", i.result?.cardNumber ?? "", "1"]
        .map(csvCell)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `flipslab-batch-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  const readyCount = items.filter((i) => i.title && i.price).length;

  return (
    <main className="page">
      <h2>
        List your <span className="grad-text">cards</span>
      </h2>
      <p className="muted">Take a front photo, then a back photo, for each card.</p>

      {notice && (
        <p className="panel" style={{ marginTop: 16, padding: 14 }}>
          {notice}
        </p>
      )}

      {ebay?.configured && (
        <div className="panel toolbar" style={{ marginTop: 16, padding: 16 }}>
          <div>
            <b>eBay</b>{" "}
            {ebay.connected ? <span className="good">● Connected</span> : <span className="muted">Not connected</span>}
            {ebay.sandbox && <span className="muted"> · test mode</span>}
          </div>
          <div className="row" style={{ alignItems: "center", flex: "0 1 auto" }}>
            {ebay.connected ? (
              <>
                <div style={{ minWidth: 150 }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    placeholder="Ship-from ZIP"
                    value={zip}
                    onChange={(e) => saveZip(e.target.value.replace(/\D/g, ""))}
                  />
                </div>
                <button className="btn ghost small" onClick={disconnect}>
                  Disconnect
                </button>
              </>
            ) : (
              <a className="btn small" href="/api/ebay/connect">
                Connect eBay
              </a>
            )}
          </div>
        </div>
      )}

      <label className="drop">
        <div className="cam">📷</div>
        <div className="muted">Next photo</div>
        <div className="which">{pendingFront ? "BACK of the card" : "FRONT of the card"}</div>
        <div className="muted" style={{ marginTop: 8 }}>Tap to take or choose a photo</div>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) addPhoto(f);
            e.target.value = "";
          }}
        />
      </label>

      {items.length > 0 && (
        <div className="toolbar">
          <span className="muted">
            {items.length} card{items.length === 1 ? "" : "s"} · {readyCount} ready to list
          </span>
          <button className="btn small" disabled={readyCount === 0} onClick={exportCsv}>
            Download eBay batch (CSV)
          </button>
        </div>
      )}

      {items.map((item) => (
        <div key={item.id} className="panel card-row">
          <img src={item.front} alt="Card front" />
          <img src={item.back} alt="Card back" />
          <div className="info">
            {item.busy && <p className="muted">Reading card…</p>}
            {item.result?.error && <p className="bad">{item.result.error}</p>}
            {item.result && !item.result.error && (
              <>
                <h3>{item.result.cardName ?? "Unknown card"}</h3>
                <p className="muted">
                  {item.result.setName ?? "Set unknown"} · #{item.result.cardNumber ?? "?"} ·{" "}
                  {item.result.condition ?? "condition unknown"}
                </p>
                {item.result.flags && item.result.flags.length > 0 && (
                  <p className="warn">⚠ {item.result.flags.join(", ")}</p>
                )}

                <label>eBay title ({item.title.length}/80)</label>
                <input type="text" maxLength={80} value={item.title} onChange={(e) => update(item.id, { title: e.target.value })} />

                <div className="row">
                  <div>
                    <label>Your price ($)</label>
                    <input type="number" min="0" step="0.01" value={item.price} onChange={(e) => update(item.id, { price: e.target.value })} />
                  </div>
                  <div>
                    <label>Market price</label>
                    <p>
                      {item.pricing && <span className="muted">Checking…</span>}
                      {!item.pricing && item.priceInfo?.market != null && (
                        <span className="good">
                          ${item.priceInfo.market.toFixed(2)}
                          {item.priceInfo.source && (
                            <>
                              {" "}
                              <a href={item.priceInfo.source} target="_blank" rel="noreferrer" className="muted">
                                (source)
                              </a>
                            </>
                          )}
                        </span>
                      )}
                      {!item.pricing && item.priceInfo && item.priceInfo.market == null && (
                        <span className="muted">No price found</span>
                      )}
                    </p>
                  </div>
                  <div style={{ flex: "0 0 auto" }}>
                    <a
                      className="btn ghost small"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(item.title)}&LH_Sold=1&LH_Complete=1`}
                    >
                      eBay sold comps
                    </a>
                  </div>
                </div>

                {ebay?.connected && (
                  <div style={{ marginTop: 14 }}>
                    {item.posted ? (
                      <a className="good" href={item.posted} target="_blank" rel="noreferrer">
                        ✓ Listed on eBay. View listing
                      </a>
                    ) : (
                      <button
                        className="btn small"
                        disabled={item.posting || !item.title || !item.price || zip.length !== 5}
                        onClick={() => postToEbay(item)}
                      >
                        {item.posting ? "Posting…" : "Post to eBay"}
                      </button>
                    )}
                    {zip.length !== 5 && !item.posted && <span className="muted"> Add your ship-from ZIP above first.</span>}
                    {item.postError && (
                      <p className="bad" style={{ marginTop: 8 }}>
                        {item.postError}{" "}
                        {item.postLink && (
                          <a href={item.postLink} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
                            Open eBay settings
                          </a>
                        )}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ))}
    </main>
  );
}
