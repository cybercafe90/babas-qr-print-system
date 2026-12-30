"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

export default function SetPasswordPage() {
  const router = useRouter();
  const [email,setEmail] = useState("");
  const [ready,setReady] = useState(false);
  const [password,setPassword] = useState("");
  const [confirmPassword,setConfirmPassword] = useState("");
  const [showPassword,setShowPassword] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const supabase = getSupabase();
    const checkSession = async () => {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!alive) return;
      if (sessionError) { setError("We could not verify this invitation. Open the newest invitation email again."); return; }
      if (!data.session?.user) {
        setError("No verified invitation session was found. Open the latest invitation email on this device, then try again.");
        return;
      }
      setEmail(data.session.user.email ?? "");
      setReady(true);
      setError("");
    };
    void checkSession();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      if (session?.user) {
        setEmail(session.user.email ?? "");
        setReady(true);
        setError("");
      }
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  async function submit(event:FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!ready) { setError("Verify your invitation before setting a password."); return; }
    if (password.length < 8) { setError("Use at least 8 characters for your password."); return; }
    if (password !== confirmPassword) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const supabase = getSupabase();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw new Error("Your invitation session has expired. Request a fresh invitation.");
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setNotice("Password created successfully. Opening your shop dashboard…");
      router.replace("/shop");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your password. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel" style={{maxWidth:480,margin:"0 auto"}}>
    <div className="eyebrow">Secure account setup</div>
    <h1 className="page-title">Create your password</h1>
    <p className="muted">Your invitation is verified through your secure email link. Create a password that only you know.</p>
    {email && <p className="small">Invited account: <strong>{email}</strong></p>}
    {!ready && !error && <p className="notice">Verifying your invitation…</p>}
    {ready && <form onSubmit={submit}>
      <div className="field">
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type={showPassword?"text":"password"} autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="confirm-password">Confirm new password</label>
        <input id="confirm-password" type={showPassword?"text":"password"} autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} />
      </div>
      <label className="small" style={{display:"flex",gap:8,alignItems:"center",marginBottom:16}}>
        <input type="checkbox" checked={showPassword} onChange={e=>setShowPassword(e.target.checked)} /> Show password
      </label>
      {error && <p className="notice error" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      <button className="button" disabled={busy}>{busy?"Saving securely…":"Set password and continue"}</button>
    </form>}
    {!ready && error && <p className="notice error" role="alert">{error}</p>}
    <p className="small" style={{marginTop:16}}><a href="/login">Return to sign in</a></p>
  </section>;
}