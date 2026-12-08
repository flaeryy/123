import { useState } from "react";
import type { User, Mode } from "../types/belot";

export function useAuthState() {
  const [authStep, setAuthStep] = useState<1 | 2>(1);
  const [avatarId, setAvatarId] = useState(1);
  const [pendingProfile, setPendingProfile] = useState<User | null>(null);
  const [mode, setMode] = useState<Mode>("login");
  const [authReady, setAuthReady] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [, setShowPassword] = useState(false);

  const [user, setUser] = useState<User | null>(null);

  return {
    authStep,
    setAuthStep,
    avatarId,
    setAvatarId,
    pendingProfile,
    setPendingProfile,
    mode,
    setMode,
    authReady,
    setAuthReady,
    username,
    setUsername,
    email,
    setEmail,
    password,
    setPassword,
    setShowPassword,
    user,
    setUser,
  };
}
