import { useEffect, useRef } from "react";
import { playSound } from "./useSound";
import type { ClientGameState } from "../types/belot";

export function useShuffleSound(gameStarted: boolean, gameState: ClientGameState | null) {
  // Pamtimo zadnju rundu za koju smo pustili zvuk, da Socket.IO update
  // ne pokrene mijesanje vise puta.
  const lastShuffleRoundRef = useRef<number | null>(null);
  const shuffleAudioRef = useRef<HTMLAudioElement | null>(null);
  // Na zavrsetku dijeljenja pustamo oko 2 sekunde mijesanja karata.
  // Server vec ima pauzu od 3 sekunde prije sljedeceg dijeljenja.
  useEffect(() => {
    if (!gameStarted || gameState?.phase !== "round_finished") return;
    if (lastShuffleRoundRef.current === gameState.roundNumber) return;
    lastShuffleRoundRef.current = gameState.roundNumber;

    shuffleAudioRef.current?.pause();
    const audio = playSound("/sound/mjesanje_sound.mp3", 0.65);
    shuffleAudioRef.current = audio;
    if (!audio) return;
    const stopSound = window.setTimeout(() => {
      audio.pause();
      audio.currentTime = 0;
    }, 2000);
    return () => {
      window.clearTimeout(stopSound);
      audio.pause();
    };
  }, [gameStarted, gameState?.phase, gameState?.roundNumber]);
}
