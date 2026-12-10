"use client";
import { useEffect, useState, type FormEvent, type RefObject } from "react";
import "./AuthModal.css";
import Link from "next/link";

type Props = {
  mode: "login" | "register"; step: 1 | 2; pending: boolean;
  email: string; password: string; username: string; avatarId: number;
  loading: boolean; error: string; message: string; googleEnabled: boolean;
  googleRef: RefObject<HTMLDivElement | null>;
  onEmail: (v: string) => void; onPassword: (v: string) => void;
  onUsername: (v: string) => void; onAvatar: (v: number) => void;
  onMode: (v: "login" | "register") => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onBack: () => void; onClose: () => void;
};
export default function AuthModal(p: Props) {
  const [showPassword, setShowPassword] = useState(false);
  useEffect(() => {
    setShowPassword(false);
  }, [p.mode, p.step]);
  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !p.loading) p.onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [p.onClose, p.loading]);
  return <div className="belot-auth-overlay">
    <section className="belot-auth-modal" role="dialog" aria-modal="true" aria-labelledby="belot-auth-title">
      <header className="belot-auth-progress"><i/><i className={p.step === 2 ? "done" : ""}/><span>Korak {p.step} od 2</span><button type="button" aria-label="Zatvori" disabled={p.loading} onClick={p.onClose}>×</button></header>
      <h2 id="belot-auth-title">{p.step === 2 ? "Uredi svoj profil" : "Dobrodošli za stol!"}</h2>
      <p className="belot-auth-subtitle">{p.step === 2 ? "Odaberi nadimak i avatar s kojim te vide ostali igrači." : "Prijavi se ili izradi račun i pridruži se igri."}</p>
      {p.step === 1 && p.googleEnabled && <><div className="belot-auth-google" ref={p.googleRef}/><div className="belot-auth-divider">ILI PUTEM E-MAILA</div></>}
      <form onSubmit={p.onSubmit}>
        {p.step === 1 ? <>
          <label>E-mail adresa<input autoFocus type="email" autoComplete="email" disabled={p.loading} required value={p.email} onChange={e => p.onEmail(e.target.value)}/></label>
          <label>
            Lozinka
            <span className="belot-auth-password">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={p.mode === "login" ? "current-password" : "new-password"}
                minLength={8}
                maxLength={128}
                required
                value={p.password}
                onChange={e => p.onPassword(e.target.value)}
              />
              <button
                type="button"
                className="belot-auth-password-toggle"
                aria-label={showPassword ? "Sakrij lozinku" : "Prikaži lozinku"}
                title={showPassword ? "Sakrij lozinku" : "Prikaži lozinku"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(visible => !visible)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {showPassword ? <>
                    <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/>
                    <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a15.7 15.7 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10.7 10.7 0 0 0 5.8-1.8"/>
                  </> : <>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </>}
                </svg>
              </button>
            </span>
          </label>
          {p.mode === "login" && <Link className="belot-forgot-link" href="/forgot-password">Zaboravili ste lozinku?</Link>}
        </> : <>
          <div className="belot-auth-identity"><img src={`/avatars/avatar-${String(p.avatarId).padStart(2,"0")}.png`} alt="Odabrani avatar"/><label>Tvoj nadimak<input autoFocus autoComplete="username" minLength={3} maxLength={30} required value={p.username} onChange={e => p.onUsername(e.target.value)}/></label></div>
          <span className="belot-auth-label">Odaberi avatar</span>
          <div className="belot-auth-avatars">{Array.from({length:12},(_,i)=>i+1).map(id=><button type="button" key={id} aria-label={`Avatar ${id}`} aria-pressed={p.avatarId===id} className={p.avatarId===id?"selected":""} onClick={()=>p.onAvatar(id)}><img src={`/avatars/avatar-${String(id).padStart(2,"0")}.png`} alt=""/></button>)}</div>
        </>}
        {p.error && <p className="belot-auth-error" role="alert">{p.error}</p>}
        {p.message && <p className="belot-auth-message" role="status">{p.message}</p>}
        <div className="belot-auth-actions">{p.step===2 && !p.pending && <button type="button" onClick={p.onBack} disabled={p.loading}>Natrag</button>}<button type="submit" disabled={p.loading}>{p.loading?"Pričekaj...":p.step===2?"Spremi i nastavi":p.mode==="login"?"Prijavi se":"Registriraj se"}</button></div>
      </form>
      {p.step===1 && <div className="belot-auth-switch">{p.mode==="login"?"Nemaš račun?":"Već imaš račun?"} <button type="button" disabled={p.loading} onClick={()=>p.onMode(p.mode==="login"?"register":"login")}>{p.mode==="login"?"Registriraj se":"Prijavi se"}</button></div>}
    </section>
  </div>;
}
