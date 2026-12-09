export const metadata = { title: "Privacy | FlipSlab" };

export default function Privacy() {
  return (
    <main className="page" style={{ maxWidth: 720 }}>
      <h2>Privacy policy</h2>
      <div className="muted" style={{ display: "grid", gap: 14, marginTop: 18 }}>
        <p>FlipSlab helps you turn photos of your trading cards into eBay listings. This page explains what we handle and why.</p>
        <p>
          <b>Card photos.</b> Photos you take are sent to our card-reading service to identify the card, and to eBay
          when you choose to post a listing. We don&apos;t sell your photos or use them for advertising.
        </p>
        <p>
          <b>eBay connection.</b> When you connect eBay, eBay gives FlipSlab permission to create listings on your account.
          That permission is stored encrypted in your own browser, and you can disconnect at any time. We never see your eBay password.
        </p>
        <p>
          <b>Payments.</b> Memberships are processed by Stripe. FlipSlab never sees or stores your full card number.
        </p>
        <p>
          <b>Contact.</b> Questions about your data? Reach out through the contact details on this site.
        </p>
      </div>
    </main>
  );
}
