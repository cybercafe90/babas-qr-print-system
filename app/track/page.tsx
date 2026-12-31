"use client";

import { FormEvent, useState } from "react";
import { PRINT_CONTROL_URL } from "@/lib/supabase";

export default function TrackPage() {
  const [jobId,setJobId] = useState("");
  const [token,setToken] = useState("");
  const [result,setResult] = useState<{status:string;total_paise:number;page_count:number|null;copies:number}|null>(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  async function lookup(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch(PRINT_CONTROL_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"job-status",job_id:jobId.trim(),status_token:token.trim()})});
      const data = await response.json();
      if(!response.ok || !data.job) throw new Error(data.error || "Job could not be found.");
      setResult(data.job);
    } catch(err) { setError(err instanceof Error ? err.message : "Unable to check job."); }
    finally { setBusy(false); }
  }

  return <section className="panel" style={{maxWidth:620,margin:"0 auto"}}>
    <div className="eyebrow">Private job tracking</div><h1 className="page-title">Track your print job</h1>
    <p className="muted">Enter the job ID and private status token shown after upload. Never share your status token with anyone.</p>
    <form onSubmit={lookup}>
      <div className="field"><label htmlFor="job-id">Job ID</label><input id="job-id" value={jobId} onChange={e=>setJobId(e.target.value)} required /></div>
      <div className="field"><label htmlFor="token">Private status token</label><input id="token" value={token} onChange={e=>setToken(e.target.value)} required /></div>
      {error && <p role="alert" className="notice error">{error}</p>}
      <button className="button" disabled={busy}>{busy?"Checking…":"Check status"}</button>
    </form>
    {result && <div className="notice success" style={{marginTop:18}}><strong className="status">{result.status==="completed"?"Sent to printer":result.status.replaceAll("_"," ")}</strong>{result.status==="completed"&&<p className="small">The Windows print agent submitted the job to the printer spooler. Please confirm the physical printout with the shop.</p>}<p>Pages: {result.page_count ?? "Verifying"} · Copies: {result.copies}</p><p className="price">₹{(result.total_paise/100).toFixed(2)}</p></div>}
  </section>;
}