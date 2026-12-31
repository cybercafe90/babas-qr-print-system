"use client";

import { type FormEvent, useState } from "react";
import { getSupabase, PRINT_CONTROL_URL } from "@/lib/supabase";

type JobResponse = {
  shop?: { name: string; slug: string; upi_vpa?: string | null; upi_payee_name?: string | null };
  job?: { id: string; total_paise: number; status: string };
  status_token?: string;
  upload?: { path: string; token: string };
  error?: string;
};

type CreatedJob = {
  id: string;
  token: string;
  amount: number;
  status: string;
  shopName: string;
  selectedPageCount: number;
  upiVpa: string;
  upiPayeeName: string;
};

export default function CustomerPrintForm({ shopSlug }: { shopSlug: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [paper, setPaper] = useState("A4");
  const [color, setColor] = useState("bw");
  const [sides, setSides] = useState("single");
  const [copies, setCopies] = useState("1");
  const [pageRange, setPageRange] = useState("all");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [utr, setUtr] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentSubmitted, setPaymentSubmitted] = useState(false);
  const [job, setJob] = useState<CreatedJob | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!file) { setMessage("Choose a PDF, JPG or PNG document first."); return; }
    if (file.size > 20 * 1024 * 1024) { setMessage("The maximum file size is 20 MB."); return; }
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) { setMessage("Only PDF, JPG and PNG files are accepted."); return; }
    if (!Number.isInteger(Number(copies)) || Number(copies) < 1 || Number(copies) > 20) { setMessage("Copies must be between 1 and 20."); return; }
    const normalizedPageRange = pageRange.trim().toLowerCase();
    if (!/^(?:all|[1-9]\\d*(?:-[1-9]\\d*)?(?:\\s*,\\s*[1-9]\\d*(?:-[1-9]\\d*)?)*)$/.test(normalizedPageRange)) {
      setMessage("Use 'all' or page numbers such as 1-3,5."); return;
    }
    if (file.type !== "application/pdf" && normalizedPageRange !== "all" && normalizedPageRange !== "1") {
      setMessage("Page selection is available only for PDF documents."); return;
    }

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
          copies: Number(copies),
          page_range: normalizedPageRange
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
        body: JSON.stringify({
          action: "finalize-job",
          job_id: created.job.id,
          status_token: created.status_token
        })
      });
      const finalized = await finalizedResponse.json();
      if (!finalizedResponse.ok || !finalized.job) {
        throw new Error(finalized.error || "Document uploaded, but job pricing could not be finalized. Contact the shop before uploading again.");
      }

      setJob({
        id: created.job.id,
        token: created.status_token,
        amount: Number(finalized.job.total_paise) / 100,
        status: finalized.job.status,
        shopName: created.shop?.name ?? shopSlug,
        selectedPageCount: Number(finalized.job.selected_page_count ?? 1),
        upiVpa: created.shop?.upi_vpa ?? "",
        upiPayeeName: created.shop?.upi_payee_name ?? ""
      });
      setMessage("Your document, selected pages and price were verified by the shop server.");
      setFile(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong. Please contact the shop.");
    } finally {
      setBusy(false);
    }
  }

  async function submitUtr(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!job) return;
    setPaymentBusy(true);
    setMessage("");
    try {
      const response = await fetch(PRINT_CONTROL_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit-upi",
          job_id: job.id,
          status_token: job.token,
          utr: utr.trim()
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit the UPI reference.");
      setPaymentSubmitted(true);
      setMessage("Your UPI reference has been submitted. The shop must verify it before printing.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "UPI reference submission failed.");
    } finally {
      setPaymentBusy(false);
    }
  }

  if (job) {
    return (
      <section className="panel" style={{maxWidth:720,margin:"0 auto"}}>
        <div className="eyebrow">Print request created · {job.shopName}</div>
        <h1 className="page-title">Your document is ready</h1>
        <p className="muted">Keep your private status token. It is required to check your job later.</p>
        <div className="price">₹{job.amount.toFixed(2)}</div>
        <p className="small">Server-verified amount · {job.selectedPageCount} selected page(s) · Job ID: {job.id}</p>
        <div className="field"><label htmlFor="job-token">Private job status token</label><input id="job-token" readOnly value={job.token} onFocus={(e)=>e.currentTarget.select()} /></div>
        <div className="actions">
          <button className="button secondary" type="button" onClick={()=>navigator.clipboard.writeText(job.token)}>Copy status token</button>
          <a className="button secondary" href="/track">Track job</a>
        </div>
        <div className="spacer" />
        {job.upiVpa ? (
          <div className="notice">
            <strong>Manual UPI payment</strong>
            <p>Pay exactly ₹{job.amount.toFixed(2)} to the shop's verified UPI ID:</p>
            <p><strong>{job.upiVpa}</strong>{job.upiPayeeName ? ` · ${job.upiPayeeName}` : ""}</p>
            <p>Verify the payee name in your UPI app before paying. Submit the transaction reference below. The shop will verify the payment manually.</p>
          </div>
        ) : (
          <div className="notice">The shop has not configured a UPI ID. Please contact the shop to pay by cash or another approved method.</div>
        )}
        {job.upiVpa && !paymentSubmitted && (
          <form onSubmit={submitUtr}>
            <div className="field"><label htmlFor="utr">UPI transaction reference / UTR</label><input id="utr" value={utr} onChange={e=>setUtr(e.target.value)} minLength={6} maxLength={35} autoCapitalize="characters" autoComplete="off" required /></div>
            <button className="button" disabled={paymentBusy}>{paymentBusy?"Submitting…":"Submit UPI reference"}</button>
          </form>
        )}
        {paymentSubmitted && <div className="notice success">UPI reference submitted. Printing will start only after shop verification.</div>}
        {message && <p role="status" className="notice">{message}</p>}
        <p className="small">Do not share your job token. Customer payments are not processed through Razorpay.</p>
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
          <div className="field"><label htmlFor="paper">Paper size</label><select id="paper" value={paper} onChange={(e)=>setPaper(e.target.value)}><option value="A4">A4</option></select></div>
          <div className="field"><label htmlFor="color">Colour</label><select id="color" value={color} onChange={(e)=>setColor(e.target.value)}><option value="bw">Black & white</option><option value="color">Colour</option></select></div>
        </div>
        <div className="row-fields">
          <div className="field"><label htmlFor="sides">Print sides</label><select id="sides" value={sides} onChange={(e)=>setSides(e.target.value)}><option value="single">Single-sided</option><option value="duplex">Both sides (duplex)</option></select></div>
          <div className="field"><label htmlFor="copies">Copies (1–20)</label><input id="copies" type="number" min="1" max="20" value={copies} onChange={(e)=>setCopies(e.target.value)} required /></div>
        </div>
        <div className="field">
          <label htmlFor="page-range">PDF pages</label>
          <input id="page-range" value={pageRange} onChange={(e)=>setPageRange(e.target.value)} maxLength={160} placeholder="all or 1-3,5" autoComplete="off" />
          <p className="small">Enter all pages or a selection such as 1-3,5. The server checks the range against the actual PDF before calculating the price. Images use all.</p>
        </div>
        <div className="notice">The final amount is calculated by the shop server after it verifies the uploaded file. No customer payment is collected during upload.</div>
        {message && <p role="status" className="notice error">{message}</p>}
        <div className="actions"><button className="button" type="submit" disabled={busy}>{busy ? "Uploading securely…" : "Upload and calculate price"}</button></div>
      </form>
    </section>
  );
}
