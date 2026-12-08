import type { Server } from "socket.io";
import { db } from "../db/index.js";
import { users, games, gamePlayers } from "../db/schema.js";
import { eq, sql } from "drizzle-orm";
import { roomManager } from "../rooms/room-manager.js";
import type { GameState } from "../game/game-engine.js";
import { TurnTimerManager } from "../game/turn-timer.js";

type Dependencies = {
  activeGames: Map<string, GameState>;
  socketUsers: Map<string, number>;
  pendingRoomOperations: Set<string>;
  pendingTrickResolutions: Set<string>;
  pendingDeclarationReveals: Set<string>;
  broadcastAvailablePlayers: () => void;
};

export function createGameTimerService(io: Server, deps: Dependencies) {
  const { activeGames, socketUsers, pendingRoomOperations, pendingTrickResolutions,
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
    // Odmah blokiraj sve daljnje poteze.
    activeGames.delete(code);
    pendingRoomOperations.add(code);
    const offenderUserId = socketUsers.get(player.socketId) ?? roomManager.getPlayerRoom(player.socketId)?.players.find(p => p.id === player.socketId)?.userId;
    const message = `${player.username} je napustio igru. Partija je prekinuta.`;
    io.to(code).emit("turn_timeout", { message, socketId: player.socketId });
    setTimeout(() => {
      void closeTimedOutRoom(code, player.socketId, message, offenderUserId);
    }, 3000);
  });
}

async function closeTimedOutRoom(code: string, offender: string, message: string, offenderUserId?: number) {
  try {
    const room = roomManager.closeRoom(code);
    if (room) {
      for (const member of room.players) {
        const client = io.sockets.sockets.get(member.id);
        if (member.id !== offender) client?.emit("room_closed", { message });
        else client?.emit("turn_timeout_closed");
        client?.leave(code);
      }
    }
    await db.transaction(async tx => {
      const [game] = await tx.select({ id: games.id, status: games.status })
        .from(games).where(eq(games.roomCode, code)).limit(1);
      if (game && game.status !== "finished") {
        if (game.status === "playing" && offenderUserId !== undefined) {
          await tx.update(users).set({ abandonedGames: sql`${users.abandonedGames} + 1` }).where(eq(users.id, offenderUserId));
        }
        await tx.delete(gamePlayers).where(eq(gamePlayers.gameId, game.id));
        await tx.delete(games).where(eq(games.id, game.id));
      }
    });
  } catch (error) {
    console.error("Greška pri zatvaranju neaktivne partije:", error);
  } finally {
    pendingRoomOperations.delete(code);
    io.emit("public_rooms_updated", roomManager.listPublicRooms());
    broadcastAvailablePlayers();
  }
}
  return { turnTimers, stopTurnTimer, syncTurnTimer };
}
