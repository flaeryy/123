"use client";

import Icon from "./Icon";
import SoundToggle from "../common/SoundToggle";
import Link from "next/link";
import { useEffect, useState } from "react";
import "./LobbyHeader.css";

type LobbyHeaderProps = {
  onlineCount: number | null;
  openRanking: () => void;
  invite: { hostName: string } | null;
  username: string;
  avatarRevision?: number;
  socketConnected: boolean;
  loading: boolean;
  onLogout: () => void;
  onOpenProfile?: () => void;
};

export default function LobbyHeader({
  onlineCount, openRanking, invite,
  username,
  avatarRevision = 0,
  socketConnected,
  loading,
  onLogout,
  onOpenProfile,
}: LobbyHeaderProps) {
  const [rating, setRating] = useState<number>();
  const [avatarId, setAvatarId] = useState(1);

  useEffect(() => {
    let active = true;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
    fetch(`${apiUrl}/profiles/by-name/${encodeURIComponent(username)}`, { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (active) setRating(data?.profile?.rating);
        if (active && Number.isInteger(data?.profile?.avatarId)) setAvatarId(data.profile.avatarId);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [username, avatarRevision]);

  return (
    <header className="belot-lobby-header">
      <div className="belot-lobby-header-inner">
        <Link href="/lobby" className="belot-header-brand">
          <div className="belot-header-logo" aria-hidden="true">
            <img className="belot-logo-ace ace-heart" src="/cards/hearts/heart-ace.png" alt="" />
            <img className="belot-logo-ace ace-bell" src="/cards/bell/bell-ace.png" alt="" />
            <img className="belot-logo-ace ace-acorn" src="/cards/acorn/acorn-ace.png" alt="" />
            <img className="belot-logo-ace ace-leaf" src="/cards/leaf/leaf-ace.png" alt="" />
          </div>

          <div className="belot-header-brand-text">
            <strong>BELOT</strong>

          </div>
        </Link>

        <nav className="club-nav" aria-label="Pregled igre">
          <span><i />{socketConnected && onlineCount !== null ? onlineCount + " online" : "Povezivanje…"}</span>
          <button onClick={openRanking}><Icon name="cup" />Rang-lista</button>
          <button onClick={onOpenProfile}><Icon name="chart" />Moja statistika</button>
        </nav>
        <div className="belot-header-right">
          <details className="club-alerts" onBlur={e => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
          }}>
            <summary aria-label="Pozivnice" title="Pozivnice"><Icon name="bell" />{invite && <i />}</summary>
            <div>{invite ? invite.hostName + " te poziva na partiju." : "Nema novih pozivnica."}</div>
          </details>
          <SoundToggle />
          <div className="belot-header-user">
            <button type="button" className="belot-header-avatar belot-header-avatar-button" onClick={onOpenProfile} aria-label={`Otvori profil ${username}`} title="Moj profil">
              <img
                src={`/avatars/avatar-${String(avatarId).padStart(2, "0")}.png`}
                alt={`Avatar ${username}`}
                style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }}
              />
            </button>

            <div className="belot-header-user-info">
              <button type="button" className="profile-name-button" onClick={onOpenProfile}><strong>{username}</strong></button>
              <span>
                <i
                  className={`belot-header-status ${
                    socketConnected ? "online" : "offline"
                  }`}
                />
                {rating ? "Rejting " + rating : "Online"}
              </span>
            </div>
          </div>

          <div className="belot-header-divider" />

          <button
            type="button"
            className="belot-header-logout"
            onClick={onLogout}
            disabled={loading}
            title="Odjavi se"
            aria-label="Odjavi se"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 17l5-5-5-5" />
              <path d="M15 12H3" />
              <path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}
