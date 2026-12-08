import type { ReactNode } from "react";
import type { User } from "../../types/belot";
import type { ProfileTarget } from "../../hooks/usePlayerProfile";
import PlayerProfileModal from "./PlayerProfileModal";

type Props = {
  children: ReactNode;
  target: ProfileTarget | null;
  user: User | null;
  canEditUsername: boolean;
  onUsernameChanged: (username: string) => void;
  onAvatarChanged: (avatarId: number) => void;
  onClose: () => void;
  apiUrl: string;
};

// Zajednički prikaz profila na svim ekranima.
export default function PlayerProfileProvider({
  children,
  target,
  user,
  canEditUsername,
  onUsernameChanged,
  onAvatarChanged,
  onClose,
  apiUrl,
}: Props) {
  return (
    <>
      {children}
      {target && user && (
        <PlayerProfileModal
          userId={target.userId}
          username={target.username}
          anchor={target.anchor}
          myUserId={user.id}
          canEditUsername={canEditUsername}
          onUsernameChanged={onUsernameChanged}
          onAvatarChanged={onAvatarChanged}
          apiUrl={apiUrl}
          onClose={onClose}
        />
      )}
    </>
  );
}
