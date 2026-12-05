"use client";
import { useSound } from "../../hooks/useSound";
import "./SoundToggle.css";
export default function SoundToggle({ dark = false }: { dark?: boolean }) {
  const { muted, toggleMute } = useSound();
  const label = muted ? "Uključi zvuk" : "Isključi zvuk";
  return <button type="button" className={`belot-sound-toggle${dark ? " dark" : ""}${muted ? " muted" : ""}`} onClick={toggleMute} title={label} aria-label={label} aria-pressed={muted}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4V5Z"/>
      {muted ? <path d="m16 9 6 6m0-6-6 6"/> : <><path d="M15 9a4 4 0 0 1 0 6"/><path d="M18 5a9 9 0 0 1 0 14"/></>}
    </svg>
  </button>;
}
