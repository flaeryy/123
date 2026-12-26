import type { GameState } from "./game-engine.js";
import type { TurnTimerManager } from "./turn-timer.js";

export function createPlayerGameView(turnTimers: TurnTimerManager, flaggedSocketIds: (socketIds: string[]) => Set<string>) {
function getPlayerGameView(state: GameState, socketId: string) {
  const player = state.players.find((item) => item.socketId === socketId);

  if (!player) {
    throw new Error("Igrač nije dio ove partije.");
  }

  const {
    declarationHands,
    remainingCards,
    pendingDeclarations,
    // Detalji svih zvanja ostaju na serveru. Klijentu šaljemo samo
    // najavljene bodove i karte iz activeDeclarations tijekom prikaza.
    declaredSequences,
    declaredFourOfAKind,
    ...publicState
  } = state;

  if (state.phase === "finished") {
    console.log("PROVJERA ZAVRŠNOG STANJA:");
    console.log("Faza:", state.phase);
    console.log("Konačni rezultat:", state.finalScore);
  }

  return {
    ...publicState,
    declarationAnnouncements: state.completedDeclarationPlayers.map(playerNumber => ({
      playerNumber,
      points: [
        Math.max(0,
          ...declaredSequences.filter(item => item.playerNumber === playerNumber).map(item => item.points),
          ...declaredFourOfAKind.filter(item => item.playerNumber === playerNumber).map(item => item.points),
        ),
      ].filter(points => points > 0),
    })),
    turnDeadline: turnTimers.getDeadline(state.roomCode),
    turnDuration: turnTimers.getDuration(state.roomCode),
    serverTime: Date.now(),
    remainingCards: [],
    players: state.players.map((item) => ({
      sameIpWarning: flaggedSocketIds(state.players.map((p) => p.socketId)).has(
        item.socketId,
      ),
      playerNumber: item.playerNumber,
      socketId: item.socketId,
      username: item.username,
      team: item.team,
      isDealer: item.isDealer,
      hand: item.socketId === socketId ? item.hand : [],
    })),
    myHand: player.hand,
  };
}
  return getPlayerGameView;
}
