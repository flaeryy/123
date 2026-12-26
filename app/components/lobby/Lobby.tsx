"use client";

import { useEffect, useState } from "react";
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
  onCreateRoom: (settings: { turnDuration: 15 | 30 | 45; gameType: "prolaz" | "dosta"; targetScore: 201 | 501 | 701 | 1001 }) => void;
  onJoinRoom: (code?: string) => void;
  onOpenProfile?: (userId: number, anchor?: DOMRect) => void;
  onCloseProfile?: () => void;
};

type ActivePanel = "create" | "join" | null;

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
  const [filters, setFilters] = useState(false);
  const [kind, setKind] = useState("");
  const [score, setScore] = useState("");
  const [lastSeat, setLastSeat] = useState(false);
  const visible = publicRooms.filter(room =>
    (!kind || room.gameType === kind) && (!score || room.targetScore === Number(score)) &&
    (!lastSeat || room.players.length === 3));
  const [turnDuration, setTurnDuration] = useState<15 | 30 | 45>(30);
  const [gameType, setGameType] = useState<"prolaz" | "dosta">("prolaz");
  const [targetScore, setTargetScore] = useState<201 | 501 | 701 | 1001>(1001);

  const closePanel = () => setActivePanel(null);

  useEffect(() => {
    if (!activePanel) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActivePanel(null);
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
          Unesi šifru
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
            className="lobby-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lobby-modal-title"
          >
            <div className="lobby-modal-header">
              <div>
                <h2 id="lobby-modal-title">
                  {activePanel === "create" ? "Kreiraj sobu" : "Ulazak u sobu"}
                </h2>

                <p>
                  {activePanel === "create"
                    ? "Odaberi postavke nove partije."
                    : "Unesi šifru privatne sobe."}
                </p>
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
                    onCreateRoom({ turnDuration, gameType, targetScore });
                  }
                }}
              >
                <div className="lobby-field">
                  <label htmlFor="lobby-room-type">Vrsta sobe</label>

                  <select
                    id="lobby-room-type"
                    value={isPublic ? "public" : "private"}
                    onChange={(event) =>
                      onPublicChange(event.target.value === "public")
                    }
                  >
                    <option value="public">Javna soba</option>
                    <option value="private">Privatna soba</option>
                  </select>

                  <small>
                    {isPublic
                      ? "Soba je vidljiva ostalim igračima."
                      : "Igrači ulaze pomoću koda sobe."}
                  </small>
                </div>

                <div className="lobby-field">
                  <label htmlFor="lobby-min-rating">Minimalni rejting</label>

                  <select
                    id="lobby-min-rating"
                    value={minRating}
                    onChange={(event) => onMinRatingChange(event.target.value)}
                  >
                    {Array.from({ length: 10 }, (_, index) => (
                      <option key={index + 1} value={index + 1}>
                        {index + 1}
                      </option>
                    ))}
                  </select>

                  <small>Igrači moraju imati barem odabrani rejting.</small>
                </div>

                <div className="lobby-game-settings" aria-label="Postavke igre">
                  <h3>Postavke igre</h3>
                  <div className="lobby-game-settings-grid">
                    <div className="lobby-field">
                      <label htmlFor="lobby-turn-duration">Trajanje poteza (sek)</label>
                      <select
                        id="lobby-turn-duration"
                        value={turnDuration}
                        onChange={(event) => setTurnDuration(Number(event.target.value) as 15 | 30 | 45)}
                      >
                        <option value={15}>15 sekundi</option>
                        <option value={30}>30 sekundi</option>
                        <option value={45}>45 sekundi</option>
                      </select>
                    </div>

                    <div className="lobby-field">
                      <label htmlFor="lobby-game-type">Tip igre</label>
                      <select
                        id="lobby-game-type"
                        value={gameType}
                        onChange={(event) => setGameType(event.target.value as "prolaz" | "dosta")}
                      >
                        <option value="prolaz">Prolaz</option>
                        <option value="dosta">Dosta</option>
                      </select>
                    </div>

                    <div className="lobby-field">
                      <label htmlFor="lobby-target-score">Igra se do</label>
                      <select
                        id="lobby-target-score"
                        value={targetScore}
                        onChange={(event) => setTargetScore(Number(event.target.value) as 201 | 501 | 701 | 1001)}
                      >
                        <option value={1001}>1001 bod</option>
                        <option value={701}>701 bod</option>
                        <option value={501}>501 bod</option>
                         <option value={201}>201 bod (test)</option>
                      </select>
                    </div>
                  </div>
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
                    disabled={loading || !socketConnected}
                  >
                    {loading ? "Kreiranje..." : "Kreiraj sobu"}
                  </button>
                </div>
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
                    onJoinRoom();
                  }
                }}
              >
                <div className="lobby-field">
                  <label htmlFor="lobby-room-code">Šifra sobe</label>

                  <input
                    id="lobby-room-code"
                    className="lobby-code-input"
                    value={roomCode}
                    onChange={(event) =>
                      onRoomCodeChange(event.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="1234"
                    maxLength={4}
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    autoComplete="off"
                    autoFocus
                  />

                  <small>
                    Unesi šifru od 6 znakova koji ti je poslao domaćin.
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
          <span>{visible.length}</span>
          <button className="club-filters" aria-expanded={filters} onClick={() => setFilters(!filters)}>
            <Icon name="filter" />Filtri{(kind || score || lastSeat) && " •"}
          </button>
        </div>

        {filters && <div className="filter-fields">
          <select aria-label="Tip igre" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">Sve igre</option><option value="prolaz">Prolaz</option><option value="dosta">Dosta</option>
          </select>
          <select aria-label="Bodovi" value={score} onChange={e => setScore(e.target.value)}>
            <option value="">Svi ciljevi</option>
            {[201,501,701,1001].map(n => <option key={n} value={n}>Do {n}</option>)}
          </select>
          <label><input type="checkbox" checked={lastSeat} onChange={e => setLastSeat(e.target.checked)} /> Još 1 igrač</label>
        </div>}
        <div className="lobby-available-content">
          {visible.length === 0 ? (
            <div className="empty-room-list">
              <strong>Nema slobodnih soba</strong>
              <p>{publicRooms.length ? "Promijeni filtre za više rezultata." : "Odaberi Brzu igru ili kreiraj sobu za prijatelje."}</p>
            </div>
          ) : (
            <div className="public-room-list">
              {visible.map((room) => (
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
