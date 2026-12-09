"use client";

import { useState } from "react";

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
};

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
              </>
            )}
          </div>
        </div>
      ))}
    </main>
  );
}
