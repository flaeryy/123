import { useCallback, useState } from "react";

export type ProfileTarget = {
  userId?: number;
  username?: string;
  anchor?: DOMRect;
};

export function usePlayerProfile() {
  const [profileTarget, setProfileTarget] = useState<ProfileTarget | null>(null);
  const [avatarRevision, setAvatarRevision] = useState(0);

  const openProfile = useCallback((userId: number, anchor?: DOMRect) => {
    setProfileTarget({ userId, anchor });
  }, []);

  const closeProfile = useCallback(() => setProfileTarget(null), []);

  const refreshAvatar = useCallback(() => {
    setAvatarRevision((current) => current + 1);
  }, []);

  return {
    profileTarget,
    setProfileTarget,
    avatarRevision,
    openProfile,
    closeProfile,
    refreshAvatar,
  };
}
