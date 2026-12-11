import Link from "next/link";

function HoloCard({ className, name, set }: { className: string; name: string; set: string }) {
  return (
    <div className={`holo ${className}`} aria-hidden>
      <div className="art" />
      <div className="meta">
        <div className="name">{name}</div>
        <div className="muted">{set}</div>
        <div className="bar" />
        <div className="bar short" />
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <main>
      <section className="hero">
        <div>
          <span className="eyebrow">
            <span className="dot" /> Built for card flippers
          </span>
          <h1 style={{ marginTop: 20 }}>
            Snap it. Price it.
            <br />
            <span className="grad-text">List it in seconds.</span>
          </h1>
          <p className="lead">
            Photograph the front and back of your cards. FlipSlab identifies each one, checks what it&apos;s
            worth, and builds your eBay listings. Binder to listed in minutes, not hours.
          </p>
          <div className="hero-ctas">
            <Link href="/lister" className="btn">
              Start listing free
            </Link>
            <Link href="/pricing" className="btn ghost">
              See plans
            </Link>
          </div>
          <div className="trust">
            <span>
              <b>2 photos</b> per card
            </span>
            <span>
              <b>Live</b> market prices
            </span>
            <span>
              <b>Bulk</b> eBay export
            </span>
          </div>
        </div>

        <div className="stack">
          <HoloCard className="c1" name="Holo Rare" set="Vintage · 4/102" />
          <HoloCard className="c2" name="Full Art" set="Modern · 199/165" />
          <HoloCard className="c3" name="Reverse Holo" set="Modern · 58/198" />
          <div className="chip price">
            <div>
              <div className="muted">Market price</div>
              <div className="big good">$184.50</div>
            </div>
          </div>
          <div className="chip listed">
            <div className="icon">✓</div>
            <div>
              <div className="big">32 cards ready</div>
              <div className="muted">Titles and prices filled in</div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>
            From stack to sold, <span className="grad-text">three steps</span>
          </h2>
          <p>No typing out titles. No looking up every card. Just snap and go.</p>
        </div>
        <div className="steps">
          <div className="panel step">
            <div className="num">1</div>
            <h3>Snap front and back</h3>
            <p>Use your phone camera one card at a time, or upload a whole stack of photos at once.</p>
          </div>
          <div className="panel step">
            <div className="num">2</div>
            <h3>We read and price it</h3>
            <p>Name, set, number and condition flags, plus a market price so you never underprice a hit.</p>
          </div>
          <div className="panel step">
            <div className="num">3</div>
            <h3>Send it to eBay</h3>
            <p>Post straight to your eBay account, or download your whole batch as one file.</p>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="feature">
          <div className="feature-copy">
            <span className="eyebrow">Dashboard</span>
            <h2 style={{ marginTop: 14 }}>
              Know what your collection is <span className="grad-text">worth</span>
            </h2>
            <p>
              See your total collection value, what&apos;s listed, and what you&apos;ve made this month, all on one screen.
              Your most valuable cards are always up top.
            </p>
          </div>
          <div className="mock panel" aria-hidden>
            <div className="mock-hero">
              <div className="muted small">Collection value</div>
              <div className="mock-big">$2,418.50</div>
              <div className="good small">▲ 6.2% this month</div>
            </div>
            <div className="mock-row">
              <div>
                <div className="muted small">Profit this month</div>
                <b>$312.40</b>
              </div>
              <div>
                <div className="muted small">Listed now</div>
                <b>27</b>
              </div>
            </div>
            <div className="mock-bars">
              {[30, 45, 38, 62, 55, 84].map((h, i) => (
                <span key={i} style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </div>

        <div className="feature flip">
          <div className="feature-copy">
            <span className="eyebrow">Profit tracker</span>
            <h2 style={{ marginTop: 14 }}>
              Every flip, <span className="grad-text">to the penny</span>
            </h2>
            <p>
              Log what you paid. When a card sells, FlipSlab takes out eBay&apos;s fees and your shipping and shows your
              real profit. No spreadsheet needed.
            </p>
          </div>
          <div className="mock panel" aria-hidden>
            {[
              ["Holo Rare · Vintage", "$380.00", "+$204.75", true],
              ["Full Art · Modern", "$95.00", "+$41.10", true],
              ["Reverse Holo · Modern", "$12.00", "−$3.18", false],
            ].map(([n, sold, p, up]) => (
              <div key={n as string} className="mock-line">
                <span className="mock-thumb" />
                <div style={{ flex: 1 }}>
                  <div>{n}</div>
                  <div className="muted small">Sold for {sold}</div>
                </div>
                <b className={up ? "good" : "bad"}>{p}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="feature">
          <div className="feature-copy">
            <span className="eyebrow">Price history</span>
            <h2 style={{ marginTop: 14 }}>
              Sell at the <span className="grad-text">right time</span>
            </h2>
            <p>
              Every price check is saved, so you can watch a card climb or dip before you list it. Sold comps from eBay
              are one tap away.
            </p>
          </div>
          <div className="mock panel" aria-hidden>
            <div className="muted small">Market price</div>
            <div className="mock-big" style={{ fontSize: 30 }}>
              $184.50
            </div>
            <svg viewBox="0 0 300 110" className="mock-line-chart">
              <defs>
                <linearGradient id="mlc" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M0,85 L50,78 L100,82 L150,60 L200,52 L250,40 L300,22 L300,110 L0,110 Z" fill="url(#mlc)" />
              <path d="M0,85 L50,78 L100,82 L150,60 L200,52 L250,40 L300,22" fill="none" stroke="#a78bfa" strokeWidth="2.5" />
            </svg>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="section-head">
          <h2>Questions</h2>
        </div>
        <div className="faq">
          {[
            [
              "What cards does FlipSlab work with?",
              "FlipSlab is built for Pokémon cards, raw or graded. It reads the name, set, number and condition, and pulls market prices for Pokémon singles.",
            ],
            [
              "How does posting to eBay work?",
              "Connect your eBay account once. After that, each card gets a Post to eBay button that uploads your photos, fills in the details and publishes the listing. You can also download a batch file instead. Graded slabs use the batch file for now.",
            ],
            [
              "Where do the prices come from?",
              "Market prices come from TCGplayer data. You can also open eBay sold listings for any card with one tap to see what it actually sold for.",
            ],
            [
              "Is my card info private?",
              "Yes. Your cards and photos are only used to read the card, check prices and create your listings. We never see your eBay password.",
            ],
            [
              "How does the free trial work?",
              "Pro comes with 7 days free. Cancel before the trial ends and you won't be charged. Starter is billed from day one, and a free account gets 10 scans a month with no card needed.",
            ],
          ].map(([q, a]) => (
            <details key={q} className="panel faq-item">
              <summary>{q}</summary>
              <p className="muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="cta-band">
          <h2>Your binder is worth more listed.</h2>
          <p>Start free with 10 scans a month. Plans from $9, and Pro comes with a 7-day free trial.</p>
          <Link href="/lister" className="btn">
            Start listing free
          </Link>
        </div>
      </section>
    </main>
  );
}
