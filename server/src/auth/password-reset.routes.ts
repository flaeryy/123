import type { FastifyInstance } from "fastify";
import { AuthError } from "./auth-service.js";
import { requestPasswordReset, resetPassword } from "./password-reset.service.js";

export function registerPasswordResetRoutes(app: FastifyInstance) {
  const limits = new Map<string, { count: number; expires: number }>();
  const windowMs = 15 * 60_000;
  let nextCleanup = 0;
  function allow(key: string, max: number) {
    const now = Date.now();
    if (now >= nextCleanup) {
      for (const [k, v] of limits) if (v.expires <= now) limits.delete(k);
      nextCleanup = now + 60_000;
    }
    let entry = limits.get(key);
    if (!entry || entry.expires <= now) {
      if (!entry && limits.size >= 10_000) return false;
      entry = { count: 0, expires: now + windowMs };
      limits.set(key, entry);
    }
    return ++entry.count <= max;
  }
  app.post<{ Body: { email?: unknown } }>("/auth/forgot-password", async (request, reply) => {
    if (!allow("forgot:" + request.ip, 5)) return reply.code(429).send({ success: false, message: "Previše zahtjeva. Pokušaj kasnije." });
    try {
      if (typeof request.body?.email !== "string") throw new AuthError(400, "Unesi e-mail adresu.");
      return await requestPasswordReset(request.body.email);
    } catch (error) {
      if (error instanceof AuthError) return reply.code(error.statusCode).send({ success: false, message: error.message });
      request.log.error("Greška pri zahtjevu za resetiranje lozinke.");
      return reply.code(503).send({ success: false, message: "Pokušaj ponovno kasnije." });
    }
  });
  app.post<{ Body: { token?: unknown; password?: unknown } }>("/auth/reset-password", async (request, reply) => {
    if (!allow("reset:" + request.ip, 10)) return reply.code(429).send({ success: false, message: "Previše pokušaja. Pokušaj kasnije." });
    try {
      const { token, password } = request.body ?? {};
      if (typeof token !== "string" || typeof password !== "string") throw new AuthError(400, "Nedostaju obavezni podaci.");
      return await resetPassword(token, password);
    } catch (error) {
      if (error instanceof AuthError) return reply.code(error.statusCode).send({ success: false, message: error.message });
      request.log.error("Greška pri resetiranju lozinke.");
      return reply.code(500).send({ success: false, message: "Promjena lozinke nije uspjela." });
    }
  });
}
