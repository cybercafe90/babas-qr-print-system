"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  async function submit(e:FormEvent) {
    e.preventDefault();setBusy(true);setError("");
    try {
      const {error}=await getSupabase().auth.signInWithPassword({email:email.trim(),password});
      if(error) throw error;
      const requestedPath = new URLSearchParams(window.location.search).get("next");
      router.replace(requestedPath === "/admin" ? "/admin" : "/shop");
      router.refresh();
    } catch(err) {setError(err instanceof Error?err.message:"Sign in failed.");}
    finally {setBusy(false);}
  }
  return <section className="panel" style={{maxWidth:480,margin:"0 auto"}}>
    <div className="eyebrow">Authorized portal access</div><h1 className="page-title">Secure sign in</h1>
    <p className="muted">Sign in with the email address and password you created. New shop owners must first open their invitation email and set a password. Administrator access is separately verified against your trusted account role. Public registration is disabled.</p>
    <form onSubmit={submit}>
      <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} /></div>
      <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></div>
      {error&&<p className="notice error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{busy?"Signing in…":"Sign in securely"}</button>
    </form>
    <div className="small" style={{marginTop:16,padding:"14px 16px",border:"1px solid var(--border)",borderRadius:12}}><strong>First time logging in?</strong><p className="muted" style={{margin:"6px 0 10px"}}>New shop owners and owners who have not created a password yet can request a secure setup link by email.</p><a href="/auth/forgot-password">First-time login / Set up or reset password</a></div>
    <p className="small"><a href="/">Back to print portal</a></p>
  </section>;
}