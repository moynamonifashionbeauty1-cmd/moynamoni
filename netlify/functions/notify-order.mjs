// Sends a new order to Telegram right away (called by the order form after it is saved).
// Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID environment variables.

const esc = (s) => String(s ?? "").slice(0, 300).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toLatin = (s) => String(s ?? "").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d));

export default async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  let d;
  try { d = await req.json(); } catch { return new Response("bad request", { status: 400 }); }
  if (!d || d["bot-field"]) return new Response("ok");

  const phone = toLatin(d.phone).replace(/[^\d+]/g, "");
  if (!String(d.name || "").trim() || phone.length < 11 || phone.length > 16 || !String(d.address || "").trim()) {
    return new Response("invalid", { status: 400 });
  }

  const token = Netlify.env.get("TELEGRAM_BOT_TOKEN");
  const chatId = Netlify.env.get("TELEGRAM_CHAT_ID");
  if (!token || !chatId) return new Response("telegram not configured", { status: 500 });

  const time = new Date().toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" });
  const text = [
    "🛒 <b>নতুন অর্ডার এসেছে!</b>",
    "",
    "👤 নাম: " + esc(d.name),
    "📞 ফোন: " + esc(d.phone),
    "🏠 ঠিকানা: " + esc(d.address),
    "",
    "📦 প্রোডাক্ট: " + esc(d.product),
    "🔢 পরিমাণ: " + esc(d.quantity),
    "💰 দাম: " + esc(d.unit_price) + " টাকা",
    "✅ মোট: <b>" + esc(d.total) + " টাকা</b>",
    "",
    "🕒 সময়: " + esc(time),
    "📲 কল করুন: " + esc(phone),
  ].join("\n");

  const res = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  if (!res.ok) {
    console.error("Telegram error", res.status, await res.text());
    return new Response("telegram error", { status: 502 });
  }
  return new Response("ok");
};

export const config = { path: "/api/notify-order" };
