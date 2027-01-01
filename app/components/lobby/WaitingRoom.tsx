"use client";

import { APP_NAME } from "../../../server/src/brand";
import LeaveButton from "../game/GameDialogs/LeaveButton";
import SoundToggle from "../common/SoundToggle";
import type { Room } from "../../types/belot";
import "./WaitingRoom.css";
import SharedIpWarning from "../common/SharedIpWarning";
import { useEffect, useMemo, useRef, useState } from "react";

const aces = [
  "/cards/hearts/heart-ace.png",
  "/cards/leaf/leaf-ace.png",
  "/cards/acorn/acorn-ace.png",
  "/cards/bell/bell-ace.png",
];

function avatar(id = 1) {
  return `/avatars/avatar-${String(id).padStart(2, "0")}.png`;
}

function Cards({ images }: { images: string[] }) {
  return (
    <span className="wr-aces" aria-hidden="true">
      {images.map((src) => (
        <img key={src} src={src} alt="" draggable={false} />
      ))}
    </span>
  );
}

const paths = {
  star: "M12 2l3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1Z",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  cup: "M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v6m-5 0h10",
  group: "M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21a8 7 0 0 1 16 0M17 4q6 4 0 8m2 3q3 1 3 6",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
  leave: "M10 3H3v18h7m-1-9h13m-5-5 5 5-5 5",
  crown: "M2 5l5 5 5-7 5 7 5-5-3 12H5zM6 21h12",
  check: "M4 12l5 5L20 6",
  edit: "M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4",
  flag: "M5 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0",
};

function Rating({ value }: { value?: number }) {
  return (
    <span className="wr-rating">
      <Glyph name="star" />
      Rejting <strong>{value ?? "—"}</strong>
    </span>
  );
}

function Glyph({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export type AvailablePlayer = { userId: number; username: string; rating?: number };

type RoomSettings = Pick<Room, "isPublic" | "minRating" | "turnDuration" | "gameType" | "targetScore">;
type WaitingRoomProps = {
  onUpdateSettings: (settings: RoomSettings, done: (success: boolean) => void) => void;
  room: Room;
  userId: number;
  availablePlayers: AvailablePlayer[];
  pendingInviteIds: number[];
  onInvitePlayer: (userId: number) => void;
  onOpenProfile?: (userId: number, anchor?: DOMRect) => void;
  onCloseProfile?: () => void;
  loading: boolean;
  socketConnected: boolean;
  error?: string;
  notice?: string;
  messages: Array<{
    id: number;
    roomCode: string;
    userId: number | null;
    username: string;
    message: string;
    createdAt: string | Date;
  }>;
  chatInput: string;
  onChatInputChange: (value: string) => void;
  onSendChat: () => void;
  onStart: () => void;
  onSetReady: (ready: boolean) => void;
  onLeave: () => void;
  onKickPlayer: (playerSocketId: string) => void;
  onSwapPlayers: (firstSeat: number, secondSeat: number) => void;
};

export default function WaitingRoom({
  room,
  userId,
  availablePlayers,
  pendingInviteIds,
  onInvitePlayer,
  onUpdateSettings,
  onOpenProfile,
  onCloseProfile,
  loading,
  socketConnected,
  error,
  notice,
  messages,
  chatInput,
  onChatInputChange,
  onSendChat,
  onStart,
  onSetReady,
  onLeave,
  onKickPlayer,
  onSwapPlayers,
}: WaitingRoomProps) {
  const profileTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function closePlayerProfile() {
    if (profileTimer.current) clearTimeout(profileTimer.current);
    profileTimer.current = null;
    onCloseProfile?.();
  }
  function hoverPlayerProfile(userId: number, anchor: DOMRect) {
    if (profileTimer.current) clearTimeout(profileTimer.current);
    profileTimer.current = setTimeout(() => onOpenProfile?.(userId, anchor), 500);
  }
  useEffect(
    () => () => {
      if (profileTimer.current) clearTimeout(profileTimer.current);
    },
    [],
  );
  const me = room.players.find((player) => player.userId === userId);
  const [copyStatus, setCopyStatus] = useState("");
  useEffect(() => {
    if (!copyStatus) return;
    const timer = setTimeout(() => setCopyStatus(""), 3000);
    return () => clearTimeout(timer);
  }, [copyStatus]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopyStatus("Kopirano");
    } catch {
      setCopyStatus("Označi kod i kopiraj ga ručno.");
    }
  }

  const isHost = me?.isHost === true;
  const removeDialog = useRef<HTMLDialogElement>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const removeTarget = isHost
    ? room.players.find((player) => player.id === removeId && !player.isHost)
    : undefined;

  useEffect(() => {
    const dialog = removeDialog.current;
    if (removeTarget && !dialog?.open) dialog?.showModal();
    if (!removeTarget && dialog?.open) dialog.close();
  }, [removeTarget]);

  const myReady = me?.isReady === true;
  const evenSeat = me?.seat === 2 || me?.seat === 4;
  const teams = [
    { name: "MI", seats: evenSeat ? [1, 3] : [0, 2], cards: aces.slice(0, 2) },
    { name: "VI", seats: evenSeat ? [0, 2] : [1, 3], cards: aces.slice(2) },
  ];
  const readyCount = room.players.filter((player) => player.isReady).length;
  const allReady = room.players.length === room.maxPlayers && readyCount === room.maxPlayers;

  const [settingsDraft, setSettingsDraft] = useState<RoomSettings | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
  const [playerSearch, setPlayerSearch] = useState("");
  const visiblePlayers = useMemo(
    () =>
      availablePlayers.filter(
        (player) =>
          player.userId !== userId &&
          !room.players.some((member) => member.userId === player.userId) &&
          player.username.toLocaleLowerCase("hr").includes(playerSearch.toLocaleLowerCase("hr")),
      ),
    [availablePlayers, playerSearch, room.players, userId],
  );

  function handleSeatClick(seat: number) {
    if (!isHost || loading) return;

    const player = room.players.find((player) => player.seat === seat + 1);

    if (!player) return;

    if (selectedSeat === null) {
      setSelectedSeat(seat);
      return;
    }

    if (selectedSeat === seat) {
      setSelectedSeat(null);
      return;
    }

    const firstPlayer = room.players.find((player) => player.seat === selectedSeat + 1);

    if (!firstPlayer) {
      setSelectedSeat(null);
      return;
    }

    onSwapPlayers(selectedSeat, seat);
    setSelectedSeat(null);
  }
  return (
    <main className="waiting-room-screen">
      <header className="waiting-room-topbar">
        <div className="waiting-room-brand">
          <Cards images={aces} /> {APP_NAME}
        </div>
        <div className="waiting-room-topbar-meta">
          <SoundToggle />
          {!socketConnected && <span role="status">Povezivanje…</span>}
          {me && (
            <button
              className="wr-user"
              type="button"
              onClick={(e) => onOpenProfile?.(userId, e.currentTarget.getBoundingClientRect())}
            >
              <img src={avatar(me.avatarId)} alt="" /> <strong>{me.username}</strong>
            </button>
          )}
        </div>
      </header>

      <div className="waiting-room-layout">
        {error && (
          <div className="message error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="message success" role="status">
            {notice}
          </div>
        )}

        <div className="waiting-room-title-row">
          <div>
            <span className="waiting-room-eyebrow">{room.isPublic ? "Javna soba" : "Privatna soba"}</span>
            <h1>Čekaonica</h1>
          </div>
          <div className="wr-code">
            Kod sobe <strong>{room.code}</strong>
            <button type="button" onClick={copyCode} aria-label="Kopiraj kod sobe">
              <Glyph name="copy" />
            </button>
            <span role="status">{copyStatus}</span>
          </div>
          <LeaveButton className="waiting-room-leave" question="Napustiti sobu?" onConfirm={onLeave} disabled={loading}>
            <Glyph name="leave" /> Napusti sobu
          </LeaveButton>
        </div>
        <section className={isHost && settingsDraft ? "waiting-room-settings" : "waiting-room-settings wr-summary"} aria-label="Postavke partije">
          {isHost && settingsDraft ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                onUpdateSettings(settingsDraft, (success) => {
                  if (success) setSettingsDraft(null);
                });
              }}
            >
              <label>
                Vrsta sobe
                <select
                  value={String(settingsDraft.isPublic)}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, isPublic: e.target.value === "true" })
                  }
                >
                  <option value="true">Javna</option>
                  <option value="false">Privatna</option>
                </select>
              </label>
              <label>
                Minimalni rejting
                <select
                  value={settingsDraft.minRating}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, minRating: Number(e.target.value) })}
                >
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Trajanje poteza
                <select
                  value={settingsDraft.turnDuration}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      turnDuration: Number(e.target.value) as Room["turnDuration"],
                    })
                  }
                >
                  {[15, 30, 45].map((n) => (
                    <option key={n} value={n}>
                      {n} sekundi
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tip igre
                <select
                  value={settingsDraft.gameType}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, gameType: e.target.value as Room["gameType"] })
                  }
                >
                  <option value="prolaz">Prolaz</option>
                  <option value="dosta">Dosta</option>
                </select>
              </label>
              <label>
                Igra se do
                <select
                  value={settingsDraft.targetScore}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      targetScore: Number(e.target.value) as Room["targetScore"],
                    })
                  }
                >
                  {[201, 501, 701, 1001].map((n) => (
                    <option key={n} value={n}>
                      {n} bod
                    </option>
                  ))}
                </select>
              </label>
              <div className="waiting-settings-actions">
                <button type="button" disabled={loading} onClick={() => setSettingsDraft(null)}>
                  Odustani
                </button>
                <button type="submit" disabled={loading || !socketConnected}>
                  Spremi
                </button>
              </div>
            </form>
          ) : (
            <div className="wr-rules">
              <span>
                <Glyph name="star" />
                Min. rejting {room.minRating}
              </span>
              <span>
                <Glyph name="clock" />
                {room.turnDuration} s po potezu
              </span>
              <span>
                <Glyph name="flag" />
                {room.gameType === "dosta" ? "Dosta" : "Prolaz"}
              </span>
              <span>
                <Glyph name="cup" />
                Do {room.targetScore}
              </span>
              {isHost && (
                <button
                  type="button"
                  disabled={loading || !socketConnected}
                  onClick={() =>
                    setSettingsDraft({
                      isPublic: room.isPublic,
                      minRating: room.minRating,
                      turnDuration: room.turnDuration,
                      gameType: room.gameType,
                      targetScore: room.targetScore,
                    })
                  }
                >
                  <Glyph name="edit" /> Uredi
                </button>
              )}
            </div>
          )}
        </section>
        <section className="waiting-room-players-panel">
          <h2>
            Igrači za stolom{" "}
            <span>
              {room.players.length}/{room.maxPlayers}
            </span>
          </h2>
          {isHost && room.players.length > 1 && (
            <p className="waiting-room-host-hint">
              {selectedSeat === null
                ? "Odaberi dva igrača za zamjenu mjesta."
                : "Odaberi drugog igrača za zamjenu."}
            </p>
          )}
          <div className="waiting-room-teams">
            {teams.map((team) => (
              <div className="waiting-team" key={team.name}>
                <div className="waiting-team-heading">
                  <Glyph name="group" /> {team.name}
                  <Cards images={team.cards} />
                </div>
                <div className="waiting-team-players">
                  {team.seats.map((seat) => {
                    const player = room.players.find((player) => player.seat === seat + 1);

                    return (
                      <div
                        key={seat}
                        data-self={player?.userId === userId || undefined}
                        data-ready={player?.isReady || undefined}
                        className={`waiting-player-card ${
                          player ? "occupied" : "open"
                        } ${selectedSeat === seat ? "selected" : ""} ${isHost && player ? "selectable" : ""}`}
                        onClick={() => handleSeatClick(seat)}
                      >
                        {player ? (
                          <>
                            {isHost && (
                              <button
                                type="button"
                                className="wr-seat"
                                disabled={loading}
                                aria-label={`Odaberi za zamjenu: ${player.username}`}
                                aria-pressed={selectedSeat === seat}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSeatClick(seat);
                                }}
                              />
                            )}
                            <div className="waiting-avatar-with-warning">
                              <div
                                className="waiting-player-avatar"
                                onMouseEnter={(event) =>
                                  hoverPlayerProfile(
                                    player.userId,
                                    event.currentTarget.getBoundingClientRect(),
                                  )
                                }
                                onMouseLeave={closePlayerProfile}
                              >
                                <img
                                  src={avatar(player.avatarId)}
                                  alt={`Avatar ${player.username}`}
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    objectFit: "cover",
                                    borderRadius: "inherit",
                                  }}
                                />
                              </div>

                              {player.isHost && (
                                <span className="wr-crown" title="Domaćin" role="img" aria-label="Domaćin">
                                  <Glyph name="crown" />
                                </span>
                              )}
                              <SharedIpWarning visible={player.sameIpWarning} />
                            </div>

                            <div className="waiting-player-info">
                              <button
                                type="button"
                                className="profile-name-button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onOpenProfile?.(player.userId, event.currentTarget.getBoundingClientRect());
                                }}
                              >
                                <strong>{player.username}</strong>
                              </button>
                              <span className="wr-rating-row">
                                {player.userId === userId && <b>Ti</b>}
                                <Rating value={player.rating} />
                              </span>
                              <span className={`waiting-ready-status ${player.isReady ? "is-ready" : ""}`}>
                                <Glyph name={player.isReady ? "check" : "clock"} />
                                {player.isReady ? "Spreman" : "Nije spreman"}
                              </span>
                            </div>

                            {isHost && !player.isHost && (
                              <button
                                className="waiting-player-remove"
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  closePlayerProfile();
                                  setRemoveId(player.id);
                                }}
                                disabled={loading || !socketConnected}
                                aria-haspopup="dialog"
                                title={`Ukloni igrača ${player.username}`}
                                aria-label={`Ukloni igrača ${player.username}`}
                              >
                                ×
                              </button>
                            )}
                          </>
                        ) : (
                          <div className="waiting-player-info">
                            <strong>Slobodno mjesto</strong>
                            <span>Čeka se igrač</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="waiting-room-start-row">
            <p className="waiting-room-wait-message" aria-live="polite">
              Spremni igrači: {readyCount}/{room.maxPlayers}
              {allReady && !isHost ? " · Čeka se domaćin." : ""}
              <span className="wr-progress" aria-hidden="true">
                {Array.from({ length: room.maxPlayers }, (_, i) => (
                  <i key={i} className={i < readyCount ? "filled" : ""} />
                ))}
              </span>
            </p>
            <button
              type="button"
              className={`waiting-ready-button ${myReady ? "is-ready" : ""}`}
              onClick={() => onSetReady(!myReady)}
              disabled={loading || !socketConnected || settingsDraft !== null}
              aria-pressed={myReady}
              title={myReady ? "Poništi spremnost" : "Potvrdi spremnost"}
            >
              <Glyph name="check" /> {myReady ? "Spreman" : "Spreman sam"}
            </button>
            {isHost && allReady && (
              <button
                type="button"
                className="primary-button waiting-room-start"
                onClick={onStart}
                disabled={loading || !socketConnected || settingsDraft !== null}
              >
                {loading ? "Pričekaj..." : "Pokreni partiju"}
              </button>
            )}
          </div>
        </section>
        <aside className="waiting-invite-panel" aria-label="Aktivni igrači">
          <h2>
            Aktivni igrači <span>{visiblePlayers.length}</span>
          </h2>
          <input
            className="waiting-invite-search"
            type="search"
            placeholder="Pretraži igrače..."
            aria-label="Pretraži aktivne igrače"
            value={playerSearch}
            onChange={(event) => setPlayerSearch(event.target.value)}
          />
          <div className="waiting-invite-list">
            {visiblePlayers.length === 0 ? (
              <p className="waiting-invite-empty">Nema slobodnih igrača za prikaz.</p>
            ) : (
              visiblePlayers.map((player) => (
                <div className="waiting-invite-player" key={player.userId}>
                  <span className="waiting-invite-avatar" aria-hidden="true" />
                  <div className="waiting-invite-player-info">
                    <button
                      type="button"
                      className="profile-name-button"
                      onMouseEnter={(event) =>
                        hoverPlayerProfile(player.userId, event.currentTarget.getBoundingClientRect())
                      }
                      onMouseLeave={closePlayerProfile}
                      onClick={(event) =>
                        onOpenProfile?.(player.userId, event.currentTarget.getBoundingClientRect())
                      }
                    >
                      <strong>{player.username}</strong>
                    </button>
                    <Rating value={player.rating} />
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      className="waiting-invite-button"
                      disabled={
                        loading ||
                        !socketConnected ||
                        room.players.length >= room.maxPlayers ||
                        pendingInviteIds.includes(player.userId)
                      }
                      onClick={() => onInvitePlayer(player.userId)}
                    >
                      {pendingInviteIds.includes(player.userId) ? "Pozvan ✓" : "+ Pozovi"}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
      <dialog
        ref={removeDialog}
        className="wr-remove-dialog"
        aria-labelledby="wr-remove-title"
        aria-describedby="wr-remove-description"
        onClose={() => setRemoveId(null)}
      >
        {removeTarget && (
          <>
            <img src={avatar(removeTarget.avatarId)} width={60} height={60} alt="" />
            <h2 id="wr-remove-title">Ukloniti igrača?</h2>
            <p id="wr-remove-description">
              Igrač <strong>{removeTarget.username}</strong> napustit će sobu.
            </p>
            <div className="wr-remove-actions">
              <button type="button" onClick={() => removeDialog.current?.close()}>
                Odustani
              </button>
              <button
                type="button"
                className="wr-remove-confirm"
                disabled={loading || !socketConnected}
                onClick={() => {
                  removeDialog.current?.close();
                  onKickPlayer(removeTarget.id);
                }}
              >
                Ukloni
              </button>
            </div>
          </>
        )}
      </dialog>
    </main>
  );
}
