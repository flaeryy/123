import { APP_NAME } from "../brand.js";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { accounts, passwordResetTokens, sessions } from "../db/schema.js";
import { hashPassword } from "../services/password.js";
import { sendEmail } from "../services/email.js";
import { AuthError } from "./auth-service.js";

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const genericMessage = "Ako postoji odgovarajući račun, poslat ćemo poveznicu za resetiranje lozinke.";

export async function requestPasswordReset(rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AuthError(400, "Unesi ispravnu e-mail adresu.");
  }
  const [account] = await db.select({ id: accounts.id }).from(accounts)
    .where(and(eq(accounts.email, email), isNotNull(accounts.emailVerifiedAt), isNotNull(accounts.passwordHash))).limit(1);
  if (!account) return { success: true, message: genericMessage };
  const token = randomBytes(32).toString("hex");
  const hash = tokenHash(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60_000);
  // Jedan zahtjev po računu u minuti, uključujući paralelne zahtjeve.
  const [saved] = await db.insert(passwordResetTokens)
    .values({ accountId: account.id, tokenHash: hash, expiresAt, createdAt: now })
    .onConflictDoUpdate({
      target: passwordResetTokens.accountId,
      set: { tokenHash: hash, expiresAt, createdAt: now },
      setWhere: sql`${passwordResetTokens.createdAt} <= ${new Date(now.getTime() - 60_000)}`,
    }).returning({ accountId: passwordResetTokens.accountId });
  if (!saved) return { success: true, message: genericMessage };
  // Fragment ne odlazi u HTTP access log ni Referer.
  const url = new URL("/reset-password", process.env.FRONTEND_URL ?? "http://localhost:3000");
  url.hash = token;
  try {
    await sendEmail(email, `${APP_NAME} – resetiranje lozinke`,
      `<h2>Resetiranje lozinke</h2><p><a href="${url.toString()}">Postavi novu lozinku</a></p><p>Poveznica vrijedi 30 minuta. Ako nisi zatražio resetiranje, zanemari ovu poruku.</p>`);
  } catch {
    // Isti odgovor i za nepostojeći račun i za grešku dostave.
    console.error("Slanje e-maila za resetiranje lozinke nije uspjelo.");
  }
  return { success: true, message: genericMessage };
}

export async function resetPassword(token: string, password: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new AuthError(400, "Poveznica nije valjana ili je istekla.");
  if (password.length < 8 || password.length > 128) throw new AuthError(400, "Lozinka mora imati 8–128 znakova.");
  const hash = tokenHash(token);
  const valid = () => and(eq(passwordResetTokens.tokenHash, hash), gt(passwordResetTokens.expiresAt, new Date()));
  const [candidate] = await db.select({ accountId: passwordResetTokens.accountId }).from(passwordResetTokens).where(valid()).limit(1);
  if (!candidate) throw new AuthError(400, "Poveznica nije valjana ili je istekla.");
  const passwordHash = await hashPassword(password);
  await db.transaction(async tx => {
    const [claimed] = await tx.delete(passwordResetTokens).where(valid()).returning({ accountId: passwordResetTokens.accountId });
    if (!claimed) throw new AuthError(400, "Poveznica nije valjana ili je istekla.");
    await tx.update(accounts).set({ passwordHash }).where(eq(accounts.id, claimed.accountId));
    await tx.delete(sessions).where(eq(sessions.accountId, claimed.accountId));
  });
  return { success: true, message: "Lozinka je uspješno promijenjena. Prijavi se novom lozinkom." };
}
