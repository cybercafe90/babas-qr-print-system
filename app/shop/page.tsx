"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase, PRINT_CONTROL_URL } from "@/lib/supabase";
import ShopQr from "@/components/shop-qr";
import PrinterRegistration from "@/components/printer-registration";
import ShopSetup from "@/components/shop-setup";
import ShopPricing from "@/components/shop-pricing";
import ShopPaymentSettings from "@/components/shop-payment-settings";

type Shop = {id:string;name:string;slug:string;print_mode:string;is_active:boolean;upi_vpa:string|null;upi_payee_name:string|null};
type PrintJob = {id:string;original_filename:string;status:string;total_paise:number;page_count:number|null;created_at:string};
type Payment = {id:string;job_id:string;amount_paise:number;method:string;status:string;utr:string|null;created_at:string};
const jobStatusLabel=(status:string)=>status==="completed"?"Sent to printer":status.replaceAll("_"," ");

export default function ShopDashboard() {
  const router=useRouter();
  const [shops,setShops]=useState<Shop[]>([]);
  const [jobs,setJobs]=useState<PrintJob[]>([]);
  const [payments,setPayments]=useState<Payment[]>([]);
  const [activeShop,setActiveShop]=useState<Shop|null>(null);
  const [email,setEmail]=useState("");
  const [error,setError]=useState("Loading your shop…");
  const [notice,setNotice]=useState("");
  const [loading,setLoading]=useState(true);
  const [busyAction,setBusyAction]=useState("");

  const loadJobs=useCallback(async (shopId:string)=>{
    const supabase=getSupabase();
    const {data:jobData,error:jobError}=await supabase.from("print_jobs")
      .select("id,original_filename,status,total_paise,page_count,created_at")
      .eq("shop_id",shopId).order("created_at",{ascending:false}).limit(50);
    if(jobError) throw jobError;
    setJobs((jobData??[]) as PrintJob[]);
    const {data:paymentData,error:paymentError}=await supabase.from("print_payments")
      .select("id,job_id,amount_paise,method,status,utr,created_at")
      .eq("shop_id",shopId).order("created_at",{ascending:false}).limit(50);
    if(paymentError) {
      setPayments([]);
      if(paymentError.code!=="42501") setNotice("Payment records are visible to shop owners and administrators only.");
    } else {
      setPayments((paymentData??[]) as Payment[]);
    }
  },[]);

  useEffect(()=>{
    let alive=true;
    async function load(){
      const supabase=getSupabase();
      const {data:{user}}=await supabase.auth.getUser();
      if(!user){router.replace("/login");return;}
      if(alive)setEmail(user.email??"");
      const {data:shopData,error:shopError}=await supabase.from("shops")
        .select("id,name,slug,print_mode,is_active,upi_vpa,upi_payee_name").order("created_at",{ascending:true});
      if(shopError){if(alive)setError(shopError.message);setLoading(false);return;}
      const active=(shopData??[]) as Shop[];
      if(alive){setShops(active);setActiveShop(active[0]??null);setError(active.length?"":"No shop is assigned to this account. Ask the platform administrator to invite you.");}
      if(active[0]){
        try { await loadJobs(active[0].id); }
        catch(err){if(alive)setError(err instanceof Error?err.message:"Could not load shop jobs.");}
      }
      if(alive)setLoading(false);
    }
    load();
    return ()=>{alive=false;};
  },[router,loadJobs]);

  async function perform(action:string, payload:Record<string,string>) {
    setBusyAction(action);setNotice("");
    try {
      const supabase=getSupabase();
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token){router.replace("/login");return;}
      const response=await fetch(PRINT_CONTROL_URL,{
        method:"POST",
        headers:{"Content-Type":"application/json","Authorization":`Bearer ${session.access_token}`},
        body:JSON.stringify({action,...payload})
      });
      const data=await response.json();
      if(!response.ok) throw new Error(data.error||"Action failed.");
      setNotice("Action completed successfully.");
      if(activeShop) await loadJobs(activeShop.id);
    } catch(err) {
      setNotice(err instanceof Error?err.message:"Could not complete the action.");
    } finally {setBusyAction("");}
  }

  async function signOut(){await getSupabase().auth.signOut();router.replace("/login");router.refresh();}

  return <section>
    <div className="eyebrow">Shop operations</div><h1 className="page-title">Shop dashboard</h1><p className="muted">{email}</p>
    {loading?<div className="panel">Loading shop data…</div>:shops.length===0&&error.startsWith("No shop is assigned")?<ShopSetup />:error?<div className="notice">{error}</div>:<>
      {shops.length>1&&<div className="field"><label htmlFor="shop-select">Select shop</label><select id="shop-select" value={activeShop?.id??""} onChange={async e=>{const selected=shops.find(s=>s.id===e.target.value)??null;setActiveShop(selected);if(selected)await loadJobs(selected.id);}}>{shops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
      {activeShop&&<div className="panel" style={{marginBottom:18}}>
        <h2>{activeShop.name}</h2><p className="muted">QR address: /s/{activeShop.slug} · Mode: {activeShop.print_mode} · {activeShop.is_active?"Active":"Inactive"}</p>
        <div className="actions"><a className="button secondary" href={`/s/${activeShop.slug}`}>Open customer QR page</a><button className="button secondary" onClick={()=>activeShop&&loadJobs(activeShop.id)}>Refresh</button></div>
      </div>}
      {activeShop&&<ShopQr slug={activeShop.slug} />}
      {activeShop&&<ShopPricing shopId={activeShop.id} />}
      {activeShop&&<ShopPaymentSettings key={activeShop.id} shopId={activeShop.id} initialUpiVpa={activeShop.upi_vpa} initialPayeeName={activeShop.upi_payee_name} />}
      {activeShop&&<div className="panel" style={{marginBottom:18}}>
        <h2>Windows printer agent</h2>
        <p className="muted">Install the latest BABA QR Print Agent on the Windows PC connected to your printer. After installation, return here and pair it using the one-time code below.</p>
        <div className="actions">
          <a className="button" href="/download/windows">Download latest Windows installer</a>
          <span className="small">Latest pilot build · 31 Dec 2026 · Windows 10 / 11 · 64-bit</span>
        </div>
        <p className="small">The download is served from the official BABA QR Printing release. Reopen this dashboard download link whenever you need the latest installer.</p>
      </div>}
      {activeShop&&<PrinterRegistration shopId={activeShop.id} />}
      {notice&&<p role="status" className="notice">{notice}</p>}
      <div className="panel" style={{marginBottom:18}}><h2>Recent print jobs</h2>{jobs.length===0?<p className="muted">No print jobs have arrived yet.</p>:<div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr><th align="left">Document</th><th align="left">Status</th><th align="right">Amount</th><th align="right">Action</th></tr></thead><tbody>{jobs.map(j=><tr key={j.id}><td style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>{j.original_filename}<div className="small">{new Date(j.created_at).toLocaleString("en-IN")}</div></td><td style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>{jobStatusLabel(j.status)}</td><td align="right" style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>₹{(j.total_paise/100).toFixed(2)}</td><td align="right" style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>
        {j.status==="awaiting_payment"&&<button className="button secondary" disabled={!!busyAction} onClick={()=>perform("confirm-cash",{job_id:j.id})}>Confirm cash</button>}
        {j.status==="paid"&&activeShop?.print_mode==="manual"&&<button className="button" disabled={!!busyAction} onClick={()=>perform("queue-manual",{job_id:j.id})}>Queue print</button>}
      </td></tr>)}</tbody></table></div>}</div>
      <div className="panel"><h2>UPI references awaiting verification</h2>{payments.filter(p=>p.method==="upi_manual"&&p.status==="submitted").length===0?<p className="muted">No UPI references are waiting for verification. Payment records are available to shop owners and administrators.</p>:<div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr><th align="left">UTR</th><th align="right">Amount</th><th align="right">Action</th></tr></thead><tbody>{payments.filter(p=>p.method==="upi_manual"&&p.status==="submitted").map(p=><tr key={p.id}><td style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>{p.utr}<div className="small">Job {p.job_id}</div></td><td align="right" style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>₹{(p.amount_paise/100).toFixed(2)}</td><td align="right" style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}><button className="button" disabled={!!busyAction} onClick={()=>perform("verify-upi",{payment_id:p.id})}>Verify UPI</button></td></tr>)}</tbody></table></div>}</div>
    </>}
    <div className="actions"><button className="button secondary" onClick={signOut}>Sign out</button></div>
  </section>;
}
