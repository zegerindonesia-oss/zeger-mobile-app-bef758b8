import { createLovableAiGatewayRunIdFetch } from "../_shared/run-id.ts";
import { getCallerId } from "../_shared/auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.55.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-lovable-aig-run-id",
  "Access-Control-Expose-Headers": "X-Lovable-AIG-Run-ID",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) return json({ error: "AI belum dikonfigurasi" }, 500);

    // Only signed-in staff (users with an active staff profile) may use the AI parser
    const callerId = await getCallerId(req);
    if (!callerId) return json({ error: "Unauthorized" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: staff } = await admin.from("profiles").select("id, role, is_active").eq("user_id", callerId).maybeSingle();
    if (!staff || staff.is_active === false || staff.role === "customer") return json({ error: "Forbidden" }, 403);

    const { transcript, products, modifiers, already } = await req.json();
    const alreadyTxt = Array.isArray(already) ? already.slice(0, 50).join("; ") : "";
    if (!transcript || typeof transcript !== "string" || transcript.length > 3000) {
      return json({ error: "Transkrip tidak valid" }, 400);
    }
    const catalog = (Array.isArray(products) ? products : [])
      .slice(0, 400)
      .map((p: any) => `${p.id}|${p.name}`)
      .join("\n");
    const modList = (Array.isArray(modifiers) ? modifiers : []).join(", ");

    const prompt = `Kamu adalah parser pesanan kasir coffee shop Indonesia.
Ubah ucapan kasir/pelanggan menjadi daftar item. Cocokkan nama produk dengan katalog (toleran salah ucap, singkatan, sinonim seperti "aren"="Kopi Susu Aren").
Pilihan modifier yang valid (gunakan teks persis): ${modList}
Jika satu produk diucapkan dengan varian berbeda (misal "dua, satu less sugar satu normal"), pecah jadi beberapa item.
Catatan bebas (misal "dipanasin", "pisah es") masukkan ke notes.
Ucapan bisa berupa percakapan bebas kasir dan pelanggan. Abaikan basa-basi ("silakan kak", "pesannya apa", "ada lagi?").
Item yang SUDAH tercatat: ${alreadyTxt || "(belum ada)"}. Jangan kembalikan lagi item itu jika hanya diulang/dikonfirmasi ("jadi aren dua ya"). Kembalikan hanya tambahan baru. Jika pelanggan jelas MEMBATALKAN item, abaikan saja.
Deteksi juga nomor HP pelanggan (angka atau diucapkan, misal "nol delapan satu dua..." = "0812..."), tulis digit saja, kosongkan jika tidak ada/tidak lengkap (min 10 digit). Deteksi nama pelanggan jika disebut ("atas nama Budi").
Balas HANYA JSON tanpa markdown dengan format:
{"items":[{"product_id":"...","qty":1,"modifiers":["..."],"notes":""}],"unmatched":["frasa menu yang tidak ditemukan"],"phone":"","customer_name":""}

KATALOG (id|nama):
${catalog}

UCAPAN: "${transcript}"`;

    const gateway = createLovableAiGatewayRunIdFetch(
      req.headers.get("X-Lovable-AIG-Run-ID") ?? undefined,
    );
    const upstream = await gateway.fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      signal: req.signal,
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": apiKey,
        "X-Lovable-AIG-SDK": "fetch",
      },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        input: prompt,
        stream: true,
        store: false,
        reasoning: { effort: "low", summary: "auto" },
        include: ["reasoning.encrypted_content"],
      }),
    });

    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text().catch(() => "");
      const msg =
        upstream.status === 402
          ? "Kredit AI habis. Tambahkan kredit di Settings → Plans & credits."
          : upstream.status === 429
            ? "Terlalu banyak permintaan, coba lagi sebentar."
            : `AI error (${upstream.status})`;
      console.error("gateway error", upstream.status, text.slice(0, 300));
      return json({ error: msg }, upstream.status);
    }

    // Consume SSE server-side
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let out = "";
    let streamErr = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const evt = JSON.parse(data);
          if (evt.type === "response.output_text.delta") out += evt.delta ?? "";
          if (evt.type === "error" || evt.type === "response.failed") {
            streamErr = evt.error?.message || evt.response?.error?.message || "AI gagal";
          }
        } catch { /* ignore */ }
      }
    }
    if (streamErr) return json({ error: streamErr }, 502);
    if (!out.trim()) return json({ error: "AI tidak memberi jawaban" }, 502);

    const match = out.match(/\{[\s\S]*\}/);
    let parsed: any = { items: [], unmatched: [] };
    try {
      parsed = JSON.parse(match ? match[0] : out);
    } catch {
      return json({ error: "Format jawaban AI tidak valid" }, 502);
    }
    return json({
      items: parsed.items ?? [],
      unmatched: parsed.unmatched ?? [],
      phone: String(parsed.phone ?? "").replace(/\D/g, ""),
      customer_name: String(parsed.customer_name ?? "").trim(),
    });
  } catch (e) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
