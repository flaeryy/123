import type { Server, Socket } from "socket.io";
import { roomManager, type Room } from "../rooms/room-manager.js";
import type { getSessionUser } from "../auth/auth-service.js";
type AuthenticatedUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;
import { db } from "../db/index.js";
import { users, games, gamePlayers } from "../db/schema.js";
import { and, eq } from "drizzle-orm";
import { fetchRoomChatHistory } from "./chat.handlers.js";

type RoomDependencies = {
  socketUsers: Map<string, number>;
  pendingRoomOperations: Set<string>;
  restorePromise: Promise<void>;
  cleanupDisconnectedRoomMembership: (userId: number) => Promise<void>;
  roomWithIpWarnings: (room: Room) => Room;
  broadcastAvailablePlayers: () => void;
};

// Zahtjevi za brzu igru čekaju dovršetak prethodnog upisa u bazu.
let quickQueue = Promise.resolve();
type RoomReply = (result: { success: boolean; room?: Room; message?: string }) => void;

export function registerRoomHandlers(io: Server, socket: Socket, authenticatedUser: AuthenticatedUser, deps: RoomDependencies) {
  const { socketUsers, pendingRoomOperations, restorePromise, cleanupDisconnectedRoomMembership, roomWithIpWarnings, broadcastAvailablePlayers } = deps;
  // KREIRANJE SOBE
  async function createRoom(
    data: {
      isPublic?: unknown;
      minRating?: unknown;
      turnDuration?: unknown;
      gameType?: unknown;
      targetScore?: unknown;
    },
    callback: RoomReply,
  ) {
    let room: Room | undefined;

    try {
      // Provjera primljenih podataka.
      if (!data || typeof data !== "object") {
        throw new Error("Neispravni podaci za stvaranje sobe.");
      }

      if (data.isPublic !== undefined && typeof data.isPublic !== "boolean") {
        throw new Error("Neispravna postavka privatnosti sobe.");
      }

      if (
        data.minRating !== undefined &&
        (!Number.isInteger(data.minRating) ||
          (data.minRating as number) < 1 ||
          (data.minRating as number) > 10)
      ) {
        throw new Error(
          "Minimalni rejting mora biti cijeli broj od 1 do 10.",
        );
      }

      if (
        data.turnDuration !== undefined &&
        ![15, 30, 45].includes(data.turnDuration as number)
      ) {
        throw new Error("Trajanje poteza mora biti 15, 30 ili 45 sekundi.");
      }
      if (
        data.gameType !== undefined &&
        !["prolaz", "dosta"].includes(data.gameType as string)
      ) {
        throw new Error("Nepoznat tip igre.");
      }
      if (
        data.targetScore !== undefined &&
        ![201, 501, 701, 1001].includes(data.targetScore as number)
      ) {
        throw new Error("Igra se do 201, 501, 701 ili 1001 bod.");
      }

      // Identitet i nadimak dolaze isključivo iz prijavljene sesije.
      const userId = authenticatedUser.userId;


      await restorePromise;
      await cleanupDisconnectedRoomMembership(userId);

      const isPublic = data.isPublic ?? true;
      const minRating = (data.minRating as number | undefined) ?? 1;

      // Rejting se uvijek dohvaća iz baze.
      const [user] = await db
        .select({ rating: users.rating, avatarId: users.avatarId })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user) {
        throw new Error("Korisnik nije pronađen u bazi.");
      }

      if (!socket.connected) return;
      const createdRoom = roomManager.createRoom(
        socket.id,
        userId,
        authenticatedUser.username,
        isPublic,
        minRating,
        user.rating,
        (data.turnDuration as 15 | 30 | 45 | undefined) ?? 30,
        (data.gameType as "prolaz" | "dosta" | undefined) ?? "prolaz",
        (data.targetScore as 201 | 501 | 701 | 1001 | undefined) ?? 1001,
        user.avatarId,
      );

      room = createdRoom;

      await db.transaction(async (tx) => {
        const [game] = await tx
          .insert(games)
          .values({
            roomCode: createdRoom.code,
            status: "waiting",
            maxPlayers: 4,
            isPublic: createdRoom.isPublic,
            minRating: createdRoom.minRating,
          })
          .returning({ id: games.id });

        if (!game) {
          throw new Error("Soba nije spremljena u bazu.");
        }

        await tx.insert(gamePlayers).values({
          gameId: game.id,
          userId,
          seat: 1,
          isHost: true,
        });
      });

      socketUsers.set(socket.id, userId);
      socket.join(createdRoom.code);

      const roomHistory = await fetchRoomChatHistory(createdRoom.code);
      socket.emit("room_chat_history", roomHistory);

      callback?.({
        success: true,
        room: roomWithIpWarnings(createdRoom),
      });

      io.to(createdRoom.code).emit(
        "room_updated",
        roomWithIpWarnings(createdRoom),
      );
      io.emit("public_rooms_updated", roomManager.listPublicRooms());
    } catch (error) {
      if (room) {
        roomManager.leaveRoom(socket.id);
      }

      callback?.({
        success: false,
        message: error instanceof Error ? error.message : "Greška.",
      });
    }

    broadcastAvailablePlayers();
  }
  socket.on("create_room", (data, reply) => createRoom(data, reply));
  // Postavke smije mijenjati samo domacin prije pocetka igre.
  socket.on("update_room_settings", async (data: Partial<Pick<Room, "isPublic" | "minRating" | "turnDuration" | "gameType" | "targetScore">>, callback) => {
    let lockedCode: string | undefined;
    try {
      const room = roomManager.getPlayerRoom(socket.id);
      if (!room || room.status !== "waiting" || !room.players.some(p => p.id === socket.id && p.isHost)) {
        throw new Error("Samo domaćin može mijenjati postavke u čekaonici.");
      }
      if (pendingRoomOperations.has(room.code)) throw new Error("Pričekaj završetak prethodne operacije.");
      if (!data || typeof data.isPublic !== "boolean" || typeof data.minRating !== "number" ||
          !Number.isInteger(data.minRating) || data.minRating < 1 || data.minRating > 10 ||
          (data.turnDuration !== 15 && data.turnDuration !== 30 && data.turnDuration !== 45) ||
          (data.gameType !== "prolaz" && data.gameType !== "dosta") ||
          (data.targetScore !== 201 && data.targetScore !== 501 && data.targetScore !== 701 && data.targetScore !== 1001)) {
        throw new Error("Neispravne postavke partije.");
      }
      const settings = { isPublic: data.isPublic, minRating: data.minRating, turnDuration: data.turnDuration, gameType: data.gameType, targetScore: data.targetScore };
      if (room.players.some(p => !p.isHost && p.rating < settings.minRating)) {
        throw new Error("Neki igrači u sobi ne zadovoljavaju novi minimalni rejting.");
      }
      pendingRoomOperations.add(room.code);
      lockedCode = room.code;
      const [saved] = await db.update(games).set({ isPublic: settings.isPublic, minRating: settings.minRating })
        .where(and(eq(games.roomCode, room.code), eq(games.status, "waiting"))).returning({ id: games.id });
      if (!saved) throw new Error("Soba više nije dostupna.");
      Object.assign(room, settings);
      roomManager.resetReady(room);
      const updated = roomWithIpWarnings(room);
      io.to(room.code).emit("room_updated", updated);
      io.emit("public_rooms_updated", roomManager.listPublicRooms());
      callback?.({ success: true, room: updated });
    } catch (error) {
      callback?.({ success: false, message: error instanceof Error ? error.message : "Spremanje nije uspjelo." });
    } finally {
      if (lockedCode) pendingRoomOperations.delete(lockedCode);
    }
  });

  // PRIDRUŽIVANJE SOBI
  async function joinRoom(
    data: {
      roomCode?: unknown;
    },
    callback: RoomReply,
    quick = false,
  ) {
    let room: Room | undefined;
    let lockedRoomCode: string | null = null;

    try {
      const code = typeof data?.roomCode === "string" ? data.roomCode.trim() : "";
      if (!quick && !/^\d{4}$/.test(code)) {
        throw new Error("Šifra sobe mora imati točno 4 znamenke.");
      }
      const userId = authenticatedUser.userId;
      await restorePromise;
      await cleanupDisconnectedRoomMembership(userId);

      // Rejting se uvijek dohvaća iz baze.
      const [user] = await db
        .select({ rating: users.rating, avatarId: users.avatarId })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user) {
        throw new Error("Korisnik nije pronađen u bazi.");
      }

      if (!socket.connected) return;
      const targetRoom = quick
        ? roomManager.quickRoom(user.rating, pendingRoomOperations)
        : roomManager.getRoom(code);
      if (!targetRoom) {
        if (quick) return await createRoom({ isPublic: true, minRating: 1, turnDuration: 30, gameType: "prolaz", targetScore: 1001 }, callback);
        throw new Error("Soba nije pronađena.");
      }

      if (pendingRoomOperations.has(targetRoom.code)) {
        throw new Error(
          "Promjena igrača u sobi je u tijeku. Pokušaj ponovno.",
        );
      }
      pendingRoomOperations.add(targetRoom.code);
      lockedRoomCode = targetRoom.code;

      const joinedRoom = roomManager.joinRoom(
        socket.id,
        userId,
        authenticatedUser.username,
        targetRoom.code,
        user.rating,
        user.avatarId,
      );

      room = joinedRoom;

      const player = joinedRoom.players.find((item) => item.id === socket.id);

      if (!player) {
        throw new Error("Igrač nije pronađen u sobi.");
      }

      await db.transaction(async (tx) => {
        const [game] = await tx
          .select({
            id: games.id,
            status: games.status,
          })
          .from(games)
          .where(eq(games.roomCode, joinedRoom.code))
          .limit(1);

        if (!game || game.status !== "waiting") {
          throw new Error("Soba više nije dostupna.");
        }

        await tx.insert(gamePlayers).values({
          gameId: game.id,
          userId,
          seat: player.seat,
          isHost: false,
        });
      });

      socketUsers.set(socket.id, userId);
      socket.join(joinedRoom.code);

      const roomHistory = await fetchRoomChatHistory(joinedRoom.code);
      socket.emit("room_chat_history", roomHistory);

      io.to(joinedRoom.code).emit(
        "room_updated",
        roomWithIpWarnings(joinedRoom),
      );
      io.emit("public_rooms_updated", roomManager.listPublicRooms());

      callback?.({
        success: true,
        room: roomWithIpWarnings(joinedRoom),
      });
    } catch (error) {
      if (room) {
        roomManager.leaveRoom(socket.id);
      }

      callback?.({
        success: false,
        message: error instanceof Error ? error.message : "Greška.",
      });
    } finally {
      if (lockedRoomCode !== null) {
        pendingRoomOperations.delete(lockedRoomCode);
      }

      broadcastAvailablePlayers();
    }
  }
  socket.on("join_room", (data, reply) => joinRoom(data, reply));

  let queued = false;
  socket.on("quick_play", (reply: RoomReply) => {
    if (typeof reply !== "function") return;
    if (queued) return reply({ success: false, message: "Pretraga je već u tijeku." });
    queued = true;
    quickQueue = quickQueue.then(async () => {
      if (socket.connected) await joinRoom({}, reply, true);
    }).catch(error => {
      console.error("Brza igra", error);
      reply({ success: false, message: "Pretraga nije uspjela." });
    }).finally(() => { queued = false; });
  });

  socket.on(
    "swap_players",
    async (data: { firstSeat?: unknown; secondSeat?: unknown }, callback) => {
      try {
        if (
          !data ||
          !Number.isInteger(data.firstSeat) ||
          !Number.isInteger(data.secondSeat)
        ) {
          throw new Error("Neispravna mjesta igrača.");
        }

        const firstSeat = data.firstSeat as number;
        const secondSeat = data.secondSeat as number;

        const room = roomManager.getPlayerRoom(socket.id);

        if (!room || room.status !== "waiting") {
          throw new Error("Soba nije dostupna.");
        }
        if (pendingRoomOperations.has(room.code)) {
          throw new Error("Promjena u sobi već je u tijeku.");
        }

        pendingRoomOperations.add(room.code);

        try {
          const updatedRoom = roomManager.swapPlayers(
            socket.id,
            firstSeat,
            secondSeat,
          );

          try {
            await db.transaction(async (tx) => {
              const [game] = await tx
                .select({ id: games.id })
                .from(games)
                .where(eq(games.roomCode, room.code))
                .limit(1);

              if (!game) {
                throw new Error("Partija nije pronađena.");
              }

              // Privremene vrijednosti izbjegavaju konflikt
              // ako baza ima UNIQUE(gameId, seat).
              for (let i = 0; i < updatedRoom.players.length; i++) {
                const player = updatedRoom.players[i];

                await tx
                  .update(gamePlayers)
                  .set({ seat: i + 101 })
                  .where(
                    and(
                      eq(gamePlayers.gameId, game.id),
                      eq(gamePlayers.userId, player.userId),
                    ),
                  );
              }

              for (let i = 0; i < updatedRoom.players.length; i++) {
                const player = updatedRoom.players[i];

                await tx
                  .update(gamePlayers)
                  .set({ seat: player.seat })
                  .where(
                    and(
                      eq(gamePlayers.gameId, game.id),
                      eq(gamePlayers.userId, player.userId),
                    ),
                  );
              }
            });
          } catch (error) {
            // Vrati redoslijed u memoriji ako spremanje nije uspjelo.
            roomManager.swapPlayers(socket.id, firstSeat, secondSeat);
            throw error;
          }

          roomManager.resetReady(updatedRoom);
          io.to(room.code).emit(
            "room_updated",
            roomWithIpWarnings(updatedRoom),
          );

          callback?.({ success: true });
        } finally {
          pendingRoomOperations.delete(room.code);
        }
      } catch (error) {
        callback?.({
          success: false,
          message: error instanceof Error ? error.message : "Greška.",
        });
      }
    },
  );

  socket.on(
    "kick_player",
    async (data: { playerSocketId?: unknown }, callback) => {
      try {
        const room = roomManager.getPlayerRoom(socket.id);

        if (!room || room.status !== "waiting") {
          throw new Error("Igrača možeš ukloniti samo iz čekaonice.");
        }

        if (pendingRoomOperations.has(room.code)) {
          throw new Error("Promjena igrača u sobi već je u tijeku.");
        }

        pendingRoomOperations.add(room.code);

        try {
          const host = room.players.find((player) => player.id === socket.id);

          if (!host?.isHost) {
            throw new Error("Samo domaćin može ukloniti igrača.");
          }

          if (
            !data ||
            typeof data.playerSocketId !== "string" ||
            data.playerSocketId === socket.id
          ) {
            throw new Error("Odabrani igrač nije valjan.");
          }

          const target = room.players.find(
            (player) => player.id === data.playerSocketId,
          );

          if (!target || target.isHost) {
            throw new Error("Igrača nije moguće ukloniti iz sobe.");
          }

          const [game] = await db
            .select({ id: games.id, status: games.status })
            .from(games)
            .where(eq(games.roomCode, room.code))
            .limit(1);

          if (!game || game.status !== "waiting") {
            throw new Error("Igrača možeš ukloniti samo iz čekaonice.");
          }

          const remainingPlayers = room.players.filter(
            (player) => player.id !== target.id,
          );

          await db.transaction(async (tx) => {
            await tx
              .delete(gamePlayers)
              .where(
                and(
                  eq(gamePlayers.gameId, game.id),
                  eq(gamePlayers.userId, target.userId),
                ),
              );
          });

          const updatedRoom = roomManager.leaveRoom(target.id);

          if (!updatedRoom) {
            throw new Error("Soba više nije dostupna.");
          }

          socketUsers.delete(target.id);
          const targetSocket = io.sockets.sockets.get(target.id);
          targetSocket?.emit("player_kicked", {
            message: `Domaćin te uklonio iz sobe ${room.code}.`,
          });
          targetSocket?.leave(room.code);

          io.to(room.code).emit(
            "room_updated",
            roomWithIpWarnings(updatedRoom),
          );
          io.emit("public_rooms_updated", roomManager.listPublicRooms());
          broadcastAvailablePlayers();

          callback?.({ success: true });
        } finally {
          pendingRoomOperations.delete(room.code);
        }
      } catch (error) {
        callback?.({
          success: false,
          message: error instanceof Error ? error.message : "Greška.",
        });
      }
    },
  );

  // DOHVAT JAVNIH SOBA
  socket.on("get_public_rooms", (callback) => {
    const publicRooms = roomManager.listPublicRooms();

    callback?.({
      success: true,
      rooms: publicRooms,
    });
  });

  socket.on("set_player_ready", (data: { ready?: unknown }, callback) => {
    try {
      if (typeof data?.ready !== "boolean") throw new Error("Neispravan status spremnosti.");
      const room = roomManager.getPlayerRoom(socket.id);
      if (!room || pendingRoomOperations.has(room.code)) {
        throw new Error("Soba nije dostupna. Pokušaj ponovno.");
      }
      const updated = roomManager.setReady(socket.id, data.ready);
      io.to(updated.code).emit("room_updated", roomWithIpWarnings(updated));
      callback?.({ success: true });
    } catch (error) {
      callback?.({ success: false, message: error instanceof Error ? error.message : "Promjena spremnosti nije uspjela." });
    }
  });

}
