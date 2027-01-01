"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Room , ActiveGame } from "../../types/belot";
import Icon from "./Icon";
import Rankings from "./Rankings";
import RoomCard from "./RoomCard";
import ActiveGames from "./ActiveGames";
import "./Lobby.css";

type LobbyProps = {
  onQuickPlay: () => void;
  username: string;
  rankingOpen: boolean;
  setRankingOpen: (open: boolean) => void;
  publicRooms: Room[];
  activeGames: ActiveGame[];
  loading: boolean;
  socketConnected: boolean;
  currentRoomExists: boolean;
  isPublic: boolean;
  minRating: string;
  roomCode: string;
  onPublicChange: (value: boolean) => void;
  onMinRatingChange: (value: string) => void;
  onRoomCodeChange: (value: string) => void;
  onCreateRoom: (
    settings: Pick<Room, "turnDuration" | "gameType" | "targetScore">,
    onError?: (message: string) => void,
  ) => void;
  onJoinRoom: (code?: string, onError?: (message: string) => void) => void;
  onOpenProfile?: (userId: number, anchor?: DOMRect) => void;
  onCloseProfile?: () => void;
};

type ActivePanel = "create" | "join" | null;

function RoomChoice({ name, checked, onChange, children }: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className="room-choice">
      <input type="radio" name={name} checked={checked} onChange={onChange} />
      <span>{children}</span>
    </label>
  );
}

export default function Lobby({
  onQuickPlay, username, rankingOpen, setRankingOpen,
  publicRooms,
  activeGames,
  loading,
  socketConnected,
  currentRoomExists,
  isPublic,
  minRating,
  roomCode,
  onPublicChange,
  onMinRatingChange,
  onRoomCodeChange,
  onCreateRoom,
  onJoinRoom,
}: LobbyProps) {
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [turnDuration, setTurnDuration] = useState<15 | 30 | 45>(30);
  const [gameType, setGameType] = useState<"prolaz" | "dosta">("prolaz");
  const [targetScore, setTargetScore] = useState<201 | 501 | 701 | 1001>(1001);

  const [panelError, setPanelError] = useState("");
  const panelAttempt = useRef(0);

  function beginPanelRequest() {
    setPanelError("");
    const attempt = ++panelAttempt.current;
    return (message: string) => {
      if (attempt === panelAttempt.current) setPanelError(message);
    };
  }

  function closePanel() {
    panelAttempt.current++;
    setPanelError("");
    setActivePanel(null);
  }

  useEffect(() => {
    if (!activePanel) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closePanel();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [activePanel]);

  return (
    <div className="lobby-workspace lobby-new-layout">
      {/* GLAVNE AKCIJE */}
      <div className="lobby-main-actions">
        <button
          type="button"
          className="lobby-create-button"
          onClick={() => setActivePanel("create")}
          disabled={loading || currentRoomExists}
        >
          <Icon name="plus" />
          Kreiraj sobu
        </button>

        <button className="club-quick" type="button" onClick={onQuickPlay}
          title="Uđi u najpopunjeniju dostupnu javnu sobu ili otvori novu"
          disabled={loading || currentRoomExists || !socketConnected}>
          <Icon name="bolt" />Brza igra
        </button>
        <button
          type="button"
          className="lobby-code-button"
          onClick={() => setActivePanel("join")}
          disabled={loading || currentRoomExists}
        >
          <Icon name="key" />
          Kod sobe
        </button>
      </div>

      {/* POPUP */}
      {activePanel && (
        <div
          className="lobby-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closePanel();
            }
          }}
        >
          <section
            className={activePanel === "create" ? "lobby-modal lobby-create-modal" : "lobby-modal"}
            role="dialog"
            aria-modal="true"
            aria-labelledby="lobby-modal-title"
          >
            <div className="lobby-modal-header">
              <div>
                <h2 id="lobby-modal-title">
                  {activePanel === "create" ? "Kreiraj sobu" : "Ulazak u sobu"}
                </h2>

                {activePanel === "join" && <p>Unesi šifru privatne sobe.</p>}
              </div>

              <button
                type="button"
                className="lobby-modal-close"
                onClick={closePanel}
                aria-label="Zatvori"
              >
                ×
              </button>
            </div>

            {activePanel === "create" ? (
              <form
                className="lobby-modal-body"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!loading && socketConnected) {
                    onCreateRoom({ turnDuration, gameType, targetScore }, beginPanelRequest());
                  }
                }}
              >
                <fieldset className="room-options">
                  <legend>Vrsta sobe</legend>
                  <RoomChoice name="visibility" checked={isPublic} onChange={() => onPublicChange(true)}>
                    <Icon name="globe" /> Javna
                  </RoomChoice>
                  <RoomChoice name="visibility" checked={!isPublic} onChange={() => onPublicChange(false)}>
                    <Icon name="lock" /> Privatna
                  </RoomChoice>
                </fieldset>

                <div className="lobby-field">
                  <label htmlFor="lobby-min-rating">Minimalni rejting</label>
                  <div className="room-rating">
                    <Icon name="star" />
                    <select
                      id="lobby-min-rating"
                      value={minRating}
                      onChange={(event) => onMinRatingChange(event.target.value)}
                    >
                      {Array.from({ length: 10 }, (_, index) => (
                        <option key={index + 1} value={index + 1}>{index + 1}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <fieldset className="room-options">
                  <legend><Icon name="timer" /> Trajanje poteza</legend>
                  {([15, 30, 45] as const).map((seconds) => (
                    <RoomChoice
                      key={seconds}
                      name="duration"
                      checked={turnDuration === seconds}
                      onChange={() => setTurnDuration(seconds)}
                    >
                      {seconds} s
                    </RoomChoice>
                  ))}
                </fieldset>

                <fieldset className="room-options">
                  <legend>Tip igre</legend>
                  <RoomChoice name="gameType" checked={gameType === "prolaz"} onChange={() => setGameType("prolaz")}>
                    Prolaz
                  </RoomChoice>
                  <RoomChoice name="gameType" checked={gameType === "dosta"} onChange={() => setGameType("dosta")}>
                    Dosta
                  </RoomChoice>
                </fieldset>

                <fieldset className="room-options">
                  <legend><Icon name="cup" /> Igra se do</legend>
                  {([201, 501, 701, 1001] as const).map((score) => (
                    <RoomChoice
                      key={score}
                      name="targetScore"
                      checked={targetScore === score}
                      onChange={() => setTargetScore(score)}
                    >
                      {score === 201 ? "201 (test)" : score}
                    </RoomChoice>
                  ))}
                </fieldset>

                {panelError && (
                  <div className="lobby-create-error" role="alert">{panelError}</div>
                )}
                <button
                  type="submit"
                  className="lobby-modal-confirm"
                  disabled={loading || !socketConnected}
                >
                  {loading ? "Kreiranje..." : "Kreiraj sobu"}
                </button>
              </form>
            ) : (
              <form
                className="lobby-modal-body"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (
                    /^\d{4}$/.test(roomCode.trim()) &&
                    !loading &&
                    socketConnected
                  ) {
                    onJoinRoom(roomCode, beginPanelRequest());
                  }
                }}
              >
                <div className="lobby-field">
                  <label htmlFor="lobby-room-code">Šifra sobe</label>

                  <input
                    id="lobby-room-code"
                    className="lobby-code-input"
                    value={roomCode}
                    aria-invalid={!!panelError}
                    aria-describedby="lobby-code-feedback"
                    onChange={(event) => {
                      panelAttempt.current++;
                      setPanelError("");
                      onRoomCodeChange(event.target.value.replace(/\D/g, "").slice(0, 4));
                    }}
                    placeholder="1234"
                    maxLength={4}
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    autoComplete="off"
                    autoFocus
                  />

                  <small id="lobby-code-feedback" role={panelError ? "alert" : undefined}>
                    {panelError || "Unesi četveroznamenkastu šifru koju ti je poslao domaćin."}
                  </small>
                </div>

                <div className="lobby-modal-footer">
                  <button
                    type="button"
                    className="lobby-modal-cancel"
                    onClick={closePanel}
                  >
                    Odustani
                  </button>

                  <button
                    type="submit"
                    className="lobby-modal-confirm"
                    disabled={
                      loading ||
                      !socketConnected ||
                      !/^\d{4}$/.test(roomCode.trim())
                    }
                  >
                    Uđi u sobu
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}

      {/* POPIS SOBA */}
      <div className="belot-room-columns">
      <section className="lobby-available-section">
        <div className="lobby-available-heading">
          <h2>Slobodne sobe</h2>
          <span>{publicRooms.length}</span>
        </div>

        <div className="lobby-available-content">
          {publicRooms.length === 0 ? (
            <div className="empty-room-list">
              <strong>Nema slobodnih soba</strong>
              <p>Odaberi Brzu igru ili kreiraj sobu za prijatelje.</p>
            </div>
          ) : (
            <div className="public-room-list">
              {publicRooms.map((room) => (
                <RoomCard
                  key={room.isPublic ? room.code : room.players.find(p => p.isHost)?.userId}
                  room={room}
                  loading={loading}
                  disabled={currentRoomExists}
                  onJoin={onJoinRoom}
                  onPrivateJoin={() => setActivePanel("join")}
                />
              ))}
            </div>
          )}
        </div>
      </section>
      <aside className="club-side">
        <ActiveGames games={activeGames} />
        <Rankings username={username} open={rankingOpen} setOpen={setRankingOpen} />
      </aside>
      </div>
    </div>
  );
}
