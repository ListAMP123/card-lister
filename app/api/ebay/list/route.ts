import { accessToken, ebayError, ebayFetch, ebaySite, apiHost } from "@/lib/ebay";

// Posts one card to the seller's eBay account as a fixed-price listing.
// Flow: upload photos -> make sure a ship-from location exists -> pick the seller's
// business policies -> create inventory item -> create offer -> publish.

const CATEGORY_CCG_SINGLES = "183454";

// eBay's ungraded trading-card condition descriptor (40001) values.
const CARD_CONDITION: Record<string, string> = {
  "Near Mint": "400010", // Near Mint or Better
  "Lightly Played": "400015", // Lightly Played (Excellent)
  "Moderately Played": "400016", // Moderately Played (Very Good)
  "Heavily Played": "400017", // Heavily Played (Poor)
  Damaged: "400013", // Poor
};

type Body = {
  title: string;
  price: string;
  zip: string;
  front: string;
  back: string;
  extras?: string[];
  card: {
    cardName?: string;
    setName?: string | null;
    cardNumber?: string | null;
    rarity?: string | null;
    language?: string | null;
    isGraded?: boolean;
    condition?: string | null;
    finish?: string | null;
    features?: string[];
    year?: string | null;
  };
  listing?: { description?: string; bestOffer?: boolean; quantity?: number };
};

async function uploadImage(token: string, dataUrl: string) {
  const [meta, data] = dataUrl.split(",");
  const type = meta.slice(5, meta.indexOf(";"));
  const form = new FormData();
  form.append("image", new Blob([Buffer.from(data, "base64")], { type }), `card.${type.split("/")[1] ?? "jpg"}`);
  const host = apiHost().replace("://api.", "://apim.");
  const res = await fetch(`${host}/commerce/media/v1_beta/image/create_image_from_file`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.imageUrl) throw new Error(ebayError(json, "Photo upload to eBay failed"));
  return json.imageUrl as string;
}

async function firstPolicy(token: string, kind: "fulfillment" | "payment" | "return") {
  const r = await ebayFetch(token, `/sell/account/v1/${kind}_policy?marketplace_id=EBAY_US`);
  const list = (r.body as Record<string, { [k: string]: string }[]>)?.[`${kind}Policies`] ?? [];
  return list[0]?.[`${kind}PolicyId`] ?? null;
}

export async function POST(req: Request) {
  const token = await accessToken();
  if (!token) return Response.json({ error: "Connect your eBay account first." }, { status: 401 });

  const b = (await req.json()) as Body;
  const price = Number(b.price);
  if (!b.title || !(price > 0)) return Response.json({ error: "Add a title and a price first." }, { status: 400 });
  if (!/^\d{5}$/.test(b.zip ?? "")) return Response.json({ error: "Add your 5-digit ship-from ZIP code." }, { status: 400 });
  if (b.card?.isGraded) {
    return Response.json({ error: "Graded slabs can't be posted directly yet. Use the CSV download for now." }, { status: 400 });
  }

  try {
    // 1. Photos
    const shots = [b.front, b.back, ...(Array.isArray(b.extras) ? b.extras.slice(0, 8) : [])].filter((x) => typeof x === "string" && x.startsWith("data:image/"));
    const imageUrls: string[] = [];
    for (const shot of shots) imageUrls.push(await uploadImage(token, shot));

    // 2. Ship-from location (one per ZIP; 409 means it already exists)
    const locationKey = `flipslab-${b.zip}`;
    const loc = await ebayFetch(token, `/sell/inventory/v1/location/${locationKey}`, {
      method: "POST",
      body: JSON.stringify({
        location: { address: { postalCode: b.zip, country: "US" } },
        locationTypes: ["WAREHOUSE"],
        name: "FlipSlab ship-from",
        merchantLocationStatus: "ENABLED",
      }),
    });
    if (!loc.ok && loc.status !== 409) throw new Error(ebayError(loc.body, "Couldn't set your ship-from location"));

    // 3. Business policies
    const [fulfillmentPolicyId, paymentPolicyId, returnPolicyId] = await Promise.all([
      firstPolicy(token, "fulfillment"),
      firstPolicy(token, "payment"),
      firstPolicy(token, "return"),
    ]);
    if (!fulfillmentPolicyId || !paymentPolicyId || !returnPolicyId) {
      return Response.json(
        {
          error: "Your eBay account needs shipping, payment and return policies first. Set them up in eBay Seller Hub, then try again.",
          link: `${ebaySite()}/sh/settings/business-policies`,
        },
        { status: 400 },
      );
    }

    // 4. Inventory item
    const c = b.card ?? {};
    const sku = `FS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
    const aspects: Record<string, string[]> = { Game: ["Pokémon TCG"], Graded: ["No"] };
    if (c.cardName) aspects["Card Name"] = [c.cardName];
    if (c.setName) aspects["Set"] = [c.setName];
    if (c.cardNumber) aspects["Card Number"] = [c.cardNumber];
    if (c.rarity) aspects["Rarity"] = [c.rarity];
    aspects["Language"] = [c.language || "English"];
    if (c.finish) aspects["Finish"] = [c.finish];
    if (c.features?.length) aspects["Features"] = c.features.slice(0, 10);
    if (c.year) aspects["Year Manufactured"] = [c.year];
    aspects["Manufacturer"] = ["The Pokémon Company"];
    const qty = Math.min(99, Math.max(1, Math.floor(Number(b.listing?.quantity) || 1)));
    const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
    const description = (b.listing?.description?.trim() || b.title)
      .slice(0, 4000)
      .split(/\n{2,}/)
      .map((para) => `<p>${esc(para).replace(/\n/g, "<br>")}</p>`)
      .join("");

    const item = await ebayFetch(token, `/sell/inventory/v1/inventory_item/${sku}`, {
      method: "PUT",
      body: JSON.stringify({
        availability: { shipToLocationAvailability: { quantity: qty } },
        condition: "USED_VERY_GOOD",
        conditionDescriptors: [{ name: "40001", values: [CARD_CONDITION[c.condition ?? ""] ?? "400010"] }],
        product: { title: b.title.slice(0, 80), aspects, imageUrls },
      }),
    });
    if (!item.ok) throw new Error(ebayError(item.body, "Couldn't create the eBay item"));

    // 5. Offer
    const offer = await ebayFetch(token, `/sell/inventory/v1/offer`, {
      method: "POST",
      body: JSON.stringify({
        sku,
        marketplaceId: "EBAY_US",
        format: "FIXED_PRICE",
        availableQuantity: qty,
        categoryId: CATEGORY_CCG_SINGLES,
        merchantLocationKey: locationKey,
        listingDescription: description,
        listingPolicies: {
          fulfillmentPolicyId,
          paymentPolicyId,
          returnPolicyId,
          ...(b.listing?.bestOffer ? { bestOfferTerms: { bestOfferEnabled: true } } : {}),
        },
        pricingSummary: { price: { value: price.toFixed(2), currency: "USD" } },
      }),
    });
    const offerId = (offer.body as { offerId?: string })?.offerId;
    if (!offer.ok || !offerId) throw new Error(ebayError(offer.body, "Couldn't create the eBay offer"));

    // 6. Publish
    const pub = await ebayFetch(token, `/sell/inventory/v1/offer/${offerId}/publish`, { method: "POST" });
    const listingId = (pub.body as { listingId?: string })?.listingId;
    if (!pub.ok || !listingId) throw new Error(ebayError(pub.body, "eBay didn't accept the listing"));

    return Response.json({ listingId, url: `${ebaySite()}/itm/${listingId}` });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Posting to eBay failed" }, { status: 502 });
  }
}
