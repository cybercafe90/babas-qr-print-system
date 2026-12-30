"use client";

import { FormEvent, useState } from "react";
import { getSupabase, PRINT_CONTROL_URL } from "@/lib/supabase";

type JobResponse = {
  shop?: { name: string; slug: string };
  job?: { id: string; total_paise: number; status: string };
  status_token?: string;
  upload?: { path: string; token: string };
  error?: string;
};

export default function CustomerPrintForm({ shopSlug }: { shopSlug: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [paper, setPaper] = useState("A4");
  const [color, setColor] = useState("bw");
  const [sides, setSides] = useState("single");
  const [copies, setCopies] = useState("1");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [job, setJob] = useState<{id:string; token:string; amount:number; status:string} | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!file) { setMessage("Choose a PDF, JPG or PNG document first."); return; }
    if (file.size > 20 * 1024 * 1024) { setMessage("The maximum file size is 20 MB."); return; }
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) { setMessage("Only PDF, JPG and PNG files are accepted."); return; }

    setBusy(true);
    try {
      const response = await fetch(PRINT_CONTROL_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create-job",
          shop_slug: shopSlug,
          filename: file.name,
          mime_type: file.type,
          file_size: file.size,
          customer_name: name,
          customer_phone: phone,
          paper_size: paper,
          color_mode: color,
          sides,
          copies: Number(copies)
        })
      });
      const created = await response.json() as JobResponse;
      if (!response.ok || !created.job || !created.upload || !created.status_token) {
        throw new Error(created.error || "Could not start your print request.");
      }

      const supabase = getSupabase();
      const { error: uploadError } = await supabase.storage
        .from("print-documents")
        .uploadToSignedUrl(created.upload.path, created.upload.token, file, {
          contentType: file.type,
          upsert: false
        });
      if (uploadError) throw new Error(uploadError.message);

      const finalizedResponse = await fetch(PRINT_CONTROL_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "finalize-job", job_id: created.job.id })
      });
      const finalized = await finalizedResponse.json();
      if (!finalizedResponse.ok || !finalized.job) throw new Error(finalized.error || "Document uploaded, but job pricing could not be finalized. Contact the shop before uploading again.");

      setJob({
        id: created.job.id,
        token: created.status_token,
        amount: Number(finalized.job.total_paise) / 100,
        status: finalized.job.status
      });
      setMessage("Your document was uploaded and its page count and price were verified.");
      setFile(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong. Please contact the shop.");
    } finally {
      setBusy(false);
    }
  }

  if (job) {
    return (
      <section className="panel">
        <div className="eyebrow">Print request created</div>
        <h1 className="page-title">Your job is ready for payment</h1>
        <p className="muted">Keep this private job token. You need it to check your status later.</p>
        <div className="price">₹{job.amount.toFixed(2)}</div>
        <p className="small">Verified amount · Job ID: {job.id}</p>
        <div className="notice success">{message}</div>
        <div className="field"><label htmlFor="job-token">Private job status token</label><input id="job-token" readOnly value={job.token} onFocus={(e)=>e.currentTarget.select()} /></div>
        <div className="actions">
          <button className="button secondary" onClick={()=>navigator.clipboard.writeText(job.token)}>Copy status token</button>
          <a className="button" href="/track">Track job</a>
        </div>
        <p className="small">Payment instructions will be provided by the shop. Do not pay an unverified UPI ID.</p>
      </section>
    );
  }

  return (
    <section className="panel" style={{maxWidth:720, margin:"0 auto"}}>
      <div className="eyebrow">Shop QR · {shopSlug}</div>
      <h1 className="page-title">Upload your document</h1>
      <p className="muted">Your document stays in private storage. Maximum 20 MB. PDF, JPG and PNG only.</p>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="document">Document *</label><input id="document" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required onChange={(e)=>setFile(e.target.files?.[0] ?? null)} /></div>
        <div className="row-fields">
          <div className="field"><label htmlFor="customer-name">Name (optional)</label><input id="customer-name" value={name} maxLength={100} onChange={(e)=>setName(e.target.value)} autoComplete="name" /></div>
          <div className="field"><label htmlFor="customer-phone">Phone (optional)</label><input id="customer-phone" value={phone} maxLength={16} onChange={(e)=>setPhone(e.target.value)} inputMode="tel" autoComplete="tel" /></div>
        </div>
        <div className="row-fields">
          <div className="field"><label htmlFor="paper">Paper size</label><select id="paper" value={paper} onChange={(e)=>setPaper(e.target.value)}><option value="A4">A4</option><option value="A3">A3</option><option value="A5">A5</option><option value="PHOTO">Photo</option></select></div>
          <div className="field"><label htmlFor="color">Colour</label><select id="color" value={color} onChange={(e)=>setColor(e.target.value)}><option value="bw">Black & white</option><option value="color">Colour</option></select></div>
        </div>
        <div className="row-fields">
          <div className="field"><label htmlFor="sides">Print sides</label><select id="sides" value={sides} onChange={(e)=>setSides(e.target.value)}><option value="single">Single-sided</option><option value="duplex">Both sides (duplex)</option></select></div>
          <div className="field"><label htmlFor="copies">Copies (1–20)</label><input id="copies" type="number" min="1" max="20" value={copies} onChange={(e)=>setCopies(e.target.value)} required /></div>
        </div>
        <div className="notice">The final amount is calculated by the shop server after it verifies the uploaded file. No customer payment is collected on this page.</div>
        {message && <p role="status" className="notice error">{message}</p>}
        <div className="actions"><button className="button" type="submit" disabled={busy}>{busy ? "Uploading securely…" : "Upload and calculate price"}</button></div>
      </form>
    </section>
  );
}