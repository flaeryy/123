import type { FastifyInstance } from "fastify";
import { and, eq, isNull, lte, or } from "drizzle-orm";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { roomManager, pendingUsernameChanges } from "../rooms/room-manager.js";
import { getSessionUser } from "../auth/auth-service.js";

// Javni profil nikad ne vraca email, token ni druge podatke za prijavu.
const publicFields = {
  id: users.id,
  username: users.username,
  createdAt: users.createdAt,
  rating: users.rating,
  gamesPlayed: users.gamesPlayed,
  wins: users.wins,
  losses: users.losses,
  abandonedGames: users.abandonedGames,
  avatarId: users.avatarId,
  bestWinStreak: users.bestWinStreak,
};

function getBearerToken(header: string | undefined): string {
  return header?.startsWith("Bearer ") ? header.slice(7) : "";
}

export function registerProfileRoutes(app: FastifyInstance, onUsernameChanged?: (userId: number, username: string) => void, onAvatarChanged?: (userId: number, avatarId: number) => void) {
  // Pregled vlastitog ili tudeg profila. Nema povijesti partija.
  app.get<{ Params: { userId: string } }>("/profiles/:userId", async (request, reply) => {
    const userId = Number(request.params.userId);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return reply.code(400).send({ success: false, message: "Neispravan ID igraca." });
    }

    const [profile] = await db.select(publicFields).from(users).where(eq(users.id, userId)).limit(1);
    if (!profile) {
      return reply.code(404).send({ success: false, message: "Igrac nije pronaden." });
    }

    return {
      success: true,
      profile: {
        ...profile,
        winRate: profile.gamesPlayed > 0
          ? Math.round((profile.wins / profile.gamesPlayed) * 1000) / 10
          : 0,
      },
    };
  });

  // Tijekom partije klijent zna korisnicko ime, ali ne mora znati korisnicki ID.
  app.get<{ Params: { username: string } }>("/profiles/by-name/:username", async (request, reply) => {
    const username = request.params.username;
    if (!username || username.length > 30) return reply.code(400).send({ success: false });
    const [profile] = await db.select(publicFields).from(users).where(eq(users.username, username)).limit(1);
    if (!profile) return reply.code(404).send({ success: false, message: "Igrac nije pronaden." });
    return { success: true, profile: { ...profile, winRate: profile.gamesPlayed > 0 ? Math.round(profile.wins / profile.gamesPlayed * 1000) / 10 : 0 } };
  });

  app.patch<{ Body: { username?: string; avatarId?: number } }>("/profiles/me/setup", async (request, reply) => {
    const session = await getSessionUser(getBearerToken(request.headers.authorization));
    if (!session) return reply.code(401).send({ success: false, message: "Potrebna je prijava." });
    if (session.profileComplete) return reply.code(409).send({ success: false, message: "Profil je već dovršen." });
    const username = typeof request.body?.username === "string" ? request.body.username.trim().replace(/ +/g, " ") : undefined;
    const avatarId = request.body?.avatarId;
    if (typeof username !== "string" || !/^[\p{L}\p{N}_ -]{3,30}$/u.test(username) || typeof avatarId !== "number" || !Number.isInteger(avatarId) || avatarId < 1 || avatarId > 12)
      return reply.code(400).send({ success: false, message: "Neispravan nadimak ili avatar." });
    try {
      const [updated] = await db.update(users).set({ username, avatarId, profileComplete: true }).where(eq(users.id, session.userId)).returning({ id: users.id, username: users.username });
      return { success: true, user: { ...updated, email: session.email } };
    } catch (error) {
      request.log.error(error);
      return reply.code(409).send({ success: false, message: "Nadimak nije dostupan." });
    }
  });

  app.patch<{ Body: { username?: string } }>("/profiles/me/username", async (request, reply) => {
    const session = await getSessionUser(getBearerToken(request.headers.authorization));
    if (!session?.profileComplete) return reply.code(401).send({ success: false, message: "Potrebna je prijava." });
    const username = typeof request.body?.username === "string" ? request.body.username.trim().replace(/ +/g, " ") : "";
    if (!/^[\p{L}\p{N}_ -]{3,30}$/u.test(username)) return reply.code(400).send({ success: false, message: "Nadimak mora imati 3–30 znakova: slova, brojeve, razmake, crtice ili podvlake." });
    const id = session.userId;
    if (roomManager.getUserRoom(id) || pendingUsernameChanges.has(id)) return reply.code(409).send({ success: false, message: "Nadimak možeš promijeniti samo izvan sobe." });
    if (username === session.username) return { success: true, username };
    pendingUsernameChanges.add(id);
    try {
      const now = new Date();
      const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const [updated] = await db.update(users).set({ username, usernameChangedAt: now })
        .where(and(eq(users.id, id), or(isNull(users.usernameChangedAt), lte(users.usernameChangedAt, cutoff))))
        .returning({ username: users.username });
      if (!updated) return reply.code(409).send({ success: false, message: "Nadimak možeš promijeniti jednom svakih 30 dana." });
      onUsernameChanged?.(id, updated.username);
      return { success: true, username: updated.username };
    } catch (error) {
      request.log.error(error);
      if ((error as { code?: string; cause?: { code?: string } })?.code === "23505" || (error as { cause?: { code?: string } })?.cause?.code === "23505") return reply.code(409).send({ success: false, message: "Nadimak je već zauzet." });
      return reply.code(500).send({ success: false, message: "Promjena nadimka nije uspjela." });
    } finally { pendingUsernameChanges.delete(id); }
  });

  // Avatar smije mijenjati samo vlasnik valjane sesije.
  app.patch<{ Body: { avatarId?: number } }>("/profiles/me/avatar", async (request, reply) => {
    const session = await getSessionUser(getBearerToken(request.headers.authorization));
    if (!session) {
      return reply.code(401).send({ success: false, message: "Potrebna je prijava." });
    }

    const avatarId = request.body?.avatarId;
    if (!Number.isInteger(avatarId) || avatarId === undefined || avatarId < 1 || avatarId > 12) {
      return reply.code(400).send({ success: false, message: "Avatar mora biti izmedu 1 i 12." });
    }

    const [updated] = await db.update(users).set({ avatarId })
      .where(eq(users.id, session.userId)).returning({ avatarId: users.avatarId });
    if (!updated) {
      return reply.code(404).send({ success: false, message: "Igrac nije pronaden." });
    }

    onAvatarChanged?.(session.userId, updated.avatarId);
    return { success: true, avatarId: updated.avatarId };
  });
}
