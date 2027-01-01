import type { Server, Socket } from "socket.io";
import { roomManager, type Room } from "../rooms/room-manager.js";
import type { getSessionUser } from "../auth/auth-service.js";
type AuthenticatedUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;
import { db } from "../db/index.js";
import { roomMessages } from "../db/schema.js";


type RoomChatMessage = {
  id: number;
  roomCode: string;
  userId: number | null;
  username: string;
  message: string;
  createdAt: Date;
};

// Kod se može ponoviti. Samo isti objekt sobe dijeli povijest tijekom revanša.
const historyByRoom = new WeakMap<Room, RoomChatMessage[]>();
const HISTORY_LIMIT = 50;

export function getRoomChatHistory(room: Room): RoomChatMessage[] {
  return historyByRoom.get(room)?.slice() ?? [];
}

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

      // Soba se mogla zatvoriti dok je poruka bila u bazi.
      if (roomManager.getRoom(room.code) !== room) {
        throw new Error("Soba više nije aktivna.");
      }

      const history = historyByRoom.get(room) ?? [];
      history.unshift(savedMessage);
      if (history.length > HISTORY_LIMIT) history.pop();
      historyByRoom.set(room, history);
      io.to(room.code).emit("room_chat_message", savedMessage);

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
