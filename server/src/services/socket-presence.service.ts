import type { Server, Socket } from "socket.io";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { roomManager, type Room } from "../rooms/room-manager.js";
import { sharedIpSocketIds } from "../security/shared-ip.js";
import { normalizeSocketIp } from "../security/ip-utils.js";
import type { AuthenticatedUser } from "../sockets/socket-auth.js";

export function createSocketPresenceService(io: Server) {
// Povezuje Socket.IO igrača s ID-em korisnika u bazi
const socketUsers = new Map<string, number>();
// IP ostaje samo u memoriji servera.
const socketIps = new Map<string, string>();

function flaggedSocketIds(socketIds: string[]): Set<string> {
  return sharedIpSocketIds(socketIds, socketIps);
}

function roomWithIpWarnings(room: Room) {
  const flagged = flaggedSocketIds(room.players.map((player) => player.id));
  return {
    ...room,
    players: room.players.map((player) => ({
      ...player,
      sameIpWarning: flagged.has(player.id),
    })),
  };
}

type OnlinePlayer = {
  userId: number;
  username: string;
  rating?: number;
};

function getAvailablePlayers(): OnlinePlayer[] {
  const players = new Map<number, OnlinePlayer>();

  for (const socket of io.sockets.sockets.values()) {
    const user = socket.data.user as
      | { userId: number; username: string }
      | undefined;

    if (!user || socket.data.practicing) continue;

    // Korisnik nije slobodan ako je u bilo kojoj sobi.
    if (roomManager.getUserRoom(user.userId)) continue;

    players.set(user.userId, {
      userId: user.userId,
      username: user.username,
      rating:
        typeof socket.data.rating === "number" ? socket.data.rating : undefined,
    });
  }

  return Array.from(players.values()).sort((a, b) =>
    a.username.localeCompare(b.username, "hr"),
  );
}

let broadcastPending = false;
function broadcastAvailablePlayers() {
  if (broadcastPending) return;
  broadcastPending = true;
  setTimeout(() => {
    broadcastPending = false;
    io.emit("available_players_updated", getAvailablePlayers());
  }, 40);
}
  function registerPresence(socket: Socket, authenticatedUser: AuthenticatedUser) {
  console.log("Igrač spojen:", socket.id);
  const normalizedIp = normalizeSocketIp(socket.handshake.address);
  if (normalizedIp) socketIps.set(socket.id, normalizedIp);

  socket.on("get_available_players", (callback) => {
    callback?.({
      success: true,
      players: getAvailablePlayers(),
    });
  });
  // Rejting se dohvaca iz baze, ne od klijenta.
  void db
    .select({ rating: users.rating })
    .from(users)
    .where(eq(users.id, authenticatedUser.userId))
    .limit(1)
    .then(([row]) => {
      if (!socket.connected) return;
      socket.data.rating = row?.rating ?? 1;
      broadcastAvailablePlayers();
    })
    .catch((error) =>
      console.error("Dohvat rejtinga aktivnog igraca nije uspio:", error),
    );
  broadcastAvailablePlayers();
  }
  function updateUsername(userId: number, username: string) {
  for (const socket of io.sockets.sockets.values()) {
    const user = socket.data.user as AuthenticatedUser | undefined;
    if (user?.userId === userId) {
      user.username = username;
      socket.emit("username_updated", { username });
    }
  }
  broadcastAvailablePlayers();
  }
  return { socketUsers, socketIps, flaggedSocketIds, roomWithIpWarnings,
    broadcastAvailablePlayers, registerPresence, updateUsername };
}
