"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import "./AuthModal.css";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export default function PasswordRecovery({ reset = false }: { reset?: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(!reset);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (reset) {
      setToken(window.location.hash.slice(1));
      setReady(true);
    }
  }, [reset]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    if (reset && password !== confirmation) {
      setError("Lozinke se ne podudaraju.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(apiUrl + (reset ? "/auth/reset-password" : "/auth/forgot-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reset ? { token, password } : { email }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message ?? "Zahtjev nije uspio.");
      setMessage(data.message);
      if (reset) {
        sessionStorage.removeItem("belot_session");
        sessionStorage.removeItem("belot_user");
        window.history.replaceState(null, "", "/reset-password");
        setToken("");
        setPassword("");
        setConfirmation("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Zahtjev nije uspio.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="belot-password-recovery">
    <section className="belot-auth-modal" aria-labelledby="recovery-title">
      <h2 id="recovery-title">{reset ? "Nova lozinka" : "Zaboravili ste lozinku?"}</h2>
      <p className="belot-auth-subtitle">{reset ? "Unesi novu lozinku za svoj Belot račun." : "Unesi e-mail adresu za resetiranje lozinke."}</p>
      {message ? <p className="belot-auth-message" role="status">{message}</p> :
        !ready ? <p>Učitavanje...</p> :
        reset && !/^[a-f0-9]{64}$/.test(token) ? <p className="belot-auth-error">Poveznica nije valjana. <Link href="/forgot-password">Zatraži novu.</Link></p> :
        <form onSubmit={submit}>
          {reset ? <>
            <label>Nova lozinka<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={loading} value={password} onChange={e => setPassword(e.target.value)}/></label>
            <label>Ponovi lozinku<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={loading} value={confirmation} onChange={e => setConfirmation(e.target.value)}/></label>
          </> : <label>E-mail adresa<input type="email" autoComplete="email" maxLength={254} required disabled={loading} value={email} onChange={e => setEmail(e.target.value)}/></label>}
          {error && <p className="belot-auth-error" role="alert">{error}</p>}
          <div className="belot-auth-actions"><button type="submit" disabled={loading}>{loading ? "Pričekaj..." : reset ? "Spremi lozinku" : "Pošalji poveznicu"}</button></div>
        </form>}
      <div className="belot-auth-switch"><Link href="/login">Natrag na prijavu</Link></div>
    </section>
  </main>;
}
