"use client";

import Link from "next/link";
import SyncBanner from "@/app/components/sync-banner";
import { useEffect, useMemo, useState } from "react";
import { LineChart } from "@/app/components/charts";
import {
  allCards,
  checkPrice,
  deleteCard,
  estimateFees,
  money,
  onCardsChange,
  patchCard,
  profitOf,
  SavedCard,
  Status,
} from "@/lib/store";

const FILTERS: { id: Status | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "listed", label: "Listed" },
  { id: "sold", label: "Sold" },
];

const SORTS = {
  newest: { label: "Newest", fn: (a: SavedCard, b: SavedCard) => b.createdAt - a.createdAt },
  value: { label: "Highest value", fn: (a: SavedCard, b: SavedCard) => (b.market ?? 0) - (a.market ?? 0) },
  name: { label: "Name", fn: (a: SavedCard, b: SavedCard) => (a.info.cardName ?? "").localeCompare(b.info.cardName ?? "") },
};

const num = (v: string) => (v.trim() === "" ? null : Number(v));

export default function Inventory() {
  const [cards, setCards] = useState<SavedCard[] | null>(null);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [sort, setSort] = useState<keyof typeof SORTS>("newest");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const load = () => allCards().then(setCards);
    load();
    return onCardsChange(load);
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (cards ?? [])
      .filter((c) => filter === "all" || c.status === filter)
      .filter((c) => !needle || `${c.title} ${c.info.cardName} ${c.info.setName}`.toLowerCase().includes(needle))
      .sort(SORTS[sort].fn);
  }, [cards, filter, sort, q]);

  const counts = useMemo(() => {
    const m: Record<string, number> = { all: cards?.length ?? 0, draft: 0, listed: 0, sold: 0 };
    for (const c of cards ?? []) m[c.status]++;
    return m;
  }, [cards]);

  const value = (cards ?? []).filter((c) => c.status !== "sold").reduce((s, c) => s + (c.market ?? 0), 0);
  const open = cards?.find((c) => c.id === openId) ?? null;

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h2>
            Your <span className="grad-text">inventory</span>
          </h2>
          <p className="muted">
            {counts.all} card{counts.all === 1 ? "" : "s"} · {money(value)} unsold market value
          </p>
        </div>
      </div>

      <SyncBanner />

      <div className="filters">
        <div className="seg" role="tablist" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button key={f.id} role="tab" aria-selected={filter === f.id} className={filter === f.id ? "on" : ""} onClick={() => setFilter(f.id)}>
              {f.label} <span className="count">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <div className="row" style={{ flex: "1 1 280px", justifyContent: "flex-end" }}>
          <input className="search" type="text" placeholder="Search cards" aria-label="Search cards" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>
            {Object.entries(SORTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {cards === null && <div className="tiles">{[0, 1, 2, 3].map((i) => <div key={i} className="tile skeleton-tile" />)}</div>}

      {cards !== null && cards.length === 0 && (
        <div className="panel empty">
          <div className="cam">📷</div>
          <h3>No cards yet</h3>
          <p className="muted">Scan your first card and it&apos;ll show up here with its value.</p>
          <Link href="/lister" className="btn" style={{ marginTop: 16 }}>
            Scan a card
          </Link>
        </div>
      )}

      {cards !== null && cards.length > 0 && shown.length === 0 && <p className="muted">No cards match that.</p>}

      <div className="tiles">
        {shown.map((c) => {
          const p = profitOf(c);
          return (
            <button key={c.id} className="tile" onClick={() => setOpenId(c.id)}>
              <div className="thumb">
                <img src={c.front} alt="" />
                <span className={`pill ${c.status}`}>{c.status}</span>
              </div>
              <div className="tile-body">
                <div className="tile-name">{c.info.cardName ?? "Unknown card"}</div>
                <div className="muted small">
                  {c.info.setName ?? "Set unknown"} · #{c.info.cardNumber ?? "?"}
                </div>
                <div className="tile-foot">
                  <span>{money(c.status === "sold" ? c.soldPrice : c.market)}</span>
                  {p != null && <span className={p >= 0 ? "good" : "bad"}>{p >= 0 ? "+" : ""}{money(p)}</span>}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {open && <CardDetail card={open} onClose={() => setOpenId(null)} />}
    </main>
  );
}

function CardDetail({ card, onClose }: { card: SavedCard; onClose: () => void }) {
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [face, setFace] = useState<number>(0); // 0 front, 1 back, 2+ extra photos
  const photos = [card.front, card.back, ...(card.extras ?? [])];
  const [form, setForm] = useState({
    cost: card.cost?.toString() ?? "",
    soldPrice: card.soldPrice?.toString() ?? "",
    fees: card.fees?.toString() ?? "",
    shipping: card.shipping?.toString() ?? "",
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  function setField(k: keyof typeof form, v: string) {
    const next = { ...form, [k]: v };
    if (k === "soldPrice" && (form.fees === "" || Number(form.fees) === estimateFees(Number(form.soldPrice) || 0))) {
      next.fees = v ? estimateFees(Number(v)).toFixed(2) : "";
    }
    setForm(next);
    patchCard(card.id, { cost: num(next.cost), soldPrice: num(next.soldPrice), fees: num(next.fees), shipping: num(next.shipping) });
  }

  async function refresh() {
    setRefreshing(true);
    setMsg(null);
    const ok = await checkPrice(card).catch(() => false);
    setRefreshing(false);
    if (!ok) setMsg("Couldn't find a price for this card right now.");
  }

  async function setStatus(status: Status) {
    const patch: Partial<SavedCard> = { status };
    if (status === "sold") {
      patch.soldAt = card.soldAt ?? Date.now();
      if (!form.soldPrice) {
        const guess = Number(card.price) || card.market || 0;
        if (guess) {
          patch.soldPrice = guess;
          patch.fees = estimateFees(guess);
          setForm((f) => ({ ...f, soldPrice: guess.toFixed(2), fees: estimateFees(guess).toFixed(2) }));
        }
      }
    }
    await patchCard(card.id, patch);
  }

  async function remove() {
    if (!confirmDelete) return setConfirmDelete(true);
    await deleteCard(card.id);
    onClose();
  }
  const [confirmDelete, setConfirmDelete] = useState(false);

  const sold = Number(form.soldPrice) || 0;
  const profit = sold - (Number(form.cost) || 0) - (Number(form.fees) || 0) - (Number(form.shipping) || 0);
  const first = card.history[0]?.v;
  const change = first && card.market != null ? ((card.market - first) / first) * 100 : null;

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal panel" role="dialog" aria-modal="true" aria-label={card.info.cardName ?? "Card"} onClick={(e) => e.stopPropagation()}>
        <button className="x close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="detail">
          <div className="detail-img">
            <img src={photos[face] ?? card.front} alt={face === 0 ? "Card front" : face === 1 ? "Card back" : `Photo ${face + 1}`} />
            <div className="photo-strip" style={{ marginTop: 10 }}>
              {photos.map((p, i) => (
                <button key={i} className={`photo-pick${face === i ? " on" : ""}`} onClick={() => setFace(i)} aria-label={i === 0 ? "Front" : i === 1 ? "Back" : `Photo ${i + 1}`}>
                  <img src={p} alt="" />
                </button>
              ))}
            </div>
          </div>

          <div className="detail-body">
            <span className={`pill ${card.status}`}>{card.status}</span>
            <h2 style={{ fontSize: 28, marginTop: 8 }}>{card.info.cardName ?? "Unknown card"}</h2>
            <p className="muted">
              {[card.info.setName, card.info.cardNumber && `#${card.info.cardNumber}`, card.info.rarity, card.info.condition].filter(Boolean).join(" · ")}
            </p>

            <div className="kpis">
              <div>
                <div className="muted small">Market value</div>
                <div className="kpi">{money(card.market)}</div>
                {change != null && card.history.length > 1 && (
                  <div className={`small ${change >= 0 ? "good" : "bad"}`}>
                    {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}% since first check
                  </div>
                )}
              </div>
              <div>
                <div className="muted small">Your asking price</div>
                <div className="kpi">{card.price ? money(Number(card.price)) : "—"}</div>
              </div>
            </div>

            <div className="section-label">
              <span>Price history</span>
              <button className="btn ghost small" onClick={refresh} disabled={refreshing}>
                {refreshing ? "Checking…" : "↻ Check price now"}
              </button>
            </div>
            <LineChart points={card.history} label={`Market price history for ${card.info.cardName}`} height={200} />
            <p className="muted small">
              Market prices from TCGplayer, logged each time you check.
              {card.marketSource && (
                <>
                  {" "}
                  <a href={card.marketSource} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>
                    Source
                  </a>
                </>
              )}
            </p>
            {msg && <p className="warn small">{msg}</p>}

            <div className="section-label">
              <span>Profit tracker</span>
            </div>
            <div className="seg" style={{ marginBottom: 12 }}>
              {(["draft", "listed", "sold"] as Status[]).map((s) => (
                <button key={s} className={card.status === s ? "on" : ""} onClick={() => setStatus(s)}>
                  {s === "draft" ? "Draft" : s === "listed" ? "Listed" : "Sold"}
                </button>
              ))}
            </div>
            <div className="form-grid">
              <div>
                <label htmlFor="cost">You paid ($)</label>
                <input id="cost" type="number" min="0" step="0.01" value={form.cost} onChange={(e) => setField("cost", e.target.value)} />
              </div>
              {card.status === "sold" && (
                <>
                  <div>
                    <label htmlFor="sold">Sold for ($)</label>
                    <input id="sold" type="number" min="0" step="0.01" value={form.soldPrice} onChange={(e) => setField("soldPrice", e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="fees">eBay fees ($)</label>
                    <input id="fees" type="number" min="0" step="0.01" value={form.fees} onChange={(e) => setField("fees", e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="ship">Shipping cost ($)</label>
                    <input id="ship" type="number" min="0" step="0.01" value={form.shipping} onChange={(e) => setField("shipping", e.target.value)} />
                  </div>
                </>
              )}
            </div>
            {card.status === "sold" ? (
              <div className="profit-line">
                <span className="muted">Profit</span>
                <b className={profit >= 0 ? "good" : "bad"}>
                  {profit >= 0 ? "+" : ""}
                  {money(profit)}
                </b>
              </div>
            ) : (
              form.cost &&
              card.market != null && (
                <div className="profit-line">
                  <span className="muted">Potential profit at market, before fees</span>
                  <b className={card.market - Number(form.cost) >= 0 ? "good" : "bad"}>{money(card.market - Number(form.cost))}</b>
                </div>
              )
            )}
            {card.status === "sold" && <p className="muted small">Fees are estimated at eBay&apos;s 13.25% + $0.40 for trading cards. Edit them to match your actual sale.</p>}

            <div className="detail-actions">
              {card.listingUrl && (
                <a className="btn ghost small" href={card.listingUrl} target="_blank" rel="noreferrer">
                  View eBay listing
                </a>
              )}
              <a
                className="btn ghost small"
                target="_blank"
                rel="noreferrer"
                href={`https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(card.title)}&LH_Sold=1&LH_Complete=1`}
              >
                eBay sold comps
              </a>
              <button className="btn ghost small danger" onClick={remove}>
                {confirmDelete ? "Tap again to delete" : "Delete card"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
