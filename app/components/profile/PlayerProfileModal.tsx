"use client";

import { useEffect, useState } from "react";
import "./PlayerProfileModal.css";

type Profile = {
  id: number;
  username: string;
  createdAt: string;
  rating: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  abandonedGames: number;
  avatarId: number;
  bestWinStreak: number;
  winRate: number;
};

type Props = {
  userId?: number;
  username?: string;
  myUserId: number;
  apiUrl: string;
  onClose: () => void;
  anchor?: DOMRect;
  canEditUsername?: boolean;
  onUsernameChanged?: (username: string) => void;
  onAvatarChanged?: (avatarId: number) => void;
};

export default function PlayerProfileModal({ userId, username, myUserId, apiUrl, onClose, anchor, canEditUsername, onUsernameChanged, onAvatarChanged }: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draftAvatarId, setDraftAvatarId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");

  useEffect(() => {
    let active = true;
    setProfile(null);
    setError("");
    setEditing(false);
    setDraftAvatarId(null);
    setEditingName(false);
    fetch(userId !== undefined ? `${apiUrl}/profiles/${userId}` : `${apiUrl}/profiles/by-name/${encodeURIComponent(username ?? "")}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Profil nije dostupan.");
        return response.json();
      })
      .then((data) => { if (active) setProfile(data.profile); })
      .catch(() => { if (active) setError("Ne mogu dohvatiti profil igrača."); });
    return () => { active = false; };
  }, [apiUrl, userId, username]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function saveUsername() {
    const token = sessionStorage.getItem("belot_session");
    if (!token || saving || !canEditUsername || profile?.id !== myUserId) return;
    const username = draftName.trim().replace(/ +/g, " ");
    if (!/^[\p{L}\p{N}_ -]{3,30}$/u.test(username)) {
      setError("Nadimak mora imati 3–30 znakova: slova, brojeve, razmake, crtice ili podvlake.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`${apiUrl}/profiles/me/username`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ username }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message ?? "Promjena nadimka nije uspjela.");
      setProfile(current => current ? { ...current, username: data.username } : current);
      setEditingName(false);
      onUsernameChanged?.(data.username);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Promjena nadimka nije uspjela.");
    } finally { setSaving(false); }
  }

  async function chooseAvatar(avatarId: number) {
    const token = sessionStorage.getItem("belot_session");
    if (!token || saving || profile?.id !== myUserId) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`${apiUrl}/profiles/me/avatar`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ avatarId }),
      });
      if (!response.ok) throw new Error("Spremanje avatara nije uspjelo.");
      const data = await response.json();
      if (!data.success) throw new Error("Spremanje avatara nije uspjelo.");
      setProfile((current) => current ? { ...current, avatarId: data.avatarId } : current);
      onAvatarChanged?.(data.avatarId);
      setDraftAvatarId(null);
      setEditing(false);
    } catch {
      setError("Nije moguće spremiti avatar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={anchor ? "profile-popover" : "profile-overlay"} style={anchor ? { position: "fixed", zIndex: 1000, width: "min(300px, calc(100vw - 16px))", left: Math.max(8, Math.min(window.innerWidth - 308, anchor.right + 10 <= window.innerWidth - 300 ? anchor.right + 10 : anchor.left - 310)), top: Math.max(8, Math.min(anchor.top - (profile?.id === myUserId ? 110 : 0), window.innerHeight - (profile?.id === myUserId ? 450 : 380))), pointerEvents: "none" } : undefined} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="profile-modal" style={anchor ? { width: "100%", padding: 14, maxHeight: "calc(100vh - 16px)", overflow: "auto", pointerEvents: "auto" } : undefined} role="dialog" aria-modal={!anchor} aria-label="Profil igrača">
        <header className="profile-modal-header">
          <h2>Profil igrača</h2>
          <button type="button" onClick={onClose} aria-label="Zatvori profil">×</button>
        </header>
        {error && <p className="profile-error" role="alert">{error}</p>}
        {!profile && !error && <p>Učitavanje profila...</p>}
        {profile && (
          <>
            <div className="profile-identity">
              <img src={`/avatars/avatar-${String(profile.avatarId).padStart(2, "0")}.png`} alt="Avatar igrača" />
              <div>
                <div className="profile-username-row">
                  <h3>{profile.username}</h3>
                  {!anchor && profile.id === myUserId && canEditUsername && !editingName && (
                    <button className="profile-name-edit" type="button" title="Promijeni nadimak" aria-label="Promijeni nadimak" disabled={saving} onClick={() => { setDraftName(profile.username); setEditing(false); setError(""); setEditingName(true); }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m16 3 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z"/></svg>
                    </button>
                  )}
                </div>
                <p>★ Rejting {profile.rating} / 10</p>
                <small>Član od {new Date(profile.createdAt).toLocaleDateString("hr-HR")}</small>
              </div>
              {!anchor && profile.id === myUserId && (
                <button className="profile-edit" type="button" disabled={saving} onClick={() => { setEditingName(false); setError(""); setDraftAvatarId(editing ? null : profile.avatarId); setEditing(!editing); }}>
                  {editing ? "Odustani" : "Promijeni avatar"}
                </button>
              )}
            </div>
            {editingName && canEditUsername && profile.id === myUserId && (
              <form className="profile-name-form" onSubmit={event => { event.preventDefault(); void saveUsername(); }}>
                <label htmlFor="profile-new-name">Novi nadimak</label>
                <input id="profile-new-name" value={draftName} onChange={event => setDraftName(event.target.value)} minLength={3} maxLength={30} required disabled={saving} autoFocus />
                <small>Nadimak možeš promijeniti jednom svakih 30 dana.</small>
                <div><button type="button" className="profile-edit" disabled={saving} onClick={() => { setEditingName(false); setError(""); }}>Odustani</button><button type="submit" className="profile-name-save" disabled={saving || draftName.trim().replace(/ +/g, " ") === profile.username || draftName.trim().length < 3}>{saving ? "Spremanje..." : "Spremi"}</button></div>
              </form>
            )}
            {editing && profile.id === myUserId && (
              <>
              <div className="profile-avatar-grid" aria-label="Odabir avatara">
                {Array.from({ length: 12 }, (_, index) => index + 1).map((id) => (
                  <button key={id} type="button" disabled={saving}
                    className={draftAvatarId === id ? "selected" : ""}
                    aria-pressed={draftAvatarId === id}
                    onClick={() => setDraftAvatarId(id)} aria-label={`Odaberi avatar ${id}`}>
                    <img src={`/avatars/avatar-${String(id).padStart(2, "0")}.png`} alt="" />
                  </button>
                ))}
              </div>
              <div className="profile-avatar-actions">
                <button type="button" className="profile-name-save" disabled={saving || draftAvatarId === null || draftAvatarId === profile.avatarId} onClick={() => { if (draftAvatarId !== null) void chooseAvatar(draftAvatarId); }}>{saving ? "Spremanje..." : "Spremi avatar"}</button>
              </div>
              </>
            )}
            <div className="profile-stats">
              <div><strong>{profile.gamesPlayed}</strong><span>Partija</span></div>
              <div><strong>{profile.wins}</strong><span>Pobjeda</span></div>
              <div><strong>{profile.losses}</strong><span>Poraza</span></div>
            </div>
            <div className="profile-stat-line"><span>Prekinute partije</span><strong>{profile.abandonedGames ?? 0}</strong></div>
            <div className="profile-stat-line"><span>Uspješnost</span><strong>{profile.winRate.toLocaleString("hr-HR")} %</strong></div>
            <div className="profile-progress"><div style={{ width: `${Math.min(100, Math.max(0, profile.winRate))}%` }} /></div>
            <div className="profile-stat-line"><span>Najviše pobjeda zaredom</span><strong>{profile.bestWinStreak}</strong></div>
          </>
        )}
      </section>
    </div>
  );
}
