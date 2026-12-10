import { useEffect, useState } from "react";

export function useGameNotice(gameStarted: boolean) {
  const [gameNotice, setGameNotice] = useState<{ message: string } | null>(
    null,
  );
  useEffect(() => {
    if (!gameNotice) return;
    const timeout = window.setTimeout(() => setGameNotice(null), 1500);
    return () => window.clearTimeout(timeout);
  }, [gameNotice]);
  useEffect(() => {
    if (!gameStarted) setGameNotice(null);
  }, [gameStarted]);
  function showGameNotice(message: string) {
    setGameNotice({
      message:
        message === "Ta karta nije dozvoljena."
          ? "Tu kartu trenutačno ne možeš odigrati."
          : message,
    });
  }
  return { gameNotice, setGameNotice, showGameNotice };
}
