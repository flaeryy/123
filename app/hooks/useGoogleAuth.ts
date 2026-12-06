import { useRef } from "react";
import type { AuthResponse, User } from "../types/belot";
import type {} from "../types/google";

type Options = { API_URL: string; GOOGLE_CLIENT_ID: string | undefined; setLoading: (value: boolean) => void; setError: (value: string) => void; setMessage: (value: string) => void; acceptAuth: (user: User, token: string, needsProfile?: boolean) => void };

export function useGoogleAuth({ API_URL, GOOGLE_CLIENT_ID, setLoading, setError, setMessage, acceptAuth }: Options) {
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleInitializedRef = useRef(false);
  async function loginWithGoogle(credential: string) {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      const data = (await response.json()) as AuthResponse;

      if (!response.ok || !data.sessionToken || !data.user) {
        throw new Error(data.message ?? "Prijava putem Googlea nije uspjela.");
      }

      acceptAuth(data.user, data.sessionToken, data.needsProfile);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Prijava putem Googlea nije uspjela.",
      );
    } finally {
      setLoading(false);
    }
  }

  function initializeGoogleButton() {
    const googleIdentity = window.google?.accounts.id;

    if (!GOOGLE_CLIENT_ID || !googleIdentity || !googleButtonRef.current) {
      return;
    }

    if (!googleInitializedRef.current) {
      googleIdentity.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (response.credential) {
            void loginWithGoogle(response.credential);
          }
        },
      });
      googleInitializedRef.current = true;
    }

    googleButtonRef.current.replaceChildren();
    googleIdentity.renderButton(googleButtonRef.current, {
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      width: 320,
      locale: "hr",
    });
  }
  return { googleButtonRef, initializeGoogleButton };
}
