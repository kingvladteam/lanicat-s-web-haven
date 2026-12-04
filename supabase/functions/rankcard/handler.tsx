import React from "https://esm.sh/react@18.2.0";
import { ImageResponse } from "https://deno.land/x/og_edge@0.0.6/mod.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const GOLD = "#d4a017";
// Only Discord CDNs may be fetched (SSRF protection)
const ALLOWED_HOSTS = new Set(["cdn.discordapp.com", "media.discordapp.net", "images-ext-1.discordapp.net"]);

let fontsPromise: Promise<{ name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" }[]> | null = null;
const loadFonts = () => {
  if (!fontsPromise) {
    const base = "https://cdn.jsdelivr.net/fontsource/fonts/montserrat@latest";
    const list: [string, 400 | 700 | 800][] = [
      ["latin-400", 400], ["cyrillic-400", 400], ["latin-700", 700], ["cyrillic-700", 700], ["latin-800", 800], ["cyrillic-800", 800],
    ];
    fontsPromise = Promise.all(list.map(async ([f, w]) => {
      const r = await fetch(`${base}/${f}-normal.woff`);
      if (!r.ok) throw new Error("font " + f);
      return { name: "Montserrat", data: await r.arrayBuffer(), weight: w, style: "normal" as const };
    })).catch((e) => { fontsPromise = null; throw e; });
  }
  return fontsPromise;
};

const text = (v: string | null, fallback: string, max: number) => {
  const s = (v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (s || fallback).slice(0, max);
};
const num = (v: string | null, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), 1e12) : fallback;
};
const fmt = (n: number) => n.toLocaleString("en-US");

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function loadAvatar(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || !ALLOWED_HOSTS.has(u.hostname)) return null;
    const r = await fetch(u, { signal: AbortSignal.timeout(4000), redirect: "error" });
    const type = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(png|jpeg|webp|gif)/.test(type)) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length > 4 * 1024 * 1024) return null;
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return `data:${type.split(";")[0]};base64,${btoa(bin)}`;
  } catch { return null; }
}

const errorJson = (msg: string, status: number) =>
  new Response(JSON.stringify({ error: msg }), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "GET") return errorJson("Method not allowed", 405);
  try {
    const q = new URL(req.url).searchParams;

    // Optional signed-token check: when RANKCARD_SECRET is set, require sig = HMAC-SHA256 of the sorted params
    const secret = Deno.env.get("RANKCARD_SECRET");
    if (secret) {
      const sig = q.get("sig") ?? "";
      const pairs = [...q.entries()].filter(([k]) => k !== "sig").sort(([a], [b]) => a.localeCompare(b));
      const expected = await hmacHex(secret, pairs.map(([k, v]) => `${k}=${v}`).join("&"));
      if (sig.length !== expected.length || sig !== expected) return errorJson("Invalid signature", 403);
    }

    const username = text(q.get("username"), "unknown", 32);
    const displayname = text(q.get("displayname"), username, 32);
    const server = text(q.get("server"), "Discord", 40);
    const level = num(q.get("level"));
    const xp = num(q.get("xp"));
    const currentxp = num(q.get("currentxp"));
    const nextxp = Math.max(num(q.get("nextxp"), 1), 1);
    const rank = num(q.get("rank"), 0);
    const pct = Math.min(currentxp / nextxp, 1);

    const [fonts, avatar] = await Promise.all([loadFonts(), loadAvatar(q.get("avatar"))]);

    const card = (
      <div style={{ width: 1000, height: 350, display: "flex", fontFamily: "Montserrat", background: "#0a0a0a", padding: 18 }}>
        <div style={{ flex: 1, display: "flex", position: "relative", borderRadius: 28, overflow: "hidden",
          background: "linear-gradient(135deg, #1a1712 0%, #111111 45%, #0d0d0d 100%)", border: "2px solid rgba(212,160,23,0.35)" }}>
          <div style={{ position: "absolute", right: -80, top: -120, width: 360, height: 360, borderRadius: 999, background: "rgba(212,160,23,0.12)", display: "flex" }} />
          <div style={{ position: "absolute", left: 240, bottom: -160, width: 300, height: 300, borderRadius: 999, background: "rgba(212,160,23,0.06)", display: "flex" }} />
          <div style={{ position: "absolute", left: 0, top: 0, width: 8, height: 314, background: GOLD, display: "flex" }} />

          {/* Left */}
          <div style={{ width: 290, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", paddingTop: 6 }}>
            <div style={{ width: 168, height: 168, borderRadius: 999, padding: 5, display: "flex", background: `linear-gradient(135deg, #f0c04a, ${GOLD} 50%, #8a6410)` }}>
              {avatar
                ? <img src={avatar} width={158} height={158} style={{ borderRadius: 999, objectFit: "cover" }} />
                : <div style={{ width: 158, height: 158, borderRadius: 999, background: "#1e1e1e", display: "flex", alignItems: "center", justifyContent: "center", color: GOLD, fontSize: 72, fontWeight: 800 }}>{displayname.charAt(0).toUpperCase()}</div>}
            </div>
            <div style={{ marginTop: 16, color: "#f3efe6", fontSize: displayname.length > 14 ? 21 : 26, fontWeight: 700, maxWidth: 270, display: "flex" }}>{displayname.length > 18 ? displayname.slice(0, 17) + "…" : displayname}</div>
            <div style={{ color: "#8f8a80", fontSize: 17, display: "flex" }}>@{username}</div>
          </div>

          {/* Center */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", paddingRight: 20 }}>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <div style={{ color: GOLD, fontSize: 96, fontWeight: 800, lineHeight: 1, display: "flex" }}>{level}</div>
              <div style={{ color: "#c9c3b6", fontSize: 22, fontWeight: 700, letterSpacing: 6, marginLeft: 14, marginBottom: 14, display: "flex" }}>LEVEL</div>
            </div>
            <div style={{ marginTop: 22, width: 400, height: 22, borderRadius: 999, background: "#242424", display: "flex", border: "1px solid #2f2f2f" }}>
              <div style={{ width: Math.max(pct * 398, pct > 0 ? 22 : 0), height: 20, borderRadius: 999, background: `linear-gradient(90deg, #8a6410, ${GOLD} 60%, #f0c04a)`, display: "flex" }} />
            </div>
            <div style={{ display: "flex", width: 400, justifyContent: "space-between", marginTop: 12 }}>
              <div style={{ color: "#f3efe6", fontSize: 18, fontWeight: 700, display: "flex" }}>{fmt(currentxp)} / {fmt(nextxp)} XP</div>
              <div style={{ color: "#8f8a80", fontSize: 18, display: "flex" }}>Всього: {fmt(xp)} XP</div>
            </div>
          </div>

          {/* Right */}
          <div style={{ width: 230, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", borderLeft: "1px solid rgba(212,160,23,0.18)" }}>
            <div style={{ color: "#8f8a80", fontSize: 16, fontWeight: 700, letterSpacing: 4, display: "flex" }}>RANK</div>
            <div style={{ color: "#f3efe6", fontSize: 72, fontWeight: 800, lineHeight: 1.1, display: "flex" }}>{rank > 0 ? `#${rank}` : "—"}</div>
            <div style={{ color: GOLD, fontSize: 17, fontWeight: 700, maxWidth: 200, textAlign: "center", display: "flex", justifyContent: "center" }}>{server}</div>
          </div>

          {/* Bottom */}
          <div style={{ position: "absolute", left: 30, bottom: 14, display: "flex", alignItems: "center" }}>
            <div style={{ width: 8, height: 8, borderRadius: 999, background: GOLD, display: "flex" }} />
            <div style={{ marginLeft: 8, color: "rgba(212,160,23,0.8)", fontSize: 13, fontWeight: 800, letterSpacing: 5, display: "flex" }}>LANICAT</div>
          </div>
          <div style={{ position: "absolute", right: 30, bottom: 18, display: "flex" }}>
            {[0, 1, 2].map((i) => <div key={i} style={{ width: 22, height: 4, borderRadius: 4, marginLeft: 6, background: GOLD, opacity: 1 - i * 0.3, display: "flex" }} />)}
          </div>
        </div>
      </div>
    );

    return new ImageResponse(card, {
      width: 1000, height: 350, fonts,
      headers: { ...cors, "Cache-Control": "public, max-age=300" },
    });
  } catch (e) {
    console.error("rankcard error", e);
    return errorJson("Не вдалося згенерувати картку", 500);
  }
});
