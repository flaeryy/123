import type { FormEvent, Dispatch, SetStateAction } from "react";
import type { useRouter } from "next/navigation";
import type { User, Mode, AuthResponse, Room, ClientGameState } from "../types/belot";

type Options = {
  API_URL: string;
  router: ReturnType<typeof useRouter>;
  pendingProfile: User | null;
  username: string;
  avatarId: number;
  mode: Mode;
  authStep: 1 | 2;
  loading: boolean;
  email: string;
  password: string;
  logout: () => Promise<void>;
  setLoading: (value: boolean) => void;
  setError: (value: string) => void;
  setMessage: (value: string) => void;
  setMode: (value: Mode) => void;
  setPendingProfile: (value: User | null) => void;
  setUsername: (value: string) => void;
  setAuthStep: (value: 1 | 2) => void;
  setUser: Dispatch<SetStateAction<User | null>>;
  setPassword: (value: string) => void;
  setShowPassword: (value: boolean) => void;
  setCurrentRoom: (value: Room | null) => void;
  setPublicRooms: (value: Room[]) => void;
  setGameState: (value: ClientGameState | null) => void;
  setGameStarted: (value: boolean) => void;
  user: User | null;
};

export function useAuthActions({
  API_URL,
  router,
  pendingProfile,
  username,
  avatarId,
  mode,
  authStep,
  loading,
  email,
  password,
  logout,
  setLoading,
  setError,
  setMessage,
  setMode,
  setPendingProfile,
  setUsername,
  setAuthStep,
  setUser,
  setPassword,
  setShowPassword,
  setCurrentRoom,
  setPublicRooms,
  setGameState,
  setGameStarted,
  user,
}: Options) {
  async function verifyEmail(token: string) {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/auth/verify-email?token=${encodeURIComponent(token)}`,
      );

      const data = (await response.json()) as AuthResponse;

      if (!response.ok) {
        throw new Error(data.message ?? "Potvrda e-maila nije uspjela.");
      }

      setMode("login");
      setMessage("E-mail je potvrđen. Sada se možeš prijaviti.");
      router.replace("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Došlo je do pogreške.");
    } finally {
      setLoading(false);
    }
  }

  function acceptAuth(nextUser: User, token: string, needsProfile?: boolean) {
    sessionStorage.setItem("belot_session", token);
    sessionStorage.setItem("belot_user", JSON.stringify({ ...nextUser, needsProfile: !!needsProfile }));
    if (needsProfile) {
      setPendingProfile(nextUser); setUsername(nextUser.username); setAuthStep(2);
      router.replace("/login");
    } else {
      setPendingProfile(null); setAuthStep(1); setUser(nextUser); router.replace("/lobby");
    }
  }

  async function submitAuthModal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingProfile) {
      setLoading(true); setError("");
      try {
        const response = await fetch(`${API_URL}/profiles/me/setup`, {
          method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("belot_session")}` },
          body: JSON.stringify({ username, avatarId }),
        });
        const data = await response.json() as AuthResponse;
        if (!response.ok || !data.user) throw new Error(data.message ?? "Spremanje profila nije uspjelo.");
        acceptAuth(data.user, sessionStorage.getItem("belot_session") ?? "");
      } catch (e) { setError(e instanceof Error ? e.message : "Spremanje nije uspjelo."); }
      finally { setLoading(false); }
      return;
    }
    if (mode === "register" && authStep === 1) {
      if (loading) return;
      setLoading(true);
      setError("");
      setMessage("");
      try {
        const response = await fetch(`${API_URL}/auth/check-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = (await response.json()) as AuthResponse;
        if (!response.ok || !data.success) {
          throw new Error(data.message ?? "Provjera e-maila nije uspjela.");
        }
        setAuthStep(2);
      } catch (error) {
        setError(error instanceof Error ? error.message : "Provjera e-maila nije uspjela.");
      } finally {
        setLoading(false);
      }
      return;
    }
    await handleSubmit(event);
  }

  async function closeAuthModal() {
    if (loading) return;
    if (pendingProfile) {
      try { await logout(); } catch { sessionStorage.removeItem("belot_session"); sessionStorage.removeItem("belot_user"); }
      setPendingProfile(null);
    }
    setAuthStep(1); setPassword(""); setError(""); setMessage(""); router.replace("/");
  }


  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";

      const body =
        mode === "login" ? { email, password } : { username, email, password, avatarId };

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = (await response.json()) as AuthResponse;

      if (!response.ok) {
        throw new Error(data.message ?? "Zahtjev nije uspio.");
      }

      if (mode === "register") {
        setMessage(
          data.message ?? "Registracija je uspješna. Provjeri svoj e-mail.",
        );
        setPassword("");
        setMode("login"); setAuthStep(1);
        return;
      }

      if (!data.sessionToken || !data.user) {
        throw new Error("Server nije vratio podatke za prijavu.");
      }

      acceptAuth(data.user, data.sessionToken, data.needsProfile);
      setPassword("");
      setMessage("");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Došlo je do pogreške.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    setLoading(true);
    setError("");

    try {
      await logout();

      setCurrentRoom(null);
      setPublicRooms([]);
      setGameState(null);
      setGameStarted(false);
      setUser(null);
      setMessage("Uspješno si se odjavio.");
      router.replace("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Došlo je do pogreške.");
    } finally {
      setLoading(false);
    }
  }

  function changeMode(nextMode: Mode) {
    setMode(nextMode);
    setAuthStep(1);
    setShowPassword(false);
    setError("");
    setMessage("");
    setPassword("");
  }

  function updateLocalUsername(nextUsername: string) {
    if (!user || typeof nextUsername !== "string") return;
    const nextUser = { ...user, username: nextUsername };
    sessionStorage.setItem("belot_user", JSON.stringify(nextUser));
    setUser(current => current && current.id === user.id && current.username !== nextUsername ? { ...current, username: nextUsername } : current);
  }

  return { verifyEmail, acceptAuth, submitAuthModal, closeAuthModal, handleSubmit, handleLogout, changeMode, updateLocalUsername };
}
