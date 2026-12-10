
import type { FastifyInstance } from "fastify";
import { registerPasswordResetRoutes } from "./password-reset.routes.js";

import {
  AuthError,
  registerUser,
  checkRegistrationEmail,
  verifyEmail,
  loginUser,
  loginWithGoogle,
  logoutUser,
} from "./auth-service.js";

type RegisterBody = {
  username: string;
  email: string;
  password: string;
  avatarId?: number;
};

type LoginBody = {
  email: string;
  password: string;
};

type GoogleLoginBody = {
  credential: string;
};

type VerifyQuery = {
  token: string;
};

// Registracija svih ruta za autentifikaciju
export function registerAuthRoutes(app: FastifyInstance) {
  registerPasswordResetRoutes(app);

  // Ograničenje provjera po IP adresi, uz ograničenu memoriju.
  const emailChecks = new Map<string, { count: number; expiresAt: number }>();
  const checkWindowMs = 60_000;
  const maxChecks = 5;
  let nextCleanup = 0;

  app.post<{ Body: { email: string } }>("/auth/check-email", async (request, reply) => {
    const now = Date.now();
    if (now >= nextCleanup) {
      for (const [ip, entry] of emailChecks) {
        if (entry.expiresAt <= now) emailChecks.delete(ip);
      }
      nextCleanup = now + checkWindowMs;
    }
    const ip = request.ip;
    let entry = emailChecks.get(ip);
    if (!entry || entry.expiresAt <= now) {
      if (!entry && emailChecks.size >= 10_000) {
        return reply.code(503).send({ success: false, message: "Pokušaj ponovno za minutu." });
      }
      entry = { count: 0, expiresAt: now + checkWindowMs };
      emailChecks.set(ip, entry);
    }
    if (entry.count >= maxChecks) {
      return reply.header("Retry-After", String(Math.ceil((entry.expiresAt - now) / 1000)))
        .code(429).send({ success: false, message: "Previše pokušaja. Pokušaj ponovno za minutu." });
    }
    entry.count += 1;

    try {
      const email = request.body?.email;
      if (typeof email !== "string") {
        throw new AuthError(400, "Unesi e-mail adresu.");
      }
      return reply.send(await checkRegistrationEmail(email));
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({ success: false, message: error.message });
      }
      request.log.error(error);
      return reply.code(500).send({ success: false, message: "Provjera e-maila nije uspjela." });
    }
  });

  // Registracija novog korisnika
  app.post<{ Body: RegisterBody }>("/auth/register", async (request, reply) => {
    try {
      const { username, email, password } = request.body ?? {};

      if (
        typeof username !== "string" ||
        typeof email !== "string" ||
        typeof password !== "string"
      ) {
        return reply.code(400).send({
          success: false,
          message: "Nedostaju obavezni podaci.",
        });
      }

      const result = await registerUser(username, email, password, request.body.avatarId);
      return reply.code(201).send(result);

    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({
          success: false,
          message: error.message,
        });
      }

      request.log.error(error);

      return reply.code(500).send({
        success: false,
        message: "Došlo je do greške pri registraciji.",
      });
    }
  });

  // Potvrda e-mail adrese
  app.get<{ Querystring: VerifyQuery }>(
    "/auth/verify-email",
    async (request, reply) => {
      try {
        const result = await verifyEmail(request.query.token);
        return reply.send(result);

      } catch (error) {
        if (error instanceof AuthError) {
          return reply.code(error.statusCode).send({
            success: false,
            message: error.message,
          });
        }

        request.log.error(error);

        return reply.code(500).send({
          success: false,
          message: "Greška pri potvrdi e-maila.",
        });
      }
    },
  );

  // Prijava korisnika
  app.post<{ Body: LoginBody }>("/auth/login", async (request, reply) => {
    try {
      const { email, password } = request.body ?? {};

      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        password.length === 0
      ) {
        return reply.code(400).send({
          success: false,
          message: "Unesi e-mail i lozinku.",
        });
      }

      const result = await loginUser(email, password);
      return reply.send(result);

    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({
          success: false,
          message: error.message,
        });
      }

      request.log.error(error);

      return reply.code(500).send({
        success: false,
        message: "Greška pri prijavi.",
      });
    }
  });

  app.post<{ Body: GoogleLoginBody }>("/auth/google", async (request, reply) => {
    try {
      const { credential } = request.body ?? {};

      if (typeof credential !== "string" || credential.length === 0) {
        return reply.code(400).send({
          success: false,
          message: "Google vjerodajnica nedostaje.",
        });
      }

      return reply.send(await loginWithGoogle(credential));
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({
          success: false,
          message: error.message,
        });
      }

      request.log.error(error);

      return reply.code(500).send({
        success: false,
        message: "Greška pri prijavi putem Googlea.",
      });
    }
  });

  // Odjava korisnika
  app.post("/auth/logout", async (request, reply) => {
    try {
      const authorization = request.headers.authorization;

      const sessionToken =
        authorization?.startsWith("Bearer ")
          ? authorization.slice(7)
          : "";

      const result = await logoutUser(sessionToken);
      return reply.send(result);

    } catch (error) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({
          success: false,
          message: error.message,
        });
      }

      request.log.error(error);

      return reply.code(500).send({
        success: false,
        message: "Greška pri odjavi.",
      });
    }
  });
}
