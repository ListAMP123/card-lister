import Link from "next/link";

export default function Success() {
  return (
    <main style={{ padding: "60px 0" }}>
      <h2>You&apos;re in. Welcome to FlipSlab.</h2>
      <p className="muted" style={{ margin: "12px 0 24px" }}>
        Your membership is active. Time to get those cards listed.
      </p>
      <Link href="/lister" className="btn">
        Start listing
      </Link>
    </main>
  );
}
