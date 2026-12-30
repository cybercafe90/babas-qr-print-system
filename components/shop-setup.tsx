"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

export default function ShopSetup() {
  const router=useRouter();
  const [name,setName]=useState("BABA'S CYBER CAFE");
  const [slug,setSlug]=useState("babas-cyber-cafe");
  const [mode,setMode]=useState("manual");
  const [upi,setUpi]=useState("");
  const [payee,setPayee]=useState("BABA'S CYBER CAFE");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  async function createShop(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");setMessage("");
    try {
      if(!/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/.test(slug)) throw new Error("Shop URL must use lowercase letters, numbers and hyphens.");
      if(upi && !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,50}$/.test(upi)) throw new Error("Enter a valid UPI ID or leave it blank.");
      const supabase=getSupabase();
      const {data:shopId,error:createError}=await supabase.rpc("create_shop_for_current_user",{p_name:name.trim(),p_slug:slug.trim()});
      if(createError||!shopId) throw new Error(createError?.message||"Could not create your shop.");
      const {error:updateError}=await supabase.from("shops").update({
        print_mode:mode,
        upi_vpa:upi.trim()||null,
        upi_payee_name:payee.trim()||null
      }).eq("id",shopId);
      if(updateError) throw new Error("Shop was created, but settings could not be saved: "+updateError.message);
      const priceRows=[
        {shop_id:shopId,paper_size:"A4",color_mode:"bw",sides:"single",price_paise:500,pricing_basis:"per_page"},
        {shop_id:shopId,paper_size:"A4",color_mode:"color",sides:"single",price_paise:900,pricing_basis:"per_page"},
        {shop_id:shopId,paper_size:"A4",color_mode:"bw",sides:"duplex",price_paise:900,pricing_basis:"per_sheet"},
        {shop_id:shopId,paper_size:"A4",color_mode:"color",sides:"duplex",price_paise:1500,pricing_basis:"per_sheet"}
      ];
      const {error:priceError}=await supabase.from("print_prices").insert(priceRows);
      if(priceError) throw new Error("Shop created, but print prices need to be saved from the pricing settings: "+priceError.message);
      setMessage("Shop and initial A4 print rates created. Opening the shop dashboard…");
      router.refresh();
      window.location.reload();
    } catch(err) {setError(err instanceof Error?err.message:"Shop setup failed.");}
    finally {setBusy(false);}
  }

  return <section className="panel" style={{maxWidth:700,margin:"0 auto"}}>
    <div className="eyebrow">First-time shop setup</div>
    <h1 className="page-title">Create your print shop</h1>
    <p className="muted">Your signed-in account will become the shop owner. Public registration is disabled; only an invited account should reach this setup screen.</p>
    <form onSubmit={createShop}>
      <div className="field"><label htmlFor="shop-name">Shop name</label><input id="shop-name" value={name} maxLength={100} onChange={e=>setName(e.target.value)} required /></div>
      <div className="field"><label htmlFor="shop-slug">Customer QR URL slug</label><input id="shop-slug" value={slug} maxLength={50} onChange={e=>setSlug(e.target.value.toLowerCase())} required /><span className="small">/s/{slug || "your-shop-name"}</span></div>
      <div className="field"><label htmlFor="print-mode">Printing mode</label><select id="print-mode" value={mode} onChange={e=>setMode(e.target.value)}><option value="manual">Manual / staff approved (recommended for pilot)</option><option value="automatic">Automatic after payment verification</option></select></div>
      <div className="row-fields">
        <div className="field"><label htmlFor="upi-vpa">UPI ID (optional)</label><input id="upi-vpa" value={upi} onChange={e=>setUpi(e.target.value)} placeholder="shopname@bank" autoComplete="off" /></div>
        <div className="field"><label htmlFor="upi-payee">UPI payee name</label><input id="upi-payee" value={payee} onChange={e=>setPayee(e.target.value)} maxLength={100} /></div>
      </div>
      <h2 style={{marginTop:22}}>Initial A4 print rates</h2>
      <p className="muted">These are initial pilot defaults. A full shop pricing editor is still pending. Duplex rates are charged per sheet; single-sided rates are per page.</p>
      <div className="grid">
        <div className="notice">A4 B/W single-sided <strong>₹5 / page</strong></div>
        <div className="notice">A4 colour single-sided <strong>₹9 / page</strong></div>
        <div className="notice">A4 B/W duplex <strong>₹9 / sheet</strong></div>
        <div className="notice">A4 colour duplex <strong>₹15 / sheet</strong></div>
      </div>
      {error&&<p role="alert" className="notice error">{error}</p>}
      {message&&<p role="status" className="notice success">{message}</p>}
      <div className="actions"><button className="button" disabled={busy}>{busy?"Creating shop…":"Create shop and save rates"}</button></div>
    </form>
  </section>;
}
