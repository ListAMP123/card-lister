"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BillingInfo, getBilling } from "@/lib/billing-client";
import { allCards, CardInfo, checkPrice, deleteCard, onCardsChange, patchCard, putCard, SavedCard, shrinkImage } from "@/lib/store";

const CONDITIONS = ["Near Mint", "Lightly Played", "Moderately Played", "Heavily Played", "Damaged"];
const LANGUAGES = ["English", "Japanese", "Korean", "Chinese", "French", "German", "Italian", "Spanish", "Portuguese"];
const FINISHES = ["Regular", "Holo", "Reverse Holo"];
const FEATURES = ["1st Edition", "Shadowless", "Full Art", "Alternate Art", "Secret Rare", "Promo", "Error"];
const defaultDescription = (c: SavedCard) =>
  `${c.title || c.info.cardName || "Pokémon card"}\n\nCondition: ${c.info.condition || "see photos"}.\nYou'll receive the exact card in the photos. Ships in a penny sleeve and toploader.`;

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
    (c.features ?? []).includes("1st Edition") ? "1st Edition" : null,
    (c.features ?? []).includes("Shadowless") ? "Shadowless" : null,
    c.finish && c.finish !== "Regular" ? c.finish : null,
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
  const [openEdit, setOpenEdit] = useState<Record<string, boolean>>({});
  const [billing, setBilling] = useState<BillingInfo | null>(null);
  const [glareTip, setGlareTip] = useState<"banner" | "popup" | null>(null);
  const [glareMute, setGlareMute] = useState(false);
  const [limitHit, setLimitHit] = useState<{ message: string; signedIn: boolean } | null>(null);
  const refreshBilling = () => getBilling().then(setBilling);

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
    refreshBilling();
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

  // Photos come in order: front, back, front, back… One photo at a time or a whole stack.
  async function addPhotos(files: File[]) {
    if (!files.length) return;
    const shots = await Promise.all(files.map(async (f) => shrinkImage(await readFile(f))));
    let front = pendingFront;
    const pairs: [string, string][] = [];
    for (const shot of shots) {
      if (front) {
        pairs.push([front, shot]);
        front = null;
      } else front = shot;
    }
    setPendingFront(front);
    if (front && pairs.length && files.length > 1) setNotice("Odd number of photos: the last one is waiting for its back photo.");
    const jobs = pairs.map(([f, b]) => {
      const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      setPending((p) => [...p, { id, front: f, back: b }]);
      return () => readCard(id, f, b);
    });
    // Read up to 3 cards at a time. Guests go one at a time so their free-scan count stays exact.
    const run = async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) await job();
    };
    const lanes = billing?.enabled && !billing.signedIn ? 1 : 3;
    await Promise.all(Array.from({ length: lanes }, run));
  }

  async function readCard(id: string, front: string, back: string) {
    let info: CardInfo & { error?: string; limitReached?: boolean; signedIn?: boolean };
    try {
      const res = await fetch("/api/identify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ front, back }),
      });
      info = await res.json();
    } catch {
      info = { error: "network" };
    }
    if (info.limitReached) setLimitHit({ message: info.error ?? "You're out of scans.", signedIn: Boolean(info.signedIn) });
    refreshBilling();
    const isGlare = (f: string) => /glare|reflect/i.test(f);
    if (info.glare || (info.flags ?? []).some(isGlare)) noteGlare();
    info.flags = (info.flags ?? []).filter((f) => !isGlare(f));
    const failed = Boolean(info.error || !info.cardName);
    const clean: CardInfo = failed
      ? { flags: [info.limitReached ? "Couldn't read this card: you're out of scans. Fill in the details below or upgrade." : "Couldn't read this card. Fill in the details below."] }
      : info;

    const card: SavedCard = {
      id,
      createdAt: Date.now(),
      front,
      back,
      info: clean,
      title: failed ? "" : buildTitle(clean),
      price: "",
      market: null,
      history: [],
      status: "draft",
    };
    await putCard(card);
    setPending((p) => p.filter((x) => x.id !== id));
    if (failed) {
      setOpenEdit((o) => ({ ...o, [id]: true }));
      return;
    }
    setL(id, { pricing: true });
    const priced = await checkPrice(card).catch(() => null);
    if (priced) setCards((prev) => prev.map((x) => (x.id === id ? priced : x)));
    setL(id, { pricing: false });
  }

  function editInfo(c: SavedCard, patch: Partial<CardInfo>) {
    edit(c.id, { info: { ...c.info, ...patch, flags: (c.info.flags ?? []).filter((f) => !f.startsWith("Couldn't read")) } });
  }

  async function recheck(c: SavedCard) {
    setL(c.id, { pricing: true });
    const priced = await checkPrice(c).catch(() => null);
    setL(c.id, { pricing: false });
    if (priced) setCards((prev) => prev.map((x) => (x.id === c.id ? { ...priced, title: x.title } : x)));
    else setNotice(`No market price found for ${c.info.cardName ?? "that card"}. Check the name and number.`);
  }

  // Glare is normal on holo cards. Gently explain it a couple of times, then a pop-up the
  // seller can turn off for good.
  function noteGlare() {
    let seen = 0;
    try {
      if (localStorage.getItem("fs_glare_off") === "1") return;
      seen = Number(localStorage.getItem("fs_glare_seen") ?? "0");
      localStorage.setItem("fs_glare_seen", String(seen + 1));
    } catch {}
    setGlareTip((cur) => cur ?? (seen < 2 ? "banner" : "popup"));
  }
  function closeGlare() {
    if (glareMute) {
      try {
        localStorage.setItem("fs_glare_off", "1");
      } catch {}
    }
    setGlareTip(null);
  }

  // Extra photos beyond front and back (up to 8; eBay shows them all).
  async function addExtras(c: SavedCard, files: File[]) {
    const room = 8 - (c.extras?.length ?? 0);
    if (room <= 0) return setNotice("That card already has the most photos (10 in total).");
    const shots = await Promise.all(files.slice(0, room).map(async (f) => shrinkImage(await readFile(f), 800)));
    edit(c.id, { extras: [...(c.extras ?? []), ...shots] });
    if (files.length > room) setNotice(`Added ${room}. Each card can have up to 10 photos.`);
  }
  function removeExtra(c: SavedCard, i: number) {
    edit(c.id, { extras: (c.extras ?? []).filter((_, j) => j !== i) });
  }

  async function removeDraft(id: string) {
    setCards((prev) => prev.filter((c) => c.id !== id));
    await deleteCard(id);
  }

  async function disconnect() {
    await fetch("/api/ebay/disconnect", { method: "POST" });
    setEbay((e) => (e ? { ...e, connected: false } : e));
  }

  // Returns "ok", "error", or "stop" (a problem with the eBay account that would fail every card).
  let lastPostError = "";
  async function postToEbay(c: SavedCard, quiet = false): Promise<"ok" | "error" | "stop"> {
    setL(c.id, { posting: true, postError: undefined, postLink: undefined });
    try {
      const res = await fetch("/api/ebay/list", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: c.title,
          price: c.price,
          zip,
          front: c.front,
          back: c.back,
          extras: c.extras ?? [],
          card: c.info,
          listing: { ...c.listing, description: c.listing?.description ?? defaultDescription(c) },
        }),
      });
      const data = await res.json();
      if (data.url) {
        await patchCard(c.id, { status: "listed", listingUrl: data.url });
        setL(c.id, { posting: false });
        if (!quiet) setNotice("Listed on eBay. You'll find it in your inventory.");
        return "ok";
      }
      lastPostError = data.error ?? "Posting failed";
      setL(c.id, { posting: false, postError: lastPostError, postLink: data.link });
      return data.link || res.status === 401 ? "stop" : "error";
    } catch {
      setL(c.id, { posting: false, postError: "Posting failed" });
      return "error";
    }
  }

  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  async function postAll() {
    const ready = drafts.filter((c) => c.title && c.price && !c.info.isGraded);
    if (!ready.length) return;
    setNotice(null);
    let ok = 0;
    let failed = 0;
    setBulk({ done: 0, total: ready.length });
    for (const [i, c] of ready.entries()) {
      const r = await postToEbay(c, true);
      if (r === "ok") ok++;
      else failed++;
      setBulk({ done: i + 1, total: ready.length });
      if (r === "stop") {
        setBulk(null);
        setNotice(`Stopped after ${ok} posted. ${lastPostError || "eBay needs something fixed on your account first."}`);
        return;
      }
    }
    setBulk(null);
    setNotice(
      failed
        ? `Posted ${ok} of ${ready.length} to eBay. ${failed} need a look (see the red notes below).`
        : `Posted all ${ok} card${ok === 1 ? "" : "s"} to eBay. They're in your inventory now.`,
    );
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

      {billing?.enabled && billing.limit != null && (
        <div className="usage">
          <span className="muted">
            {billing.signedIn ? `${billing.planName} plan` : "Free try"}: {Math.max(0, billing.limit - billing.used)} of {billing.limit} scans left
            {billing.signedIn ? " this month" : ""}
          </span>
          <div className="meter" aria-hidden>
            <span style={{ width: `${Math.min(100, (billing.used / billing.limit) * 100)}%` }} className={billing.used / billing.limit >= 0.9 ? "hot" : ""} />
          </div>
        </div>
      )}

      {glareTip === "banner" && (
        <div className="panel notice glare">
          <span>
            <b>A little glare is fine.</b> <span className="muted">Holo cards always shine a bit. If a card doesn&apos;t read right, tilt it slightly or turn off overhead lights and retake it.</span>
          </span>
          <button className="x" onClick={() => setGlareTip(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {glareTip === "popup" && (
        <div className="modal-back" onClick={closeGlare}>
          <div className="modal panel glare-modal" role="dialog" aria-modal="true" aria-label="Tips for glare" onClick={(e) => e.stopPropagation()}>
            <h3>Getting glare in your photos?</h3>
            <p className="muted" style={{ marginTop: 8 }}>
              That&apos;s normal on holo and foil cards, and FlipSlab still reads them. For your best listing photos:
            </p>
            <ul className="glare-tips">
              <li>Tilt the card a little away from the light.</li>
              <li>Use soft window light instead of a lamp or overhead light.</li>
              <li>Turn off your phone&apos;s flash.</li>
              <li>Add an extra close-up photo if the glare covers the corners or edges.</li>
            </ul>
            <label className="check" style={{ marginTop: 14 }}>
              <input type="checkbox" checked={glareMute} onChange={(e) => setGlareMute(e.target.checked)} />
              Don&apos;t show glare tips again
            </label>
            <button className="btn" style={{ width: "100%", marginTop: 6 }} onClick={closeGlare}>
              Got it
            </button>
          </div>
        </div>
      )}

      {limitHit && (
        <div className="panel notice limit">
          <span>{limitHit.message}</span>
          <Link href={limitHit.signedIn ? "/pricing" : "/login?next=/lister"} className="btn small">
            {limitHit.signedIn ? "See plans" : "Create free account"}
          </Link>
        </div>
      )}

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

      <div className="drop">
        <div className="cam">📷</div>
        <div className="muted">Next photo</div>
        <div className="which">{pendingFront ? "BACK of the card" : "FRONT of the card"}</div>
        <div className="drop-actions">
          <label className="btn">
            Take photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => {
                addPhotos(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
          <label className="btn ghost">
            Upload a stack
            <input
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                addPhotos(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <div className="muted small" style={{ marginTop: 10 }}>
          Uploading a stack? Pick photos in order: front, back, front, back…
        </div>
        {pendingFront && (
          <div className="pending-front">
            <img src={pendingFront} alt="Front photo waiting for its back" />
            <span className="muted small">Front saved. Now the back.</span>
            <button className="linklike small" onClick={() => setPendingFront(null)}>
              Start over
            </button>
          </div>
        )}
      </div>

      {drafts.length > 0 && (
        <div className="toolbar">
          <span className="muted">
            {drafts.length} draft{drafts.length === 1 ? "" : "s"} · {readyCount} ready to list
          </span>
          <div className="row" style={{ flex: "0 1 auto" }}>
            <button className="btn ghost small" disabled={readyCount === 0} onClick={markListed}>
              Mark ready as listed
            </button>
            <button className={`btn small${ebay?.connected ? " ghost" : ""}`} disabled={readyCount === 0} onClick={exportCsv}>
              Download eBay batch (CSV)
            </button>
            {ebay?.connected && (
              <button className="btn small" disabled={readyCount === 0 || zip.length !== 5 || bulk !== null} onClick={postAll}>
                {bulk ? `Posting ${bulk.done} of ${bulk.total}…` : `Post all ${readyCount} to eBay`}
              </button>
            )}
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
              <div className="photo-strip" aria-label="Photos">
                {(c.extras ?? []).map((x, i) => (
                  <div key={i} className="photo-thumb">
                    <img src={x} alt={`Extra photo ${i + 1}`} />
                    <button className="photo-x" onClick={() => removeExtra(c, i)} aria-label={`Remove photo ${i + 1}`}>
                      ×
                    </button>
                  </div>
                ))}
                {(c.extras?.length ?? 0) < 8 && (
                  <label className="photo-add" title="Add more photos">
                    <span>＋</span>
                    <span className="small">Photos</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={(e) => {
                        addExtras(c, Array.from(e.target.files ?? []));
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
                <span className="muted small">{2 + (c.extras?.length ?? 0)} of 10 photos</span>
              </div>
              <div className="draft-head">
                <div style={{ minWidth: 0 }}>
                  <h3>{c.info.cardName || "Unknown card"}</h3>
                  <p className="muted">
                    {c.info.setName || "Set unknown"} · #{c.info.cardNumber || "?"} · {c.info.condition || "condition unknown"}
                  </p>
                </div>
                <div className="draft-tools">
                  <button className="btn ghost small" onClick={() => setOpenEdit((o) => ({ ...o, [c.id]: !o[c.id] }))} aria-expanded={!!openEdit[c.id]}>
                    {openEdit[c.id] ? "Done" : "Edit listing"}
                  </button>
                  <button className="btn ghost small danger" onClick={() => removeDraft(c.id)} aria-label={`Delete ${c.info.cardName ?? "card"}`}>
                    Delete
                  </button>
                </div>
              </div>
              {c.info.flags && c.info.flags.length > 0 && <p className="warn">⚠ {c.info.flags.join(", ")}</p>}

              {openEdit[c.id] && (
                <div className="edit-box">
                  <div className="edit-section">Card details</div>
                  <div className="form-grid">
                    <div>
                      <label>Card name</label>
                      <input type="text" value={c.info.cardName ?? ""} onChange={(e) => editInfo(c, { cardName: e.target.value })} />
                    </div>
                    <div>
                      <label>Set</label>
                      <input type="text" value={c.info.setName ?? ""} onChange={(e) => editInfo(c, { setName: e.target.value })} />
                    </div>
                    <div>
                      <label>Card number</label>
                      <input type="text" placeholder="e.g. 4/102" value={c.info.cardNumber ?? ""} onChange={(e) => editInfo(c, { cardNumber: e.target.value })} />
                    </div>
                    <div>
                      <label>Rarity</label>
                      <input type="text" placeholder="e.g. Holo Rare" value={c.info.rarity ?? ""} onChange={(e) => editInfo(c, { rarity: e.target.value })} />
                    </div>
                    <div>
                      <label>Condition</label>
                      <select value={c.info.condition ?? ""} onChange={(e) => editInfo(c, { condition: e.target.value })} style={{ width: "100%" }}>
                        <option value="">Choose…</option>
                        {CONDITIONS.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label>Language</label>
                      <select value={c.info.language || "English"} onChange={(e) => editInfo(c, { language: e.target.value })} style={{ width: "100%" }}>
                        {LANGUAGES.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label>Finish</label>
                      <select value={c.info.finish ?? ""} onChange={(e) => editInfo(c, { finish: e.target.value || null })} style={{ width: "100%" }}>
                        <option value="">Not set</option>
                        {FINISHES.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label>Year</label>
                      <input type="text" inputMode="numeric" maxLength={4} placeholder="e.g. 1999" value={c.info.year ?? ""} onChange={(e) => editInfo(c, { year: e.target.value.replace(/\D/g, "") || null })} />
                    </div>
                  </div>
                  <label>Features</label>
                  <div className="chips">
                    {FEATURES.map((f) => {
                      const on = (c.info.features ?? []).includes(f);
                      return (
                        <button
                          key={f}
                          type="button"
                          className={`chip-btn${on ? " on" : ""}`}
                          aria-pressed={on}
                          onClick={() => editInfo(c, { features: on ? (c.info.features ?? []).filter((x) => x !== f) : [...(c.info.features ?? []), f] })}
                        >
                          {f}
                        </button>
                      );
                    })}
                  </div>

                  <div className="edit-section" style={{ marginTop: 18 }}>
                    Listing
                  </div>
                  <div className="form-grid">
                    <div>
                      <label>Quantity</label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={c.listing?.quantity ?? 1}
                        onChange={(e) => edit(c.id, { listing: { ...c.listing, quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) } })}
                      />
                    </div>
                    <div style={{ display: "flex", alignItems: "flex-end" }}>
                      <label className="check">
                        <input type="checkbox" checked={!!c.listing?.bestOffer} onChange={(e) => edit(c.id, { listing: { ...c.listing, bestOffer: e.target.checked } })} />
                        Accept offers
                      </label>
                    </div>
                  </div>
                  <label>Description</label>
                  <textarea
                    rows={4}
                    value={c.listing?.description ?? defaultDescription(c)}
                    onChange={(e) => edit(c.id, { listing: { ...c.listing, description: e.target.value } })}
                  />

                  <div className="row" style={{ marginTop: 10 }}>
                    <button className="btn ghost small" style={{ flex: "0 0 auto" }} onClick={() => edit(c.id, { title: buildTitle(c.info) })} disabled={!c.info.cardName}>
                      Rebuild title
                    </button>
                    <button className="btn ghost small" style={{ flex: "0 0 auto" }} onClick={() => recheck(c)} disabled={!c.info.cardName || l.pricing}>
                      Check price again
                    </button>
                  </div>
                </div>
              )}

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
                  <button className="btn small" disabled={l.posting || bulk !== null || !c.title || !c.price || zip.length !== 5} onClick={() => postToEbay(c)}>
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
