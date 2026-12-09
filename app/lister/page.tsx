"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { allCards, CardInfo, checkPrice, onCardsChange, patchCard, putCard, SavedCard, shrinkImage } from "@/lib/store";

type EbayStatus = { configured: boolean; connected: boolean; sandbox: boolean };
type Live = { pricing?: boolean; posting?: boolean; postError?: string; postLink?: string };

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });

// eBay titles max out at 80 characters.
function buildTitle(c: CardInfo) {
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
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [live, setLive] = useState<Record<string, Live>>({});
  const [pending, setPending] = useState<{ id: string; front: string; back: string }[]>([]);
  const [pendingFront, setPendingFront] = useState<string | null>(null);
  const [ebay, setEbay] = useState<EbayStatus | null>(null);
  const [zip, setZip] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const setL = (id: string, patch: Live) => setLive((p) => ({ ...p, [id]: { ...p[id], ...patch } }));
  const drafts = cards.filter((c) => c.status === "draft");

  // Update on screen right away, then save. While someone is typing, the screen is the
  // source of truth, so a reload from storage can't undo a keystroke.
  const lastEdit = useRef(0);
  function edit(id: string, patch: Partial<SavedCard>) {
    lastEdit.current = Date.now();
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    patchCard(id, patch);
  }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      const since = Date.now() - lastEdit.current;
      if (since < 1200) {
        clearTimeout(timer);
        timer = setTimeout(load, 1200 - since);
        return;
      }
      allCards().then((list) => {
        if (Date.now() - lastEdit.current >= 1200) setCards(list);
      });
    };
    load();
    const off = onCardsChange(load);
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
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);

  function saveZip(v: string) {
    setZip(v);
    try {
      localStorage.setItem("fs_zip", v);
    } catch {}
  }

  async function addPhoto(file: File) {
    const data = await shrinkImage(await readFile(file));
    if (!pendingFront) {
      setPendingFront(data);
      return;
    }
    const front = pendingFront;
    setPendingFront(null);
    const id = `c${Date.now()}`;
    setPending((p) => [{ id, front, back: data }, ...p]);

    let info: CardInfo & { error?: string };
    try {
      const res = await fetch("/api/identify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ front, back: data }),
      });
      info = await res.json();
    } catch {
      info = { error: "Couldn't read this card. Try a clearer photo." };
    }

    if (info.error || !info.cardName) {
      setPending((p) => p.filter((x) => x.id !== id));
      setNotice("Couldn't read that card. Try again with a clearer, well-lit photo.");
      return;
    }

    const card: SavedCard = {
      id,
      createdAt: Date.now(),
      front,
      back: data,
      info,
      title: buildTitle(info),
      price: "",
      market: null,
      history: [],
      status: "draft",
    };
    await putCard(card);
    setPending((p) => p.filter((x) => x.id !== id));
    setL(id, { pricing: true });
    await checkPrice(card).catch(() => false);
    setL(id, { pricing: false });
  }

  async function disconnect() {
    await fetch("/api/ebay/disconnect", { method: "POST" });
    setEbay((e) => (e ? { ...e, connected: false } : e));
  }

  async function postToEbay(c: SavedCard) {
    setL(c.id, { posting: true, postError: undefined, postLink: undefined });
    try {
      const res = await fetch("/api/ebay/list", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: c.title, price: c.price, zip, front: c.front, back: c.back, card: c.info }),
      });
      const data = await res.json();
      if (data.url) {
        await patchCard(c.id, { status: "listed", listingUrl: data.url });
        setL(c.id, { posting: false });
        setNotice("Listed on eBay. You'll find it in your inventory.");
      } else setL(c.id, { posting: false, postError: data.error ?? "Posting failed", postLink: data.link });
    } catch {
      setL(c.id, { posting: false, postError: "Posting failed" });
    }
  }

  function exportCsv() {
    const ready = drafts.filter((c) => c.title && c.price);
    const header = ["Title", "Price", "Condition", "Set", "Card Number", "Quantity"];
    const rows = ready.map((c) =>
      [c.title, c.price, c.info.condition ?? "", c.info.setName ?? "", c.info.cardNumber ?? "", "1"].map(csvCell).join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `flipslab-batch-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  async function markListed() {
    for (const c of drafts.filter((c) => c.title && c.price)) await patchCard(c.id, { status: "listed" });
    setNotice("Marked as listed. Track them in your inventory.");
  }

  const readyCount = drafts.filter((c) => c.title && c.price).length;

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h2>
            List your <span className="grad-text">cards</span>
          </h2>
          <p className="muted">Take a front photo, then a back photo, for each card.</p>
        </div>
        <Link href="/inventory" className="btn ghost small">
          View inventory
        </Link>
      </div>

      {notice && (
        <div className="panel notice">
          <span>{notice}</span>
          <button className="x" onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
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
                    aria-label="Ship-from ZIP code"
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
        <div className="muted" style={{ marginTop: 8 }}>
          Tap to take or choose a photo
        </div>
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

      {drafts.length > 0 && (
        <div className="toolbar">
          <span className="muted">
            {drafts.length} draft{drafts.length === 1 ? "" : "s"} · {readyCount} ready to list
          </span>
          <div className="row" style={{ flex: "0 1 auto" }}>
            <button className="btn ghost small" disabled={readyCount === 0} onClick={markListed}>
              Mark ready as listed
            </button>
            <button className="btn small" disabled={readyCount === 0} onClick={exportCsv}>
              Download eBay batch (CSV)
            </button>
          </div>
        </div>
      )}

      {pending.map((p) => (
        <div key={p.id} className="panel card-row">
          <img src={p.front} alt="Card front" />
          <img src={p.back} alt="Card back" />
          <div className="info">
            <p className="muted">Reading card…</p>
            <div className="skeleton" />
            <div className="skeleton short" />
          </div>
        </div>
      ))}

      {drafts.length === 0 && pending.length === 0 && (
        <p className="muted" style={{ textAlign: "center" }}>
          Cards you scan show up here as drafts. Once listed, they move to your{" "}
          <Link href="/inventory" style={{ textDecoration: "underline" }}>
            inventory
          </Link>
          .
        </p>
      )}

      {drafts.map((c) => {
        const l = live[c.id] ?? {};
        return (
          <div key={c.id} className="panel card-row">
            <img src={c.front} alt="Card front" />
            <img src={c.back} alt="Card back" />
            <div className="info">
              <h3>{c.info.cardName ?? "Unknown card"}</h3>
              <p className="muted">
                {c.info.setName ?? "Set unknown"} · #{c.info.cardNumber ?? "?"} · {c.info.condition ?? "condition unknown"}
              </p>
              {c.info.flags && c.info.flags.length > 0 && <p className="warn">⚠ {c.info.flags.join(", ")}</p>}

              <label>eBay title ({c.title.length}/80)</label>
              <input type="text" maxLength={80} value={c.title} onChange={(e) => edit(c.id, { title: e.target.value })} />

              <div className="row">
                <div>
                  <label>Your price ($)</label>
                  <input type="number" min="0" step="0.01" value={c.price} onChange={(e) => edit(c.id, { price: e.target.value })} />
                </div>
                <div>
                  <label>Market price</label>
                  <p>
                    {l.pricing && <span className="muted">Checking…</span>}
                    {!l.pricing && c.market != null && <span className="good">${c.market.toFixed(2)}</span>}
                    {!l.pricing && c.market == null && <span className="muted">No price found</span>}
                  </p>
                </div>
                <div style={{ flex: "0 0 auto" }}>
                  <a
                    className="btn ghost small"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(c.title)}&LH_Sold=1&LH_Complete=1`}
                  >
                    eBay sold comps
                  </a>
                </div>
              </div>

              {ebay?.connected && (
                <div style={{ marginTop: 14 }}>
                  <button className="btn small" disabled={l.posting || !c.title || !c.price || zip.length !== 5} onClick={() => postToEbay(c)}>
                    {l.posting ? "Posting…" : "Post to eBay"}
                  </button>
                  {zip.length !== 5 && <span className="muted"> Add your ship-from ZIP above first.</span>}
                  {l.postError && (
                    <p className="bad" style={{ marginTop: 8 }}>
                      {l.postError}{" "}
                      {l.postLink && (
                        <a href={l.postLink} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
                          Open eBay settings
                        </a>
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </main>
  );
}
