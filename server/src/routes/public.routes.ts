import { APP_NAME } from "../brand.js";
import type { FastifyInstance } from "fastify";
import { gamePlayers, games, users } from "../db/schema.js";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { roomManager } from "../rooms/room-manager.js";

const PAGE_SIZE = 25;
const MAX_PLAYERS = 100;
type Period = "monthly" | "all";
type Entry = Pick<typeof users.$inferSelect, "username" | "avatarId" | "wins">;

const zagrebMonth = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit",
});

async function loadRankings(period: Period, month: string): Promise<Entry[]> {
  const identity = { username: users.username, avatarId: users.avatarId };
  if (period === "all") {
    return db.select({ ...identity, wins: users.wins })
      .from(users).where(gt(users.gamesPlayed, 0))
      .orderBy(desc(users.wins), asc(users.username), asc(users.id))
      .limit(MAX_PLAYERS);
  }

  // finished_at je UTC bez vremenske zone. Obje granice računamo po zagrebačkom vremenu.
  const start = sql`${month + "-01"}::timestamp`;
  const wins = sql<number>`count(*) filter (where ${games.winnerTeam} =
    case when ${gamePlayers.seat} in (1, 3) then 1 else 2 end)`.mapWith(Number);
  return db.select({ ...identity, wins })
    .from(games)
    .innerJoin(gamePlayers, eq(gamePlayers.gameId, games.id))
    .innerJoin(users, eq(users.id, gamePlayers.userId))
    .where(and(
      eq(games.status, "finished"),
      sql`${games.finishedAt} >= (${start} at time zone 'Europe/Zagreb' at time zone 'UTC')`,
      sql`${games.finishedAt} < ((${start} + interval '1 month') at time zone 'Europe/Zagreb' at time zone 'UTC')`,
    ))
    .groupBy(users.id, users.username, users.avatarId)
    .orderBy(desc(wins), asc(users.username), asc(users.id))
    .limit(MAX_PLAYERS);
}

export function registerPublicRoutes(app: FastifyInstance, onlineCount: () => number) {
  app.get("/", async () => ({ message: `${APP_NAME} Server radi.` }));

  app.get<{ Querystring: { summary?: string } }>("/rooms/public", async (request) => ({
    success: true,
    ...(request.query.summary === "1" ? {} : { rooms: roomManager.listPublicRooms() }),
    onlineCount: onlineCount(),
    activeGames: roomManager.listActiveGames(),
  }));

  // Najviše dvije liste po procesu. Istodobni zahtjevi dijele isti upit.
  const cache = new Map<Period, { month: string; expires: number; rows: Promise<Entry[]> }>();
  type RankingQuery = { page?: string; period?: string; preview?: string };
  app.get<{ Querystring: RankingQuery }>("/leaderboard", async (request, reply) => {
    const { period = "all", page: rawPage = "0", preview } = request.query;
    const page = Number(rawPage);
    if (period !== "monthly" && period !== "all") {
      return reply.code(400).send({ message: "Neispravno razdoblje." });
    }
    if (!Number.isInteger(page) || page < 0 || page * PAGE_SIZE >= MAX_PLAYERS) {
      return reply.code(400).send({ message: "Neispravna stranica." });
    }

    const now = Date.now();
    const month = period === "monthly" ? zagrebMonth.format(now) : "";
    let entry = cache.get(period);
    if (!entry || entry.expires <= now || entry.month !== month) {
      const rows = loadRankings(period, month);
      entry = { month, expires: now + 15_000, rows };
      cache.set(period, entry);
      rows.catch(() => {
        if (cache.get(period)?.rows === rows) cache.delete(period);
      });
    }
    const rows = await entry.rows;
    const offset = page * PAGE_SIZE;
    const end = offset + (preview === "1" ? 5 : PAGE_SIZE);
    return { players: rows.slice(offset, end), hasMore: rows.length > end };
  });

  app.get("/health", async () => {
    await db.execute(sql`SELECT 1`);
    return { server: "online", database: "connected" };
  });
}
