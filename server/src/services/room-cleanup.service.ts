import type { Server, Socket } from "socket.io";
import { db } from "../db/index.js";
import { users, games, gamePlayers } from "../db/schema.js";
import { and, eq, sql } from "drizzle-orm";
import { roomManager, type Room } from "../rooms/room-manager.js";
import type { GameState } from "../game/game-engine.js";

type Dependencies = {
  activeGames: Map<string, GameState>;
  socketUsers: Map<string, number>;
  pendingRoomOperations: Set<string>;
  stopTurnTimer: (roomCode: string) => void;
  roomWithIpWarnings: (room: Room) => Room;
};

export function createRoomCleanupService(io: Server, deps: Dependencies) {
  const { activeGames, socketUsers, pendingRoomOperations, stopTurnTimer, roomWithIpWarnings } = deps;

async function removePlayerFromRoom(socket: Socket): Promise<boolean> {
  return removeRoomMember(socket.id, socket);
}

async function removeRoomMember(
  socketId: string,
  socket?: Socket,
): Promise<boolean> {
  const initialRoom = roomManager.getPlayerRoom(socketId);

  if (!initialRoom) {
    return false;
  }

  const roomCode = initialRoom.code;

  // Pričekaj završetak druge operacije nad sobom.
  while (pendingRoomOperations.has(roomCode)) {
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  }

  // Ponovno provjeri je li igrač još uvijek u sobi.
  const room = roomManager.getPlayerRoom(socketId);

  if (!room || room.code !== roomCode) {
    return false;
  }

  pendingRoomOperations.add(roomCode);

  try {
    const userId = socketUsers.get(socketId);
    const departingPlayer = room.players.find(
      (player) => player.id === socketId,
    );
    const gameState = activeGames.get(roomCode);
    const gameWasInProgress =
      gameState !== undefined && gameState.phase !== "finished";

    // Odlazak domaćina raspušta cijelu sobu, bez dodjele novog domaćina.
    if (departingPlayer?.isHost) {
      const closeMessage = "Admin sobe je napustio sobu.";
      const members = [...room.players];
      const closedRoom = roomManager.closeRoom(roomCode);
      if (!closedRoom) return false;

      stopTurnTimer(roomCode);
      activeGames.delete(roomCode);
      socketUsers.delete(socketId);
      for (const member of members) {
        const memberSocket = io.sockets.sockets.get(member.id);
        if (member.id !== socketId) {
          memberSocket?.emit("room_closed", { message: closeMessage });
        }
        memberSocket?.leave(roomCode);
      }

      try {
        const [game] = await db
          .select({ id: games.id, status: games.status })
          .from(games)
          .where(eq(games.roomCode, roomCode))
          .limit(1);
        if (game && game.status !== "finished") {
          await db.transaction(async (tx) => {
            if (gameWasInProgress && game.status === "playing" && departingPlayer) {
              await tx.update(users).set({ abandonedGames: sql`${users.abandonedGames} + 1` }).where(eq(users.id, departingPlayer.userId));
            }
            await tx.delete(gamePlayers).where(eq(gamePlayers.gameId, game.id));
            await tx.delete(games).where(eq(games.id, game.id));
          });
        }
      } catch (error) {
        console.error("Greska pri brisanju raspustene sobe iz baze:", error);
      }

      io.emit("public_rooms_updated", roomManager.listPublicRooms());
      return true;
    }

    let updatedRoom = roomManager.leaveRoom(socketId);

    if (gameWasInProgress && updatedRoom) {
      updatedRoom = roomManager.returnToLobby(roomCode) ?? updatedRoom;
    }

    if (gameWasInProgress) {
      stopTurnTimer(roomCode);
      activeGames.delete(roomCode);
    }

    socketUsers.delete(socketId);
    socket?.leave(roomCode);

    try {
      const [game] = await db
        .select({
          id: games.id,
          status: games.status,
        })
        .from(games)
        .where(eq(games.roomCode, roomCode))
        .limit(1);

      await db.transaction(async (tx) => {
        if (!game) {
          return;
        }

        // Završene partije čuvamo u povijesti.
        if (game.status === "finished") {
          return;
        }

        if (gameWasInProgress && game.status === "playing" && departingPlayer) {
          await tx.update(users).set({ abandonedGames: sql`${users.abandonedGames} + 1` }).where(eq(users.id, departingPlayer.userId));
        }

        // Brišemo igrača samo iz nedovršene partije.
        if (userId !== undefined) {
          await tx
            .delete(gamePlayers)
            .where(
              and(
                eq(gamePlayers.gameId, game.id),
                eq(gamePlayers.userId, userId),
              ),
            );
        }

        // Ako je soba prazna, brišemo nedovršenu partiju.
        if (!updatedRoom) {
          await tx.delete(games).where(eq(games.id, game.id));

          return;
        }

        if (gameWasInProgress) {
          await tx
            .update(games)
            .set({ status: "waiting" })
            .where(eq(games.id, game.id));
        }
        // Ako je domaćin otišao, dodjeljujemo novog.
        await tx
          .update(gamePlayers)
          .set({ isHost: false })
          .where(eq(gamePlayers.gameId, game.id));

        const newHost = updatedRoom.players.find((player) => player.isHost);

        if (newHost) {
          await tx
            .update(gamePlayers)
            .set({ isHost: true })
            .where(
              and(
                eq(gamePlayers.gameId, game.id),
                eq(gamePlayers.userId, newHost.userId),
              ),
            );
        }
      });

      if (!updatedRoom) {
        io.to(roomCode).emit("room_closed");
        io.emit("public_rooms_updated", roomManager.listPublicRooms());
        return true;
      }

      if (gameWasInProgress) {
        const message = `${departingPlayer?.username ?? "Igrač"} je napustio igru. Partija je prekinuta.`;
        io.to(roomCode).emit("game_aborted", {
          room: roomWithIpWarnings(updatedRoom),
          message,
        });
      }

      io.to(roomCode).emit("room_updated", roomWithIpWarnings(updatedRoom));
      io.emit("public_rooms_updated", roomManager.listPublicRooms());

      return true;
    } catch (error) {
      console.error("Greška pri ažuriranju sobe u bazi:", error);

      if (!updatedRoom) {
        io.to(roomCode).emit("room_closed");
      } else {
        if (gameWasInProgress) {
          io.to(roomCode).emit("game_aborted", {
            room: roomWithIpWarnings(updatedRoom),
            message: `${departingPlayer?.username ?? "Igrač"} je napustio igru. Partija je prekinuta.`,
          });
        }

        io.to(roomCode).emit("room_updated", roomWithIpWarnings(updatedRoom));
      }

      io.emit("public_rooms_updated", roomManager.listPublicRooms());
      return true;
    }
  } finally {
    pendingRoomOperations.delete(roomCode);
  }
}

  return { removePlayerFromRoom, removeRoomMember };
}
