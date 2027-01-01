import { APP_NAME } from "./brand.js";
import { registerPractice } from "./bots/practice.js";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { Server } from "socket.io";
import { pool } from "./db/index.js";
import { roomManager } from "./rooms/room-manager.js";
import { registerPublicRoutes } from "./routes/public.routes.js";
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

const localOrigins = ["http://localhost:3000", "http://192.168.100.7:3000"];
const frontendUrl = (process.env.FRONTEND_URL ?? localOrigins[0]).replace(/\/+$/, "");
// Lokalno podrži oba načina pristupa bez proširenja produkcijskog CORS-a.
const allowedOrigins = process.env.NODE_ENV !== "production" && localOrigins.includes(frontendUrl)
  ? localOrigins
  : [frontendUrl];

await app.register(cors, {
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  credentials: true,
});

const io = new Server(app.server, {
  cors: {
    origin: allowedOrigins,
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
const { turnTimers, stopTurnTimer, syncTurnTimer } = createGameTimerService({
  activeGames, pendingTrickResolutions,
  onTimeout: (id) => removeRoomMember(id, io.sockets.sockets.get(id), "timeout"),
  pendingDeclarationReveals, broadcastAvailablePlayers,
});
const getPlayerGameView = createPlayerGameView(turnTimers, flaggedSocketIds);

registerAuthRoutes(app);
registerProfileRoutes(app, updateUsername, (userId, avatarId) => {
  const room = roomManager.getUserRoom(userId);
  const player = room?.players.find((member) => member.userId === userId);
  if (!room || !player) return;
  player.avatarId = avatarId;
  io.to(room.code).emit("room_updated", roomWithIpWarnings(room));
  io.emit("public_rooms_updated", roomManager.listPublicRooms());
});
registerSocketAuth(io);

registerPublicRoutes(app, () => new Set(
  Array.from(io.sockets.sockets.values(), socket => socket.data.user?.userId).filter(Boolean),
).size);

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

  const practiceEnabled = process.env.NODE_ENV !== "production" &&
    (process.env.ENABLE_BOTS ?? "true") === "true";
  registerPractice(socket, practiceEnabled, () => !!roomManager.getUserRoom(userId), broadcastAvailablePlayers);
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

    console.log(`${APP_NAME} Server radi na portu 3001`);
  } catch (error) {
    app.log.error(error);
    await pool.end();
    process.exitCode = 1;
  }
};

start();
