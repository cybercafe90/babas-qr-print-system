"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

export default function ShopPaymentSettings({
  shopId,
  initialUpiVpa,
  initialPayeeName,
}: {
  shopId: string;
  initialUpiVpa: string | null;
  initialPayeeName: string | null;
}) {
  const [upi, setUpi] = useState(initialUpiVpa || "");
  const [payee, setPayee] = useState(initialPayeeName || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setUpi(initialUpiVpa || "");
    setPayee(initialPayeeName || "");
  }, [shopId, initialUpiVpa, initialPayeeName]);

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const vpa = upi.trim();
      const payeeName = payee.trim();
      if (vpa && !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,50}$/.test(vpa)) {
        throw new Error("Enter a valid UPI ID, for example shopname@bank.");
      }
      if (payeeName.length > 100) throw new Error("Payee name must be 100 characters or fewer.");
      const { error: updateError } = await getSupabase()
        .from("shops")
        .update({ upi_vpa: vpa || null, upi_payee_name: vpa ? payeeName || null : null })
        .eq("id", shopId).select("id").single();
      if (updateError) throw new Error(updateError.message);
      setMessage(vpa
        ? "UPI details saved. Customers will see this ID after uploading a document; verify the payee name before accepting payment."
        : "UPI details cleared. Customers will be asked to pay by cash or another method approved by the shop.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save payment settings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" style={{ marginBottom: 18 }}>
      <div className="eyebrow">Customer payment settings</div>
      <h2>Manual UPI details</h2>
      <p className="muted">Set the UPI ID customers should pay after their document is uploaded. UPI references remain manual: staff must verify each UTR before printing.</p>
      <div className="row-fields">
        <div className="field">
          <label htmlFor="shop-upi-vpa">UPI ID</label>
          <input id="shop-upi-vpa" value={upi} maxLength={150} onChange={e => setUpi(e.target.value)} placeholder="shopname@bank" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="shop-upi-payee">Payee name shown to customers</label>
          <input id="shop-upi-payee" value={payee} maxLength={100} onChange={e => setPayee(e.target.value)} placeholder="Registered account name" />
        </div>
      </div>
      <p className="small">Customers are instructed to verify the payee name in their UPI app. Configure only an account controlled by this shop.</p>
      {error && <p role="alert" className="notice error">{error}</p>}
      {message && <p role="status" className="notice success">{message}</p>}
      <button className="button" type="button" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save UPI settings"}</button>
    </section>
  );
}
