import Fastify from "fastify";
import { registerGameHandlers } from "./sockets/game.handlers.js";
import { registerInviteHandlers } from "./sockets/invite.handlers.js";
import { registerChatHandlers, fetchRoomChatHistory } from "./sockets/chat.handlers.js";
import { registerRoomHandlers } from "./sockets/room.handlers.js";
import cors from "@fastify/cors";
import { Server, type Socket } from "socket.io";
import { db, pool } from "./db/index.js";
import { users, games, gamePlayers } from "./db/schema.js";
import { and, eq, sql } from "drizzle-orm";
import { roomManager, type Room } from "./rooms/room-manager.js";
import { getSessionUser } from "./auth/auth-service.js";
import type { GameState } from "./game/game-engine.js";

import { TurnTimerManager } from "./game/turn-timer.js";
import { registerAuthRoutes } from "./auth/auth.routes.js";
import { registerProfileRoutes } from "./profile/profile.routes.js";
import { normalizeSocketIp } from "./security/ip-utils.js";
import { sharedIpSocketIds } from "./security/shared-ip.js";

const app = Fastify({
  logger: true,
});

const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:3000";

await app.register(cors, {
  origin: frontendUrl,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  credentials: true,
});

// Registracija ruta za korisničke račune
registerAuthRoutes(app);
registerProfileRoutes(app, (userId, username) => {
  for (const socket of io.sockets.sockets.values()) {
    const user = socket.data.user as AuthenticatedUser | undefined;
    if (user?.userId === userId) {
      user.username = username;
      socket.emit("username_updated", { username });
    }
  }
  broadcastAvailablePlayers();
});

const io = new Server(app.server, {
  cors: {
    origin: frontendUrl,
    methods: ["GET", "POST"],
  },
});

type AuthenticatedUser = NonNullable<
  Awaited<ReturnType<typeof getSessionUser>>
>;

// Provjera korisničke sesije prije uspostavljanja veze
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (typeof token !== "string") {
      return next(new Error("Moraš se prijaviti za pristup igri."));
    }

    const user = await getSessionUser(token);

    if (!user || !user.profileComplete) {
      return next(new Error("Sesija nije valjana ili profil nije dovršen."));
    }

    (socket.data as { user?: AuthenticatedUser }).user = user;

    next();
  } catch {
    next(new Error("Provjera prijave nije uspjela."));
  }
});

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

    if (!user) continue;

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

function broadcastAvailablePlayers() {
  io.emit("available_players_updated", getAvailablePlayers());
}

// Aktivne partije u memoriji servera, povezane s kodom sobe.
const activeGames = new Map<string, GameState>();
const turnTimers = new TurnTimerManager();
const timerStates = new Map<string, GameState>();

function stopTurnTimer(roomCode: string) {
  turnTimers.stop(roomCode);
  timerStates.delete(roomCode);
}

// Privremeno isključeno radi testiranja gameplaya.
const TURN_TIMER_ENABLED = false;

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
const pendingTrickResolutions = new Set<string>();
const pendingDeclarationReveals = new Set<string>();
const pendingRoomOperations = new Set<string>();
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
  if (!socket.connected || !timer || !state || !player || state.phase === "finished") return;
  if (!roomManager.reconnectPlayer(userId, oldId, socket.id)) return;
  clearTimeout(timer);
  disconnectedPlayers.delete(oldId);
  socketUsers.delete(oldId);
  socketUsers.set(socket.id, userId);
  // Zadržavamo isti objekt stanja zbog postojećih odgođenih prijelaza rundi.
  player.socketId = socket.id;
  await socket.join(room.code);
  if (!socket.connected) return;
  const current = activeGames.get(room.code);
  if (!current || !roomManager.getPlayerRoom(socket.id)) return;
  io.to(room.code).emit("room_updated", roomWithIpWarnings(room));
  for (const member of current.players) {
    io.to(member.socketId).emit("game_state", getPlayerGameView(current, member.socketId));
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

// Jedna aktivna pozivnica po sobi i primatelju; istek nakon 60 sekundi.
// Karte ostalih igrača, početne ruke za deklaracije
// i preostale karte ostaju skrivene.
function getPlayerGameView(state: GameState, socketId: string) {
  const player = state.players.find((item) => item.socketId === socketId);

  if (!player) {
    throw new Error("Igrač nije dio ove partije.");
  }

  const {
    declarationHands,
    remainingCards,
    pendingDeclarations,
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
          ...state.declaredSequences.filter(item => item.playerNumber === playerNumber).map(item => item.points),
          ...state.declaredFourOfAKind.filter(item => item.playerNumber === playerNumber).map(item => item.points),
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

app.get("/", async () => {
  return {
    message: "Belot server radi!",
  };
});

// Javni dohvat slobodnih soba - prijava nije potrebna.
app.get("/rooms/public", async () => {
  return {
    success: true,
    rooms: roomManager.listPublicRooms(),
  };
});
app.get("/health", async () => {
  await db.execute(sql`SELECT 1`);

  return {
    server: "online",
    database: "connected",
  };
});

// Kreiranje i pridruživanje sobama
io.on("connection", (socket) => {
  console.log("Igrač spojen:", socket.id);
  const normalizedIp = normalizeSocketIp(socket.handshake.address);
  if (normalizedIp) socketIps.set(socket.id, normalizedIp);

  socket.on("get_available_players", (callback) => {
    callback?.({
      success: true,
      players: getAvailablePlayers(),
    });
  });

  // Ponovna provjera sesije prije obrade svakog događaja
  const sessionToken = socket.handshake.auth?.token;

  socket.use((packet, next) => {
    void (async () => {
      try {
        if (typeof sessionToken !== "string") {
          socket.disconnect(true);
          next(new Error("Nedostaje korisnička sesija."));
          return;
        }

        const currentUser = await getSessionUser(sessionToken);

        if (!currentUser) {
          // Prekidamo vezu ako je sesija istekla ili je opozvana odjavom.
          socket.disconnect(true);
          next(new Error("Sesija je istekla ili je korisnik odjavljen."));
          return;
        }

        next();
      } catch {
        // U slučaju greške pri provjeri ne dopuštamo obradu događaja.
        socket.disconnect(true);
        next(new Error("Provjera korisničke sesije nije uspjela."));
      }
    })();
  });

  const authenticatedUser = socket.data.user as AuthenticatedUser;

  if (!authenticatedUser) {
    socket.disconnect(true);
    return;
  }

  // Rejting se dohvaca iz baze, ne od klijenta.
  void db
    .select({ rating: users.rating })
    .from(users)
    .where(eq(users.id, authenticatedUser.userId))
    .limit(1)
    .then(([row]) => {
      if (!socket.connected) return;
      socket.data.rating = row?.rating ?? 0;
      broadcastAvailablePlayers();
    })
    .catch((error) =>
      console.error("Dohvat rejtinga aktivnog igraca nije uspio:", error),
    );
  broadcastAvailablePlayers();

  const userId = authenticatedUser.userId;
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



  // Ponovna provjera sesije prije obrade svakog događaja
  socket.use((packet, next) => {
    const token = socket.handshake.auth?.token;

    if (typeof token !== "string") {
      socket.disconnect(true);
      return next(new Error("Sesija nije valjana."));
    }

    void getSessionUser(token)
      .then((currentUser) => {
        if (
          !currentUser ||
          currentUser.userId !== authenticatedUser.userId ||
          currentUser.accountId !== authenticatedUser.accountId
        ) {
          socket.disconnect(true);
          return next(new Error("Sesija je istekla ili je opozvana."));
        }

        next();
      })
      .catch(() => {
        socket.disconnect(true);
        next(new Error("Provjera sesije nije uspjela."));
      });
  });

  registerInviteHandlers(io, socket);
  registerRoomHandlers(io, socket, authenticatedUser, {
    socketUsers, pendingRoomOperations, restorePromise,
    cleanupDisconnectedRoomMembership, roomWithIpWarnings, broadcastAvailablePlayers,
  });
  registerChatHandlers(io, socket, authenticatedUser);
  registerGameHandlers(io, socket, authenticatedUser, {
    activeGames, turnTimers, pendingTrickResolutions, pendingDeclarationReveals,
    pendingRoomOperations, stopTurnTimer, syncTurnTimer, getPlayerGameView,
    roomWithIpWarnings, broadcastAvailablePlayers,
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
      if (state && state.phase !== "finished") {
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
});

async function removePlayerFromRoom(socket: Socket): Promise<boolean> {
  return removeRoomMember(socket.id, socket);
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

// Pokretanje servera
const start = async () => {
  try {
    await app.listen({
      port: 3001,
      host: "0.0.0.0",
    });

    console.log("Belot server radi na portu 3001");
  } catch (error) {
    app.log.error(error);
    await pool.end();
    process.exitCode = 1;
  }
};

start();
