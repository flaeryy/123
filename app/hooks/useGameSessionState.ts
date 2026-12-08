import { useState } from "react";
import type { ClientGameState } from "../types/belot";
import type { BelotCard } from "../components/game/GameTable";

export function useGameSessionState() {
  const [gameStarted, setGameStarted] = useState(false);
  const [turnTimeout, setTurnTimeout] = useState<{
    message: string;
    own: boolean;
  } | null>(null);
  const [pendingBelaCard, setPendingBelaCard] = useState<BelotCard | null>(
    null,
  );
  const [, setBelaDecisionMade] = useState(false);

  const [gameState, setGameState] = useState<ClientGameState | null>(null);
  const [trickCollectWinner, setTrickCollectWinner] = useState<number | null>(
    null,
  );

  return {
    gameStarted,
    setGameStarted,
    turnTimeout,
    setTurnTimeout,
    pendingBelaCard,
    setPendingBelaCard,
    setBelaDecisionMade,
    gameState,
    setGameState,
    trickCollectWinner,
    setTrickCollectWinner,
  };
}
