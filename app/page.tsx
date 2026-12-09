import Link from "next/link";

export default function Home() {
  return (
    <main>
      <section className="hero">
        <h1>
          Snap it. Price it.
          <br />
          List it on eBay in seconds.
        </h1>
        <p>
          Take a front and back photo of each card. FlipSlab reads the card, checks what it&apos;s
          worth, and builds the eBay listing for you. Bulk lots go from binder to listed in minutes.
        </p>
        <div className="row" style={{ alignItems: "center" }}>
          <Link href="/lister" className="btn">
            Try it free
          </Link>
          <Link href="/pricing" className="btn ghost">
            See plans
          </Link>
        </div>
      </section>

      <section className="grid3">
        <div className="panel">
          <div className="step-num">STEP 1</div>
          <h3>Snap front and back</h3>
          <p className="muted">Use your phone camera. One card at a time or a whole stack.</p>
        </div>
        <div className="panel">
          <div className="step-num">STEP 2</div>
          <h3>We read and price it</h3>
          <p className="muted">
            Name, set, number and condition flags, plus a market price check so you don&apos;t underprice.
          </p>
        </div>
        <div className="panel">
          <div className="step-num">STEP 3</div>
          <h3>Export to eBay</h3>
          <p className="muted">Titles and prices built for you. Download your batch and upload it to eBay.</p>
        </div>
      </section>
    </main>
  );
}
