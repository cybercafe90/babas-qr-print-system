"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

type Shop = {id:string;name:string;slug:string;print_mode:string;is_active:boolean};
type PrintJob = {id:string;original_filename:string;status:string;total_paise:number;page_count:number|null;created_at:string};

export default function ShopDashboard() {
  const router=useRouter();
  const [shops,setShops]=useState<Shop[]>([]);
  const [jobs,setJobs]=useState<PrintJob[]>([]);
  const [shopId,setShopId]=useState("");
  const [email,setEmail]=useState("");
  const [error,setError]=useState("Loading your shop…");
  const [loading,setLoading]=useState(true);

  useEffect(()=>{
    let alive=true;
    async function load(){
      const supabase=getSupabase();
      const {data:{user}}=await supabase.auth.getUser();
      if(!user){router.replace("/login");return;}
      setEmail(user.email??"");
      const {data:shopData,error:shopError}=await supabase.from("shops").select("id,name,slug,print_mode,is_active").order("created_at",{ascending:true});
      if(shopError){if(alive)setError(shopError.message);setLoading(false);return;}
      const active=(shopData??[]) as Shop[];
      if(alive){setShops(active);setShopId(active[0]?.id??"");setError(active.length?"":"No shop is assigned to this account. Ask the platform administrator to invite you.");}
      if(active[0]){
        const {data:jobData,error:jobError}=await supabase.from("print_jobs").select("id,original_filename,status,total_paise,page_count,created_at").eq("shop_id",active[0].id).order("created_at",{ascending:false}).limit(50);
        if(alive&&!jobError)setJobs((jobData??[]) as PrintJob[]);
      }
      if(alive)setLoading(false);
    }
    load();
    return ()=>{alive=false;};
  },[router]);

  async function signOut(){await getSupabase().auth.signOut();router.replace("/login");router.refresh();}
  return <section>
    <div className="eyebrow">Shop operations</div><h1 className="page-title">Shop dashboard</h1><p className="muted">{email}</p>
    {loading?<div className="panel">Loading shop data…</div>:error?<div className="notice">{error}</div>:<>
      {shops.map(shop=><div className="panel" key={shop.id} style={{marginBottom:18}}>
        <h2>{shop.name}</h2><p className="muted">QR address: /s/{shop.slug} · Mode: {shop.print_mode} · {shop.is_active?"Active":"Inactive"}</p>
        <a className="button secondary" href={`/s/${shop.slug}`}>Open customer QR page</a>
      </div>)}
      <div className="panel"><h2>Recent print jobs</h2>{jobs.length===0?<p className="muted">No print jobs have arrived yet.</p>:<div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr><th align="left">Document</th><th align="left">Status</th><th align="right">Amount</th></tr></thead><tbody>{jobs.map(j=><tr key={j.id}><td style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>{j.original_filename}<div className="small">{new Date(j.created_at).toLocaleString("en-IN")}</div></td><td style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>{j.status}</td><td align="right" style={{padding:"12px 6px",borderTop:"1px solid #e5ebf2"}}>₹{(j.total_paise/100).toFixed(2)}</td></tr>)}</tbody></table></div>}</div>
    </>}
    <div className="actions"><button className="button secondary" onClick={signOut}>Sign out</button></div>
  </section>;
}