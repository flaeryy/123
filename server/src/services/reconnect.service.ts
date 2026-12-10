import type { Server, Socket } from "socket.io";
import { roomManager, type Room } from "../rooms/room-manager.js";
import type { GameState } from "../game/game-engine.js";
import { fetchRoomChatHistory } from "../sockets/chat.handlers.js";

type Dependencies = {
  activeGames: Map<string, GameState>;
  socketUsers: Map<string, number>;
  socketIps: Map<string, string>;
  pendingRoomOperations: Set<string>;
  pendingTrickResolutions: Set<string>;
  pendingDeclarationReveals: Set<string>;
  roomWithIpWarnings: (room: Room) => Room;
  getPlayerGameView: (state: GameState, socketId: string) => unknown;
  removeRoomMember: (socketId: string, socket?: Socket) => Promise<boolean>;
  removePlayerFromRoom: (socket: Socket) => Promise<boolean>;
  broadcastAvailablePlayers: () => void;
};

export function createReconnectService(io: Server, deps: Dependencies) {
  const { activeGames, socketUsers, socketIps, pendingRoomOperations,
    pendingTrickResolutions, pendingDeclarationReveals, roomWithIpWarnings,
    getPlayerGameView, removeRoomMember, removePlayerFromRoom, broadcastAvailablePlayers } = deps;

const reconnectGraceMs = 60_000;
const disconnectedPlayers = new Map<string, ReturnType<typeof setTimeout>>();

async function restoreActiveGame(socket: Socket, userId: number) {
  const room = roomManager.getUserRoom(userId);
  const oldId = room?.players.find(p => p.userId === userId)?.id;
  if (!room || !oldId || !disconnectedPlayers.has(oldId)) return;
  // Ne mijenjaj identitete dok traje asinkroni prikaz ili spremanje poteza.
  while (pendingRoomOperations.has(room.code) ||
         pendingTrickResolutions.has(room.code) ||
         pendingDeclarationReveals.has(room.code)) {
    if (!socket.connected || !disconnectedPlayers.has(oldId)) return;
    await new Promise<void>(resolve => setTimeout(resolve, 50));
  }
  const state = activeGames.get(room.code);
  const timer = disconnectedPlayers.get(oldId);
  const player = state?.players.find(p => p.socketId === oldId);
  // Nakon završnog prikaza meča grace period može voditi u istu čekaonicu.
  if (!socket.connected || !timer || (state ? !player : room.status !== "waiting")) return;
  if (!roomManager.reconnectPlayer(userId, oldId, socket.id)) return;
  clearTimeout(timer);
  disconnectedPlayers.delete(oldId);
  socketUsers.delete(oldId);
  socketUsers.set(socket.id, userId);
  // Zadržavamo isti objekt stanja zbog postojećih odgođenih prijelaza rundi.
  if (player) player.socketId = socket.id;
  await socket.join(room.code);
  if (!socket.connected) return;
  const current = activeGames.get(room.code);
  if (!roomManager.getPlayerRoom(socket.id)) return;
  io.to(room.code).emit("room_updated", roomWithIpWarnings(room));
  if (current) {
    for (const member of current.players) {
      io.to(member.socketId).emit("game_state", getPlayerGameView(current, member.socketId));
    }
  }
  try {
    const history = await fetchRoomChatHistory(room.code);
    if (socket.connected && roomManager.getPlayerRoom(socket.id)?.code === room.code) {
      socket.emit("room_chat_history", history);
    }
  } catch (error) {
    console.error("Dohvat chata nakon ponovnog povezivanja nije uspio:", error);
  }
}

async function cleanupDisconnectedRoomMembership(
  userId: number,
): Promise<void> {
  const room = roomManager.getUserRoom(userId);
  const player = room?.players.find((item) => item.userId === userId);

  if (!player || disconnectedPlayers.has(player.id) || io.sockets.sockets.get(player.id)?.connected) {
    return;
  }

  await removeRoomMember(player.id);
}


  function registerConnectionHandlers(socket: Socket, userId: number) {
  const restorePromise = restoreActiveGame(socket, userId).catch(error => console.error("Ponovno povezivanje nije uspjelo:", error));
  // Klijent smije prikazati lobby tek nakon dovršene provjere aktivne partije.
  socket.on("get_initial_room_state", async (callback) => {
    await restorePromise;
    if (!socket.connected || typeof callback !== "function") return;
    const room = roomManager.getPlayerRoom(socket.id);
    const state = room && activeGames.get(room.code);
    callback({
      room: room ? roomWithIpWarnings(room) : null,
      gameState: state ? getPlayerGameView(state, socket.id) : null,
    });
  });
  // NAPUŠTANJE SOBE
  socket.on("leave_room", async (callback) => {
    const success = await removePlayerFromRoom(socket);

    callback?.({
      success,
      message: success ? undefined : "Nisi u sobi.",
    });
    broadcastAvailablePlayers();
  });
  // PREKID VEZE
  socket.on("disconnect", async () => {
    console.log("Igrač odspojen:", socket.id);
    try {
      const room = roomManager.getPlayerRoom(socket.id);
      const state = room && activeGames.get(room.code);
      if (state) {
        const oldTimer = disconnectedPlayers.get(socket.id);
        if (oldTimer) clearTimeout(oldTimer);
        disconnectedPlayers.set(socket.id, setTimeout(() => {
          disconnectedPlayers.delete(socket.id);
          void removeRoomMember(socket.id).catch(error => console.error("Istek ponovnog povezivanja:", error))
            .finally(() => { socketUsers.delete(socket.id); broadcastAvailablePlayers(); });
        }, reconnectGraceMs));
      } else {
        await removePlayerFromRoom(socket);
      }
    } finally {
      socketIps.delete(socket.id);
      broadcastAvailablePlayers();
    }
  });
    return restorePromise;
  }

  return { registerConnectionHandlers, cleanupDisconnectedRoomMembership };
}
