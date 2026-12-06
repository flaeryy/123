import { useEffect } from "react";
import type { useRouter } from "next/navigation";
import type { User } from "../types/belot";

type Options = {
  restoreSession: () => User | null;
  setPendingProfile: (value: User | null) => void;
  setUsername: (value: string) => void;
  setAuthStep: (value: 1 | 2) => void;
  setUser: (value: User | null) => void;
  setAuthReady: (value: boolean) => void;
  router: ReturnType<typeof useRouter>;
  verifyEmail: (token: string) => Promise<void>;
};

export function useRestoreSession({ restoreSession, setPendingProfile, setUsername, setAuthStep, setUser, setAuthReady, router, verifyEmail }: Options) {
  useEffect(() => {
    const restoredUser = restoreSession();

    if (restoredUser) {
      if ((restoredUser as User & { needsProfile?: boolean }).needsProfile) {
        setPendingProfile(restoredUser); setUsername(restoredUser.username); setAuthStep(2); router.replace("/login");
      } else setUser(restoredUser);
    }

    setAuthReady(true); // NOVO

    const params = new URLSearchParams(window.location.search);
    const verificationToken = params.get("token");

    if (verificationToken) {
      void verifyEmail(verificationToken);
    }
  }, []);
}
