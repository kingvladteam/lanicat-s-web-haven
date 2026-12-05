import React from "https://esm.sh/react@18.2.0";
import { ImageResponse } from "https://deno.land/x/og_edge@0.0.6/mod.ts";

import { corsHeaders as cors } from "npm:@supabase/supabase-js@2/cors";
import { safeText as text, shortenText, firstGrapheme } from "./text.ts";

const WIDTH = 1200;
const HEIGHT = 420;
const theme = {
  background: "#0a0a0a", surface: "#111111", foreground: "#f3efe6", muted: "#9e988e",
  gold: "#d4a017", goldBright: "#f0c04a", goldDark: "#8a6410",
  border: "rgba(212,160,23,0.35)", divider: "rgba(212,160,23,0.18)",
  track: "#242424", trackBorder: "#2f2f2f", avatar: "#1e1e1e",
};
const GOLD = theme.gold;
// Only Discord CDNs may be fetched (SSRF protection)
const ALLOWED_HOSTS = new Set(["cdn.discordapp.com", "media.discordapp.net", "images-ext-1.discordapp.net"]);

let fontsPromise: Promise<{ name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" }[]> | null = null;
const loadFonts = () => {
  if (!fontsPromise) {
    const base = "https://cdn.jsdelivr.net/npm/@fontsource/montserrat@5.2.6/files";
    const list: [string, 400 | 700 | 800][] = [
      ["latin-400", 400], ["cyrillic-400", 400], ["latin-700", 700], ["cyrillic-700", 700], ["latin-800", 800], ["cyrillic-800", 800],
    ];
    fontsPromise = Promise.all(list.map(async ([f, w]) => {
      const r = await fetch(`${base}/montserrat-${f}-normal.woff`);
      if (!r.ok) throw new Error("font " + f);
      const data = await r.arrayBuffer();
      if (new TextDecoder().decode(data.slice(0, 4)) !== "wOFF") throw new Error("Invalid font " + f);
      return { name: "Montserrat", data, weight: w, style: "normal" as const };
    })).catch((e) => { fontsPromise = null; throw e; });
  }
  return fontsPromise;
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
    const userid = /^\d{1,20}$/.test(q.get("userid") ?? "") ? q.get("userid") : null;
    const level = num(q.get("level"));
    const xp = num(q.get("xp"));
    const currentxp = num(q.get("currentxp"));
    const nextxp = Math.max(num(q.get("nextxp"), 1), 1);
    const rank = num(q.get("rank"), 0);
    const pct = Math.min(currentxp / nextxp, 1);

    const [fonts, avatar] = await Promise.all([loadFonts(), loadAvatar(q.get("avatar"))]);

    const card = (
      <div style={{ width: WIDTH, height: HEIGHT, display: "flex", fontFamily: "Montserrat", background: theme.background, padding: 22 }}>
        <div style={{ flex: 1, display: "flex", position: "relative", borderRadius: 32, overflow: "hidden",
          background: theme.surface, border: `2px solid ${theme.border}` }}>
          <div style={{ position: "absolute", left: 0, top: 0, width: 8, height: 376, background: GOLD, display: "flex" }} />
          <div style={{ position: "absolute", left: 340, top: 30, display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 5, height: 24, background: GOLD, borderRadius: 2, display: "flex" }} />
            <div style={{ color: GOLD, fontSize: 24, fontWeight: 700, display: "flex" }}>Модуль рівнів Lanicat</div>
          </div>

          <div style={{ width: 310, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 190, height: 190, borderRadius: 999, padding: 6, display: "flex", background: `linear-gradient(135deg, ${theme.goldBright}, ${GOLD} 50%, ${theme.goldDark})` }}>
              {avatar
                ? <img src={avatar} width={178} height={178} style={{ borderRadius: 999, objectFit: "cover" }} />
                : <div style={{ width: 178, height: 178, borderRadius: 999, background: theme.avatar, display: "flex", alignItems: "center", justifyContent: "center", color: GOLD, fontSize: 80, fontWeight: 800 }}>{firstGrapheme(displayname)}</div>}
            </div>
            <div style={{ marginTop: 18, color: theme.foreground, fontSize: displayname.length > 14 ? 24 : 30, fontWeight: 700, maxWidth: 280, display: "flex", textAlign: "center" }}>{shortenText(displayname, 18)}</div>
            <div style={{ marginTop: 5, color: theme.muted, fontSize: 18, maxWidth: 280, display: "flex" }}>@{shortenText(username, 22)}</div>
            {userid && <div style={{ marginTop: 6, color: theme.muted, fontSize: 13, display: "flex" }}>ID: {userid}</div>}
          </div>

          <div style={{ width: 550, flexShrink: 0, display: "flex", flexDirection: "column", justifyContent: "center", paddingTop: 64, paddingLeft: 30, paddingRight: 30 }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 16 }}>
              <div style={{ color: GOLD, fontSize: String(level).length > 5 ? 42 : 108, fontWeight: 800, lineHeight: 1, display: "flex" }}>{level}</div>
              <div style={{ color: theme.foreground, fontSize: 25, fontWeight: 700, marginBottom: 14, display: "flex" }}>РІВЕНЬ</div>
            </div>
            <div style={{ marginTop: 26, width: 490, height: 26, borderRadius: 999, background: theme.track, display: "flex", border: `1px solid ${theme.trackBorder}` }}>
              <div style={{ width: Math.max(pct * 488, pct > 0 ? 26 : 0), height: 24, borderRadius: 999, background: `linear-gradient(90deg, ${theme.goldDark}, ${GOLD} 60%, ${theme.goldBright})`, display: "flex" }} />
            </div>
            <div style={{ marginTop: 14, color: theme.foreground, fontSize: 22, fontWeight: 700, display: "flex" }}>{fmt(currentxp)} / {fmt(nextxp)} XP</div>
            <div style={{ marginTop: 8, color: theme.muted, fontSize: 19, display: "flex" }}>Всього: {fmt(xp)} XP</div>
          </div>

          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", borderLeft: `1px solid ${theme.divider}`, padding: 20 }}>
            <div style={{ color: theme.muted, fontSize: 23, fontWeight: 700, display: "flex" }}>Позиція в топі</div>
            <div style={{ marginTop: 14, marginBottom: 16, color: theme.foreground, fontSize: String(rank).length > 5 ? 26 : 84, fontWeight: 800, lineHeight: 1.1, display: "flex" }}>{rank > 0 ? `#${rank}` : "—"}</div>
            <div style={{ color: GOLD, fontSize: 20, fontWeight: 700, maxWidth: 230, textAlign: "center", display: "flex", justifyContent: "center", overflowWrap: "anywhere" }}>{shortenText(server, 32)}</div>
          </div>
        </div>
      </div>
    );

    return new ImageResponse(card, {
      width: WIDTH, height: HEIGHT, fonts,
      headers: { ...cors, "Cache-Control": "public, max-age=300" },
    });
  } catch (e) {
    console.error("rankcard error", e);
    return errorJson("Не вдалося згенерувати картку", 500);
  }
});
