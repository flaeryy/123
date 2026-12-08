import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { roomManager } from "../rooms/room-manager.js";

export function registerPublicRoutes(app: FastifyInstance) {
  app.get("/", async () => ({ message: "Belot server radi!" }));

  app.get("/rooms/public", async () => ({
    success: true,
    rooms: roomManager.listPublicRooms(),
    activeGames: roomManager.listActiveGames(),
  }));

  app.get("/health", async () => {
    await db.execute(sql`SELECT 1`);
    return { server: "online", database: "connected" };
  });
}
