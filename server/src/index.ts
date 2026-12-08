import Fastify from "fastify";
import cors from "@fastify/cors";
import { Server } from "socket.io";
import { sql } from "drizzle-orm";
import { db, pool } from "./db/index.js";
import { roomManager } from "./rooms/room-manager.js";
import type { GameState } from "./game/game-engine.js";
import { registerAuthRoutes } from "./auth/auth.routes.js";
import { registerProfileRoutes } from "./profile/profile.routes.js";
import { registerSocketAuth, registerSessionGuard, type AuthenticatedUser } from "./sockets/socket-auth.js";
import { registerGameHandlers } from "./sockets/game.handlers.js";
import { registerInviteHandlers } from "./sockets/invite.handlers.js";
import { registerChatHandlers } from "./sockets/chat.handlers.js";
import { registerRoomHandlers } from "./sockets/room.handlers.js";
import { createRoomCleanupService } from "./services/room-cleanup.service.js";
import { createReconnectService } from "./services/reconnect.service.js";
import { createGameTimerService } from "./services/game-timer.service.js";
import { createSocketPresenceService } from "./services/socket-presence.service.js";
import { createPlayerGameView } from "./game/player-game-view.js";

const app = Fastify({
  logger: true,
});

const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:3000";

await app.register(cors, {
  origin: frontendUrl,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  credentials: true,
});

const io = new Server(app.server, {
  cors: {
    origin: frontendUrl,
    methods: ["GET", "POST"],
  },
});

// Zajedničko stanje svih socket handlera.
const activeGames = new Map<string, GameState>();
const pendingTrickResolutions = new Set<string>();
const pendingDeclarationReveals = new Set<string>();
const pendingRoomOperations = new Set<string>();
const { socketUsers, socketIps, flaggedSocketIds, roomWithIpWarnings,
  broadcastAvailablePlayers, registerPresence, updateUsername } = createSocketPresenceService(io);
const { turnTimers, stopTurnTimer, syncTurnTimer } = createGameTimerService(io, {
  activeGames, socketUsers, pendingRoomOperations, pendingTrickResolutions,
  pendingDeclarationReveals, broadcastAvailablePlayers,
});
const getPlayerGameView = createPlayerGameView(turnTimers, flaggedSocketIds);

registerAuthRoutes(app);
registerProfileRoutes(app, updateUsername);
registerSocketAuth(io);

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
    activeGames: roomManager.listActiveGames(),
  };
});
app.get("/health", async () => {
  await db.execute(sql`SELECT 1`);

  return {
    server: "online",
    database: "connected",
  };
});

const { removePlayerFromRoom, removeRoomMember } = createRoomCleanupService(io, {
  activeGames, socketUsers, pendingRoomOperations, stopTurnTimer, roomWithIpWarnings,
});
const { registerConnectionHandlers, cleanupDisconnectedRoomMembership } = createReconnectService(io, {
  activeGames, socketUsers, socketIps, pendingRoomOperations,
  pendingTrickResolutions, pendingDeclarationReveals, roomWithIpWarnings,
  getPlayerGameView, removeRoomMember, removePlayerFromRoom, broadcastAvailablePlayers,
});

// Registracija handlera za autentificiranu socket vezu.
io.on("connection", (socket) => {
  const authenticatedUser = socket.data.user as AuthenticatedUser;

  if (!authenticatedUser) {
    socket.disconnect(true);
    return;
  }
  registerSessionGuard(socket, authenticatedUser);
  registerPresence(socket, authenticatedUser);
  const userId = authenticatedUser.userId;
  const restorePromise = registerConnectionHandlers(socket, userId);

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
});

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
