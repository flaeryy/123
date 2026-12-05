"use client";
import { useSyncExternalStore } from "react";

const KEY = "belot_sound_muted";
const active = new Set<HTMLAudioElement>();
const listeners = new Set<() => void>();
let fallback = false;

function getMuted() {
  if (typeof window === "undefined") return false;
  try { return localStorage.getItem(KEY) === "true"; } catch { return fallback; }
}
function notify() {
  if (getMuted()) {
    for (const audio of active) { audio.pause(); audio.currentTime = 0; }
    active.clear();
  }
  listeners.forEach(fn => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) notify(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(fn); window.removeEventListener("storage", onStorage); };
}
export function useSound() {
  const muted = useSyncExternalStore(subscribe, getMuted, () => false);
  return { muted, toggleMute: () => {
    fallback = !getMuted();
    try { localStorage.setItem(KEY, String(fallback)); } catch {}
    notify();
  }};
}
export function playSound(src: string, volume = 0.6): HTMLAudioElement | null {
  if (typeof window === "undefined" || getMuted()) return null;
  const audio = new Audio(src);
  audio.volume = volume;
  active.add(audio);
  const cleanup = () => { active.delete(audio); };
  audio.addEventListener("ended", cleanup, { once: true });
  audio.addEventListener("pause", cleanup, { once: true });
  audio.addEventListener("error", cleanup, { once: true });
  void audio.play().catch(cleanup);
  return audio;
}
