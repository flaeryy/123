"use client";

import "./RoomCard.css";
import type { Player, Room } from "../../types/belot";

function PlayerAvatar({ player }: { player: Player | undefined }) {
  const avatarId = player?.avatarId;
  return typeof avatarId === "number" && Number.isInteger(avatarId) && avatarId >= 1 && avatarId <= 12 ? (
    <img src={`/avatars/avatar-${String(avatarId).padStart(2, "0")}.png`} alt="" loading="lazy" decoding="async" />
  ) : (
    <span>{player?.username.charAt(0).toUpperCase() ?? "?"}</span>
  );
}

type RoomCardProps = {
  room: Room;
  loading: boolean;
  disabled: boolean;
  onJoin: (code: string) => void;
  onPrivateJoin: () => void;
};

export default function RoomCard({
  room,
  loading,
  disabled,
  onJoin,
  onPrivateJoin,
}: RoomCardProps) {
  const host = room.players.find((player) => player.isHost);
  const playerCount = room.players.length;
  const isFull = playerCount >= room.maxPlayers;

  return (
    <button
      type="button"
      className={`belot-room-card ${room.isPublic ? "" : "belot-room-card-private"}`}
      onClick={() => {
        if (room.isPublic) onJoin(room.code);
        else onPrivateJoin();
      }}
      disabled={loading || disabled || isFull}
      aria-label={room.isPublic
        ? `Uđi u sobu ${host?.username ?? room.code}, ${playerCount} od ${room.maxPlayers} igrača`
        : `Privatna soba korisnika ${host?.username ?? "Domaćin"}; za ulazak je potrebna šifra sobe`}
    >
      <div className="belot-room-info">
        <div className="belot-room-heading">
          <span className="belot-room-symbol" aria-hidden="true">
            <PlayerAvatar player={host} />
          </span>
          <div className="belot-room-heading-text">
            <strong className="belot-room-name">{host?.username ?? "Domaćin"}</strong>
            <span className="belot-room-description">
              {!room.isPublic && "Privatna soba · "}
              Min. rejting {room.minRating}
            </span>
          </div>
        </div>
        <div className="belot-room-settings" aria-label="Postavke partije">
          <span className="belot-room-setting">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6m-3 0v3"/></svg>
            {room.turnDuration ?? 30} s
          </span>
          <span className="belot-room-setting">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="3" width="13" height="17" rx="3"/><path d="M3 7v12a3 3 0 0 0 3 3h9M12.5 7l3 4-3 4-3-4z"/></svg>
            {room.gameType === "dosta" ? "Dosta" : "Prolaz"}
          </span>
          <span className="belot-room-setting">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>
            Do {room.targetScore ?? 1001}
          </span>
        </div>
      </div>

      <div className="belot-room-right">
        {playerCount === 3 && <span className="last-place">Još 1 igrač</span>}
        <div className="belot-room-seats">
          {Array.from({ length: room.maxPlayers }, (_, index) => (
            <span
              key={index}
              className={`belot-room-seat ${
                index < playerCount ? "occupied" : "empty"
              }`}
              aria-hidden="true"
            >
              {room.players[index] ? <PlayerAvatar player={room.players[index]} /> : <svg
                viewBox="0 0 24 24"
                width="21"
                height="21"
                fill="currentColor"
              >
                <circle cx="12" cy="7" r="4" />
                <path d="M4 21v-2c0-4 3.5-7 8-7s8 3 8 7v2H4z" />
              </svg>}
            </span>
          ))}
        </div>

        <span className="belot-room-player-count">
          {playerCount}/{room.maxPlayers}
        </span>

        <span className="belot-room-enter" aria-hidden="true">
          {room.isPublic ? "›" : <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>}
        </span>
      </div>
    </button>
  );
}
