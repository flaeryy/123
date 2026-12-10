type Props = { roomInvite: { roomCode: string; hostName: string }; onDecline: () => void; onAccept: () => void };

export default function RoomInviteNotice({ roomInvite, onDecline, onAccept }: Props) {
  return (
          <div
            className="room-invite-notice"
            role="dialog"
            aria-label="Pozivnica u sobu"
            aria-live="polite"
          >
            <div className="room-invite-banner">
              <span className="room-invite-cards" aria-hidden="true">
                ♣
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
              <p>Želiš li se pridružiti i zaigrati Belot?</p>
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
