import type { Server, Socket } from "socket.io";
import { getSessionUser } from "../auth/auth-service.js";

export type AuthenticatedUser = NonNullable<
  Awaited<ReturnType<typeof getSessionUser>>
>;
export function registerSocketAuth(io: Server) {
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
}

// Jedna provjera po događaju: valjana sesija i isti korisnički račun.
export function registerSessionGuard(socket: Socket, authenticatedUser: AuthenticatedUser) {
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
}
