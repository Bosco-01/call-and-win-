"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo, Spots } from "@/components/stage";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const res = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(data.error ?? "Couldn't sign in.");
    router.push("/admin");
    router.refresh();
  };

  return (
    <main className="lh lh-stage" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <Spots />
      <form onSubmit={submit} className="lh-card lh-rise" style={{ width: "100%", maxWidth: 400, padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <Logo size={22} />
          <div className="lh-eyebrow" style={{ marginTop: 6 }}>Admin</div>
        </div>
        <label className="lh-field">
          Work email
          <input className="w-in" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="lh-field">
          Password
          <input className="w-in" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="lh-btn lh-btn-block" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
