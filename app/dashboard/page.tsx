"use client";

import Link from "next/link";
import SyncBanner from "@/app/components/sync-banner";
import { useEffect, useMemo, useState } from "react";
import { BarChart } from "@/app/components/charts";
import { allCards, money, onCardsChange, profitOf, SavedCard } from "@/lib/store";

function monthKey(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}`;
}

export default function Dashboard() {
  const [cards, setCards] = useState<SavedCard[] | null>(null);

  useEffect(() => {
    const load = () => allCards().then(setCards);
    load();
    return onCardsChange(load);
  }, []);

  const stats = useMemo(() => {
    if (!cards) return null;
    const list = cards;
    const unsold = list.filter((c) => c.status !== "sold");
    const sold = list.filter((c) => c.status === "sold");
    const now = new Date();
    const thisMonth = monthKey(now.getTime());
    const soldThisMonth = sold.filter((c) => c.soldAt && monthKey(c.soldAt) === thisMonth);

    // Profit by month, last 6 months.
    const months: { label: string; key: string; value: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ label: d.toLocaleDateString("en-US", { month: "short" }), key: monthKey(d.getTime()), value: 0 });
    }
    for (const c of sold) {
      const m = months.find((x) => c.soldAt && x.key === monthKey(c.soldAt));
      if (m) m.value += profitOf(c) ?? 0;
    }

    return {
      total: list.length,
      value: unsold.reduce((s, c) => s + (c.market ?? 0), 0),
      listed: list.filter((c) => c.status === "listed").length,
      drafts: list.filter((c) => c.status === "draft").length,
      revenueMonth: soldThisMonth.reduce((s, c) => s + (c.soldPrice ?? 0), 0),
      profitMonth: soldThisMonth.reduce((s, c) => s + (profitOf(c) ?? 0), 0),
      soldMonth: soldThisMonth.length,
      profitAll: sold.reduce((s, c) => s + (profitOf(c) ?? 0), 0),
      months: months.map(({ label, value }) => ({ label, value: Math.round(value * 100) / 100 })),
      top: [...unsold].filter((c) => c.market != null).sort((a, b) => (b.market ?? 0) - (a.market ?? 0)).slice(0, 5),
      recent: [...list].sort((a, b) => (b.soldAt ?? b.createdAt) - (a.soldAt ?? a.createdAt)).slice(0, 6),
    };
  }, [cards]);

  if (cards === null || !stats) {
    return (
      <main className="page">
        <h2>Dashboard</h2>
        <div className="stat-grid" style={{ marginTop: 24 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="panel skeleton-tile" style={{ height: 110 }} />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h2>
            Your <span className="grad-text">dashboard</span>
          </h2>
          <p className="muted">Everything you&apos;ve scanned, listed and sold, in one place.</p>
        </div>
      </div>

      <SyncBanner />

      {cards.length === 0 ? (
        <div className="panel empty">
          <div className="cam">📈</div>
          <h3>Your numbers show up here</h3>
          <p className="muted">Scan a few cards and FlipSlab will track their value, your listings and your profit.</p>
          <Link href="/lister" className="btn" style={{ marginTop: 16 }}>
            Scan your first card
          </Link>
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <div className="panel stat-tile hero-tile">
              <div className="muted small">Collection value</div>
              <div className="big-num">{money(stats.value)}</div>
              <div className="muted small">
                {stats.total - (cards.filter((c) => c.status === "sold").length)} unsold cards at market price
              </div>
            </div>
            <div className="panel stat-tile">
              <div className="muted small">Profit this month</div>
              <div className={`mid-num ${stats.profitMonth >= 0 ? "" : "bad"}`}>{money(stats.profitMonth)}</div>
              <div className="muted small">
                {stats.soldMonth} sold · {money(stats.revenueMonth)} in sales
              </div>
            </div>
            <div className="panel stat-tile">
              <div className="muted small">Listed now</div>
              <div className="mid-num">{stats.listed}</div>
              <div className="muted small">
                {stats.drafts} draft{stats.drafts === 1 ? "" : "s"} waiting
              </div>
            </div>
            <div className="panel stat-tile">
              <div className="muted small">All-time profit</div>
              <div className={`mid-num ${stats.profitAll >= 0 ? "" : "bad"}`}>{money(stats.profitAll)}</div>
              <div className="muted small">after fees and shipping</div>
            </div>
          </div>

          <div className="dash-grid">
            <div className="panel">
              <h3>Profit by month</h3>
              <p className="muted small" style={{ marginBottom: 10 }}>
                Last 6 months, after what you paid, fees and shipping
              </p>
              <BarChart bars={stats.months} label="Profit by month for the last 6 months" />
            </div>

            <div className="panel">
              <h3>Most valuable cards</h3>
              <p className="muted small" style={{ marginBottom: 10 }}>
                Unsold, by market price
              </p>
              {stats.top.length === 0 ? (
                <p className="muted">No prices yet.</p>
              ) : (
                <ol className="rank">
                  {stats.top.map((c) => (
                    <li key={c.id}>
                      <img src={c.front} alt="" />
                      <div className="rank-name">
                        <div>{c.info.cardName}</div>
                        <div className="muted small">{c.info.setName ?? ""}</div>
                      </div>
                      <b>{money(c.market)}</b>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          <div className="panel" style={{ marginTop: 16 }}>
            <div className="section-label" style={{ marginTop: 0 }}>
              <h3>Recent activity</h3>
              <Link href="/inventory" className="muted small" style={{ textDecoration: "underline" }}>
                See all
              </Link>
            </div>
            <ul className="activity">
              {stats.recent.map((c) => {
                const p = profitOf(c);
                return (
                  <li key={c.id}>
                    <img src={c.front} alt="" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="ellipsis">{c.info.cardName}</div>
                      <div className="muted small">
                        {c.status === "sold" ? "Sold" : c.status === "listed" ? "Listed" : "Scanned"} ·{" "}
                        {new Date(c.soldAt ?? c.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </div>
                    </div>
                    <span className={`pill ${c.status}`}>{c.status}</span>
                    <b style={{ minWidth: 80, textAlign: "right" }} className={p != null ? (p >= 0 ? "good" : "bad") : ""}>
                      {p != null ? `${p >= 0 ? "+" : ""}${money(p)}` : money(c.market)}
                    </b>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </main>
  );
}
