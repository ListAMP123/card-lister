# FlipSlab

Snap front and back photos of trading cards; FlipSlab reads each card, checks a market price, and builds eBay-ready listings (CSV batch export). Memberships via Stripe ($9 Starter, $20 Pro).

## Environment variables (set in Vercel)

| Name | Needed for |
| --- | --- |
| `ANTHROPIC_API_KEY` | Reading cards from photos |
| `STRIPE_SECRET_KEY` | Membership checkout (use the FlipSlab **sandbox/test** key until launch) |
| `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO` | Optional: Stripe price IDs; otherwise $9 / $20 monthly are created at checkout |
| `POKEMONTCG_API_KEY` | Optional: higher rate limit for price checks |

## Run locally

```
npm install
npm run dev
```
