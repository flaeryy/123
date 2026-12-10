import type { Server, Socket } from "socket.io";
import { roomManager, type Room } from "../rooms/room-manager.js";
import type { getSessionUser } from "../auth/auth-service.js";
type AuthenticatedUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;
import { db } from "../db/index.js";
import { roomMessages } from "../db/schema.js";
import { desc, eq } from "drizzle-orm";

type RoomChatMessage = {
  id: number;
  roomCode: string;
  userId: number | null;
  username: string;
  message: string;
  createdAt: Date;
};

export async function fetchRoomChatHistory(
  roomCode: string,
  limit = 50,
): Promise<RoomChatMessage[]> {
  const rows = await db
    .select({
      id: roomMessages.id,
      roomCode: roomMessages.roomCode,
      userId: roomMessages.userId,
      username: roomMessages.username,
      message: roomMessages.message,
      createdAt: roomMessages.createdAt,
    })
    .from(roomMessages)
    .where(eq(roomMessages.roomCode, roomCode))
    .orderBy(desc(roomMessages.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt ?? new Date(),
  }));
}

// Svaki igrač dobiva samo svoje karte.
export function registerChatHandlers(io: Server, socket: Socket, authenticatedUser: AuthenticatedUser) {
  socket.on("room_chat_send", async (data: { message?: unknown }, callback) => {
    try {
      const room = roomManager.getPlayerRoom(socket.id);

      if (!room) {
        throw new Error("Nisi u sobi.");
      }

      if (
        !data ||
        typeof data !== "object" ||
        typeof data.message !== "string"
      ) {
        throw new Error("Poruka nije ispravnog formata.");
      }

      const message = data.message.trim();

      if (!message) {
        throw new Error("Poruka ne smije biti prazna.");
      }

      if (message.length > 300) {
        throw new Error("Poruka je predugačka.");
      }

      const [savedMessage] = await db
        .insert(roomMessages)
        .values({
          roomCode: room.code,
          userId: authenticatedUser.userId,
          username: authenticatedUser.username,
          message,
        })
        .returning({
          id: roomMessages.id,
          roomCode: roomMessages.roomCode,
          userId: roomMessages.userId,
          username: roomMessages.username,
          message: roomMessages.message,
          createdAt: roomMessages.createdAt,
        });

      if (!savedMessage) {
        throw new Error("Poruka nije spremljena.");
      }

      io.to(room.code).emit("room_chat_message", {
        ...savedMessage,
        createdAt: savedMessage.createdAt ?? new Date(),
      });

      callback?.({
        success: true,
        message: savedMessage,
      });
    } catch (error) {
      callback?.({
        success: false,
        message: error instanceof Error ? error.message : "Greška.",
      });
    }
  });

}
