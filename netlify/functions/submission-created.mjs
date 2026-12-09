// Runs automatically every time a Netlify form is submitted.
// Sends new orders to a Telegram chat.
// Needs two environment variables: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default async (req) => {
  let body;
  try { body = await req.json(); } catch { return new Response("bad request", { status: 400 }); }
  const p = body.payload || {};
  if (p.form_name !== "order") return new Response("skipped");

  const token = Netlify.env.get("TELEGRAM_BOT_TOKEN");
  const chatId = Netlify.env.get("TELEGRAM_CHAT_ID");
  if (!token || !chatId) return new Response("telegram not configured");

  const d = p.data || {};
  const time = new Date(p.created_at || Date.now()).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" });
  const phone = String(d.phone || "").replace(/[^\d+]/g, "");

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
    phone ? "📲 কল করুন: " + esc(phone) : "",
  ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");

  const res = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  if (!res.ok) console.error("Telegram error", res.status, await res.text());
  return new Response("ok");
};
