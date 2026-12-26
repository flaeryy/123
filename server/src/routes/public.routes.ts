import type { FastifyInstance } from "fastify";
import { users } from "../db/schema.js";
import { asc, desc, gt, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { roomManager } from "../rooms/room-manager.js";

export function registerPublicRoutes(app: FastifyInstance, onlineCount: () => number) {
  app.get("/", async () => ({ message: "Belot server radi!" }));

  app.get("/rooms/public", async () => ({
    success: true,
    rooms: roomManager.listPublicRooms(),
    onlineCount: onlineCount(),
    activeGames: roomManager.listActiveGames(),
  }));

  app.get<{ Querystring: { page?: string } }>("/leaderboard", async (request, reply) => {
    const page = Number(request.query.page ?? 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) {
      return reply.code(400).send({ message: "Neispravna stranica." });
    }
    const rows = await db.select({
      username: users.username, avatarId: users.avatarId, wins: users.wins,
    }).from(users).where(gt(users.gamesPlayed, 0))
      .orderBy(desc(users.wins), asc(users.username), asc(users.id))
      .limit(26).offset(page * 25);
    return { players: rows.slice(0, 25), hasMore: rows.length > 25 };
  });

  app.get("/health", async () => {
    await db.execute(sql`SELECT 1`);
    return { server: "online", database: "connected" };
  });
}
