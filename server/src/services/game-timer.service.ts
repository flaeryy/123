import type { GameState } from "../game/game-engine.js";
import { TurnTimerManager } from "../game/turn-timer.js";

type Dependencies = {
  activeGames: Map<string, GameState>;
  onTimeout: (socketId: string) => Promise<boolean>;
  pendingTrickResolutions: Set<string>;
  pendingDeclarationReveals: Set<string>;
  broadcastAvailablePlayers: () => void;
};

export function createGameTimerService(deps: Dependencies) {
  const { activeGames, onTimeout, pendingTrickResolutions,
    pendingDeclarationReveals, broadcastAvailablePlayers } = deps;
const turnTimers = new TurnTimerManager();
const timerStates = new Map<string, GameState>();

function stopTurnTimer(roomCode: string) {
  turnTimers.stop(roomCode);
  timerStates.delete(roomCode);
}

// Odbrojavanje poteza je uključeno za stvarni gameplay.
const TURN_TIMER_ENABLED = true;

function syncTurnTimer(state: GameState) {
  const code = state.roomCode;
  if (!TURN_TIMER_ENABLED) {
    stopTurnTimer(code);
    return;
  }
  const number = state.phase === "trump_call" ? state.trumpTurnPlayerNumber
    : state.phase === "declarations" ? state.declarationTurnPlayerNumber
    : state.phase === "playing" ? state.currentPlayerNumber : null;
  const player = state.players.find(p => p.playerNumber === number);
  if (!player || state.activeDeclarations.length || pendingTrickResolutions.has(code) || pendingDeclarationReveals.has(code)) {
    stopTurnTimer(code);
    return;
  }
  if (timerStates.get(code) === state && turnTimers.isRunning(code)) return;
  timerStates.set(code, state);
  turnTimers.start(code, state.matchSettings.turnDuration, () => {
    if (activeGames.get(code) !== state) return;
    stopTurnTimer(code);
    // Zajednički postupak uklanja samo neaktivnog igrača i prekida partiju.
    void onTimeout(player.socketId)
      .catch(error => console.error("Greška pri isteku poteza:", error))
      .finally(broadcastAvailablePlayers);
  });
}

  return { turnTimers, stopTurnTimer, syncTurnTimer };
}
