import { getStore } from "@netlify/blobs";
import { randomUUID, createHash, timingSafeEqual } from "node:crypto";

const sha = (s) => createHash("sha256").update(String(s)).digest();

// Returns true when the request carries the admin password set in the
// ADMIN_PASSWORD environment variable (Netlify UI > Environment variables).
export function isAdmin(req) {
  const expected = Netlify.env.get("ADMIN_PASSWORD");
  if (!expected) return false;
  const given = req.headers.get("x-admin-key") || "";
  return timingSafeEqual(sha(given), sha(expected));
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });


const productsStore = () => getStore({ name: "products", consistency: "strong" });
const imagesStore = () => getStore({ name: "product-images", consistency: "strong" });

const readList = async () => (await productsStore().get("list", { type: "json" })) || [];
const writeList = (list) => productsStore().setJSON("list", list);

const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(String(v ?? "").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};
const text = (v, max) => String(v ?? "").trim().slice(0, max);

async function saveImage(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m) throw new Error("ছবির ফরম্যাট ঠিক নেই (JPG, PNG বা WEBP দিন)");
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > 3 * 1024 * 1024) throw new Error("ছবি ৩ MB-এর বেশি বড়");
  const key = randomUUID();
  await imagesStore().set(key, bytes, { metadata: { type: m[1] } });
  return key;
}

export default async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const list = await readList();
    const all = url.searchParams.get("all") === "1";
    if (all) {
      if (!isAdmin(req)) return json({ error: "unauthorized" }, 401);
      return json({ products: list });
    }
    return json({ products: list.filter((p) => p.active !== false) });
  }

  if (!isAdmin(req)) return json({ error: "ভুল পাসওয়ার্ড" }, 401);

  if (req.method === "DELETE") {
    const id = url.searchParams.get("id");
    const list = await readList();
    const item = list.find((p) => p.id === id);
    if (!item) return json({ error: "প্রোডাক্ট পাওয়া যায়নি" }, 404);
    if (item.imageKey) await imagesStore().delete(item.imageKey);
    await writeList(list.filter((p) => p.id !== id));
    return json({ ok: true });
  }

  if (req.method === "POST") {
    let body;
    try { body = await req.json(); } catch { return json({ error: "ভুল ডাটা" }, 400); }
    if (body.action === "login") return json({ ok: true });

    const p = body.product || {};
    const name = text(p.name, 120);
    const price = num(p.price);
    if (!name) return json({ error: "প্রোডাক্টের নাম দিন" }, 400);
    if (price === null) return json({ error: "সঠিক দাম দিন" }, 400);

    const list = await readList();
    const existing = p.id ? list.find((x) => x.id === p.id) : null;
    const item = existing || { id: randomUUID(), createdAt: new Date().toISOString() };
    Object.assign(item, {
      name,
      price,
      oldPrice: num(p.oldPrice),
      size: text(p.size, 40),
      description: text(p.description, 600),
      active: p.active !== false,
      updatedAt: new Date().toISOString(),
    });

    if (body.imageData) {
      try {
        const key = await saveImage(body.imageData);
        if (item.imageKey) await imagesStore().delete(item.imageKey);
        item.imageKey = key;
        item.image = `/api/image/${key}`;
      } catch (e) {
        return json({ error: e.message }, 400);
      }
    }

    if (!existing) list.push(item);
    await writeList(list);
    return json({ ok: true, product: item });
  }

  return json({ error: "method not allowed" }, 405);
};

export const config = { path: "/api/products" };
