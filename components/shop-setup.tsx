"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

export default function ShopSetup() {
  const router = useRouter();
  const [name, setName] = useState("Your Print Shop");
  const [slug, setSlug] = useState("your-print-shop");
  const [mode, setMode] = useState("manual");
  const [upi, setUpi] = useState("");
  const [payee, setPayee] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function createShop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const normalizedSlug = slug.trim().toLowerCase();
      const normalizedUpi = upi.trim();
      const normalizedPayee = payee.trim();

      if (!/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/.test(normalizedSlug)) {
        throw new Error("Shop URL must use lowercase letters, numbers and hyphens.");
      }
      if (normalizedUpi && !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,50}$/.test(normalizedUpi)) {
        throw new Error("Enter a valid UPI ID or leave it blank.");
      }
      if (normalizedPayee.length > 100) {
        throw new Error("UPI payee name must be 100 characters or fewer.");
      }

      const { data: shopId, error: createError } = await getSupabase().rpc(
        "create_shop_for_current_user",
        {
          p_name: name.trim(),
          p_slug: normalizedSlug,
          p_print_mode: mode,
          p_upi_vpa: normalizedUpi || null,
          p_upi_payee_name: normalizedPayee || null,
        }
      );

      if (createError || !shopId) {
        throw new Error(createError?.message || "Could not create your shop.");
      }

      setMessage("Your shop and settings were saved. Add your print rates and connect a printer next.");
      router.refresh();
      window.setTimeout(() => window.location.reload(), 250);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Shop setup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" style={{ maxWidth: 700, margin: "0 auto" }}>
      <div className="eyebrow">First-time shop setup</div>
      <h1 className="page-title">Create your print shop</h1>
      <p className="muted">Your signed-in, invited account will become the shop owner. Each shop has its own customers, prices, printer and job records.</p>
      <form onSubmit={createShop}>
        <div className="field">
          <label htmlFor="shop-name">Shop name</label>
          <input id="shop-name" value={name} maxLength={100} onChange={e => setName(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="shop-slug">Customer QR URL slug</label>
          <input id="shop-slug" value={slug} maxLength={50} onChange={e => setSlug(e.target.value.toLowerCase())} required />
          <span className="small">/s/{slug || "your-shop-name"}</span>
        </div>
        <div className="field">
          <label htmlFor="print-mode">Printing mode</label>
          <select id="print-mode" value={mode} onChange={e => setMode(e.target.value)}>
            <option value="manual">Manual / staff approved (recommended for pilot)</option>
            <option value="automatic">Automatic after payment verification</option>
          </select>
        </div>
        <div className="row-fields">
          <div className="field">
            <label htmlFor="upi-vpa">UPI ID (optional)</label>
            <input id="upi-vpa" value={upi} onChange={e => setUpi(e.target.value)} placeholder="shopname@bank" autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="upi-payee">UPI payee name</label>
            <input id="upi-payee" value={payee} onChange={e => setPayee(e.target.value)} maxLength={100} />
          </div>
        </div>
        <div className="notice">Shop details are saved together. Configure your own A4 rates and connect a printer before accepting orders.</div>
        {error && <p role="alert" className="notice error">{error}</p>}
        {message && <p role="status" className="notice success">{message}</p>}
        <div className="actions">
          <button className="button" disabled={busy}>{busy ? "Creating shop…" : "Create shop"}</button>
        </div>
      </form>
    </section>
  );
}
