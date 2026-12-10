import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page" style={{ textAlign: "center", padding: "90px 0" }}>
      <div className="logo-mark big-mark" aria-hidden />
      <h2>This page got pulled from the pack.</h2>
      <p className="muted" style={{ margin: "12px 0 26px" }}>
        We couldn&apos;t find what you were looking for.
      </p>
      <div className="row" style={{ justifyContent: "center" }}>
        <Link href="/dashboard" className="btn" style={{ flex: "0 0 auto" }}>
          Go to dashboard
        </Link>
        <Link href="/" className="btn ghost" style={{ flex: "0 0 auto" }}>
          Home
        </Link>
      </div>
    </main>
  );
}
