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
            <p>Use your phone camera. One card at a time or work through a whole stack.</p>
          </div>
          <div className="panel step">
            <div className="num">2</div>
            <h3>We read and price it</h3>
            <p>Name, set, number and condition flags, plus a market price so you never underprice a hit.</p>
          </div>
          <div className="panel step">
            <div className="num">3</div>
            <h3>Send it to eBay</h3>
            <p>Clean, search-friendly titles and prices, ready to upload as one batch.</p>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="stats">
          <div className="panel stat">
            <div className="val grad-text">~10 sec</div>
            <div className="lbl">to read and price a card</div>
          </div>
          <div className="panel stat">
            <div className="val grad-text">80 chars</div>
            <div className="lbl">eBay titles, built to max length</div>
          </div>
          <div className="panel stat">
            <div className="val grad-text">1 click</div>
            <div className="lbl">to export your whole batch</div>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="cta-band">
          <h2>Your binder is worth more listed.</h2>
          <p>7 days free, then plans from $9 a month. Cancel anytime.</p>
          <Link href="/lister" className="btn">
            Start listing free
          </Link>
        </div>
      </section>
    </main>
  );
}
