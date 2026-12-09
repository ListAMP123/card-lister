"use client";

import { useState } from "react";

type Card = {
  cardName?: string;
  setName?: string | null;
  cardNumber?: string | null;
  condition?: string | null;
  flags?: string[];
  confidence?: number;
  error?: string;
};

type Item = { id: number; front: string; back: string; result?: Card; busy?: boolean };

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [pending, setPending] = useState<{ front?: string }>({});
  const [step, setStep] = useState<"front" | "back">("front");

  // Photos come in front then back, one card at a time.
  async function addPhoto(file: File) {
    const data = await readFile(file);
    if (step === "front") {
      setPending({ front: data });
      setStep("back");
      return;
    }
    const id = Date.now();
    const item: Item = { id, front: pending.front!, back: data, busy: true };
    setItems((prev) => [...prev, item]);
    setPending({});
    setStep("front");

    const res = await fetch("/api/identify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ front: item.front, back: item.back }),
    });
    const result: Card = await res.json();
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, busy: false, result } : i)));
  }

  return (
    <main style={{ maxWidth: 900, margin: "40px auto", padding: "0 20px", fontFamily: "system-ui" }}>
      <h1>Pokémon Card Lister</h1>
      <p>
        Take a <b>front</b> photo, then a <b>back</b> photo, for each card.
      </p>

      <div style={{ padding: 20, border: "1px dashed #999", borderRadius: 12, marginBottom: 24 }}>
        <p>
          Next photo: <b>{step === "front" ? "FRONT" : "BACK"}</b>
        </p>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) addPhoto(f);
            e.target.value = "";
          }}
        />
      </div>

      {items.map((item) => (
        <div key={item.id} style={{ display: "flex", gap: 16, padding: 16, border: "1px solid #ddd", borderRadius: 12, marginBottom: 12 }}>
          <img src={item.front} alt="front" style={{ width: 110, borderRadius: 6 }} />
          <img src={item.back} alt="back" style={{ width: 110, borderRadius: 6 }} />
          <div>
            {item.busy && <p>Reading card…</p>}
            {item.result && !item.result.error && (
              <>
                <h3 style={{ margin: "0 0 6px" }}>{item.result.cardName ?? "Unknown card"}</h3>
                <p style={{ margin: 0 }}>
                  {item.result.setName ?? "Set unknown"} · #{item.result.cardNumber ?? "?"} · {item.result.condition ?? "condition unknown"}
                </p>
                {item.result.flags && item.result.flags.length > 0 && (
                  <p style={{ color: "#b45309" }}>⚠ {item.result.flags.join(", ")}</p>
                )}
              </>
            )}
            {item.result?.error && <p style={{ color: "red" }}>{item.result.error}</p>}
          </div>
        </div>
      ))}
    </main>
  );
}
