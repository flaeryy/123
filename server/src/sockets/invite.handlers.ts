import type { Server, Socket } from "socket.io";
import { roomManager, type Room } from "../rooms/room-manager.js";
import type { getSessionUser } from "../auth/auth-service.js";
type AuthenticatedUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

const pendingInvites = new Map<
  string,
  {
    senderSocketId: string;
    targetUserId: number;
    timer: ReturnType<typeof setTimeout>;
  }
>();
export function registerInviteHandlers(io: Server, socket: Socket) {
  // Pozivnice smije slati samo domacin aktivne cekaonice.
  socket.on(
    "invite_room_player",
    (data: { targetUserId?: number }, callback) => {
      try {
        const room = roomManager.getPlayerRoom(socket.id);
        if (!room || room.status !== "waiting")
          throw new Error("Soba nije dostupna.");
        const sender = room.players.find((player) => player.id === socket.id);
        if (!sender?.isHost)
          throw new Error("Samo admin moze pozivati igrace.");
        if (room.players.length >= room.maxPlayers)
          throw new Error("Soba je puna.");
        if (
          !Number.isInteger(data?.targetUserId) ||
          data.targetUserId === sender.userId
        )
          throw new Error("Neispravan igrac.");
        const target = [...io.sockets.sockets.values()].find((item) => {
          const user = item.data.user as AuthenticatedUser | undefined;

          if (!user || item.data.practicing) return false;

          return (
            user.userId === data.targetUserId &&
            !roomManager.getUserRoom(user.userId)
          );
        });
        if (!target) throw new Error("Igrac vise nije slobodan.");
        const inviteKey = `${room.code}:${data.targetUserId}`;
        if (pendingInvites.has(inviteKey))
          throw new Error("Pozivnica je već poslana.");
        const timer = setTimeout(() => {
          const pending = pendingInvites.get(inviteKey);
          if (!pending) return;
          pendingInvites.delete(inviteKey);
          io.to(pending.senderSocketId).emit("room_invite_status", {
            targetUserId: pending.targetUserId,
            status: "expired",
          });
        }, 60000);
        pendingInvites.set(inviteKey, {
          senderSocketId: socket.id,
          targetUserId: data.targetUserId as number,
          timer,
        });
        target.emit("room_invite", {
          roomCode: room.code,
          hostName: sender.username,
          hostAvatarId: sender.avatarId,
        });
        callback?.({ success: true });
      } catch (error) {
        callback?.({
          success: false,
          message:
            error instanceof Error ? error.message : "Poziv nije poslan.",
        });
      }
    },
  );

  // Odgovor primatelja otključava gumb Pozovi kod admina.
  socket.on(
    "respond_room_invite",
    (data: { roomCode?: string; accepted?: boolean }, callback) => {
      const user = socket.data.user as AuthenticatedUser | undefined;
      const inviteKey = `${data?.roomCode}:${user?.userId}`;
      const pending = pendingInvites.get(inviteKey);
      if (!user || !pending) {
        callback?.({ success: false, message: "Pozivnica više nije aktivna." });
        return;
      }
      clearTimeout(pending.timer);
      pendingInvites.delete(inviteKey);
      io.to(pending.senderSocketId).emit("room_invite_status", {
        targetUserId: user.userId,
        status: data.accepted ? "accepted" : "declined",
      });
      callback?.({ success: true });
    },
  );

}
