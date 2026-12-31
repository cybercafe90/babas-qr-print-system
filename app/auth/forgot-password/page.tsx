"use client";

import { FormEvent, useState } from "react";
import { getSupabase } from "@/lib/supabase";

const APP_ORIGIN = "https://print.babacybercafe.in";

export default function ForgotPasswordPage() {
  const [email,setEmail] = useState("");
  const [busy,setBusy] = useState(false);
  const [sent,setSent] = useState(false);
  const [error,setError] = useState("");

  async function submit(event:FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error: requestError } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: APP_ORIGIN + "/auth/set-password"
      });
      if (requestError) throw requestError;
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the secure password link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel" style={{maxWidth:480,margin:"0 auto"}}>
    <div className="eyebrow">Account recovery</div>
    <h1 className="page-title">Set or reset your password</h1>
    <p className="muted">Enter the email address used for your shop-owner account. We will send a secure, one-time password link if the account is eligible.</p>
    {sent ? <p className="notice" role="status">If an eligible account exists for that email, a password link has been sent. Check your inbox and spam folder, then open the newest link on this device.</p> : <form onSubmit={submit}>
      <div className="field"><label htmlFor="email">Account email</label><input id="email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} /></div>
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{busy?"Sending secure link…":"Email me a password link"}</button>
    </form>}
    <p className="small" style={{marginTop:16}}><a href="/login">Return to sign in</a></p>
  </section>;
}