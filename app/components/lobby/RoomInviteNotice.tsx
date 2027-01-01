import type { RoomInvite } from "../../types/belot";

type Props = {
  roomInvite: RoomInvite;
  onDecline: () => void;
  onAccept: () => void;
};

export default function RoomInviteNotice({
  roomInvite,
  onDecline,
  onAccept,
}: Props) {
  const id = roomInvite.hostAvatarId;
  return (
    <div
      className="room-invite-notice"
      role="dialog"
      aria-label="Pozivnica u sobu"
      aria-live="polite"
    >
      <div className="room-invite-banner">
        <span className="room-invite-avatar" aria-hidden="true">
          <span>{roomInvite.hostName.charAt(0).toUpperCase()}</span>
          {id && Number.isInteger(id) && id >= 1 && id <= 12 ? (
            <img
              key={id}
              src={`/avatars/avatar-${String(id).padStart(2, "0")}.png`}
              alt=""
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
          ) : null}
        </span>
        <span className="room-invite-label">POZIVNICA ZA PARTIJU</span>
        <button
          className="room-invite-close"
          type="button"
          aria-label="Zatvori pozivnicu"
          onClick={onDecline}
        >
          ×
        </button>
      </div>
      <div className="room-invite-body">
        <strong>{roomInvite.hostName} te poziva u sobu</strong>
        <p>Želiš li se pridružiti i zaigrati belot?</p>
        <div className="room-invite-actions">
          <button
            className="room-invite-decline"
            type="button"
            onClick={onDecline}
          >
            Odbij
          </button>
          <button
            className="room-invite-accept"
            type="button"
            onClick={onAccept}
          >
            Prihvati <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </div>
  );
}
