"use client";

import { useState } from "react";
import { BriefcaseBusiness } from "lucide-react";
import { api, SessionUser } from "@/lib/api";

export default function AuthScreen({ onSuccess }: { onSuccess: (token: string, user: SessionUser) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [organization, setOrganization] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const path = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload = mode === "register"
        ? { name, organization_name: organization, email, password }
        : { email, password };
      const result = await api<{ access_token: string; user: SessionUser }>(path, {
        method: "POST", body: JSON.stringify(payload),
      });
      onSuccess(result.access_token, result.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="brand" style={{ padding: "0 0 25px" }}>
          <div className="brand-mark"><BriefcaseBusiness size={22} /></div>
          <div><div className="brand-name">serviceos</div><div className="brand-sub">BUSINESS SUITE</div></div>
        </div>
        <h1>{mode === "register" ? "Create your workspace" : "Welcome back"}</h1>
        <p>{mode === "register" ? "Set up your business workspace. Your account starts empty and private." : "Sign in to manage your business."}</p>
        <form onSubmit={submit}>
          {mode === "register" && <>
            <label>Your name<input required minLength={2} value={name} onChange={e => setName(e.target.value)} placeholder="Miten Mistry" /></label>
            <label>Business name<input required minLength={2} value={organization} onChange={e => setOrganization(e.target.value)} placeholder="Acme Services" /></label>
          </>}
          <label>Email address<input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@business.com" /></label>
          <label>Password<input required minLength={10} type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 10 characters" /></label>
          {error && <div className="error-text">{error}</div>}
          <button className="primary-button" disabled={busy}>{busy ? "Please wait..." : mode === "register" ? "Create workspace" : "Sign in"}</button>
        </form>
        <div className="auth-switch">
          {mode === "register" ? "Already have an account?" : "New to ServiceOS?"}
          <button className="text-button" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>
            {mode === "register" ? " Sign in" : " Create workspace"}
          </button>
        </div>
      </section>
    </main>
  );
}
