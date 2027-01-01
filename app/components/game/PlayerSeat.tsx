import { useState, useRef, useEffect } from "react";
import SharedIpWarning from "../common/SharedIpWarning";
import type { TablePlayer } from "../../types/belot";

type Props = {
  player: TablePlayer;
  position: string;
  isCurrent: boolean;
  avatarId: number;
  turnDeadline?: number | null;
  turnDuration?: number | null;
  onOpenProfile?: (username: string, anchor: DOMRect) => void;
  onCloseProfile?: () => void;
};

export default function PlayerSeat({
  player,
  position,
  isCurrent,
  avatarId,
  turnDuration,
  turnDeadline,
  onOpenProfile,
  onCloseProfile,
}: Props) {
  const profileHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (profileHoverTimer.current) clearTimeout(profileHoverTimer.current);
    },
    [],
  );
  const [turnNow, setTurnNow] = useState(() => Date.now());
  useEffect(() => {
    if (turnDeadline == null) return;
    const updateTime = () => {
      const now = Date.now();
      setTurnNow(now);
      if (now >= turnDeadline) clearInterval(timer);
    };
    const timer = setInterval(updateTime, 100);
    updateTime();
    return () => clearInterval(timer);
  }, [turnDeadline]);
  const turnFraction =
    turnDeadline != null && turnDuration
      ? Math.max(
          0,
          Math.min(1, (turnDeadline - turnNow) / (turnDuration * 1000)),
        )
      : null;
  const seconds =
    turnDeadline == null
      ? null
      : Math.max(0, Math.ceil((turnDeadline - turnNow) / 1000));
  return (
    <div
      className={`table-player player-${position} ${
        isCurrent ? "active-player" : ""
      }`}
    >
      <div
        className="player-avatar"
        role="button"
        tabIndex={0}
        aria-label={`Profil igrača ${player.username}`}
        onMouseEnter={(event) => {
          const anchor = event.currentTarget.getBoundingClientRect();
          if (profileHoverTimer.current)
            clearTimeout(profileHoverTimer.current);
          profileHoverTimer.current = setTimeout(
            () => onOpenProfile?.(player.username, anchor),
            500,
          );
        }}
        onMouseLeave={() => {
          if (profileHoverTimer.current)
            clearTimeout(profileHoverTimer.current);
          onCloseProfile?.();
        }}
        onClick={(event) => {
          if (profileHoverTimer.current)
            clearTimeout(profileHoverTimer.current);
          onOpenProfile?.(
            player.username,
            event.currentTarget.getBoundingClientRect(),
          );
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpenProfile?.(
              player.username,
              event.currentTarget.getBoundingClientRect(),
            );
          }
        }}
        style={
          isCurrent && turnFraction !== null
            ? {
                borderColor: "transparent",
                background: `linear-gradient(#181c20, #181c20) padding-box, conic-gradient(#ffcf54 ${turnFraction * 360}deg, #173a2d 0deg) border-box`,
                boxShadow: "0 0 14px #fbc94566",
              }
            : undefined
        }
      >
        <img
          src={`/avatars/avatar-${String(avatarId).padStart(2, "0")}.png`}
          alt={player.username}
          className="man"
          onError={(event) => {
            const image = event.currentTarget;
            if (!image.src.endsWith("/avatars/avatar-01.png"))
              image.src = "/avatars/avatar-01.png";
          }}
        />
      </div>
      <SharedIpWarning visible={player.sameIpWarning} />
      {player.isDealer && (
        <span className="match-dealer" title="Djelitelj" aria-label="Djelitelj">
          D
        </span>
      )}
      <div className="player-info">
        <span className="profile-name-button" style={{ cursor: "default" }}>
          <strong>{player.username}</strong>
        </span>
        {isCurrent && (
          <span className="match-turn">
            Na potezu{seconds !== null && <b>{seconds} s</b>}
          </span>
        )}
      </div>
    </div>
  );
}
