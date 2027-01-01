import { APP_NAME } from "../../../server/src/brand";
import { useState } from "react";
import type { RefObject, Dispatch, SetStateAction, FormEvent } from "react";
import type { User, Room, RoomInvite, Mode } from "../../types/belot";
import type { RoomChatMessage } from "../../hooks/useRoomChat";
import type { AvailablePlayer } from "../lobby/WaitingRoom";
import Link from "next/link";
import Script from "next/script";
import Lobby from "../lobby/Lobby";
import WaitingRoom from "../lobby/WaitingRoom";
import RoomInviteNotice from "../lobby/RoomInviteNotice";

type Props = {
  roomInvite: RoomInvite | null;
  respondToInvite: (accepted: boolean) => void;
  GOOGLE_CLIENT_ID: string | undefined;
  user: User | null;
  initializeGoogleButton: () => void;
  socketConnected: boolean;
  error: string;
  message: string;
  currentRoom: Room | null;
  updateRoomSettings: (settings: Pick<Room, "isPublic" | "minRating" | "turnDuration" | "gameType" | "targetScore">, done: (success: boolean) => void) => void;
  setProfileTarget: (value: { userId?: number; username?: string; anchor?: DOMRect } | null) => void;
  availablePlayers: AvailablePlayer[];
  pendingInviteIds: number[];
  invitePlayer: (id: number) => void;
  loading: boolean;
  chatMessages: RoomChatMessage[];
  chatInput: string;
  setChatInput: (value: string) => void;
  sendChatMessage: () => void;
  setPlayerReady: (ready: boolean) => void;
  startGame: () => void;
  leaveRoom: () => void;
  kickRoomPlayer: (id: string) => void;
  swapRoomPlayers: (first: number, second: number) => void;
  pathname: string;
  quickPlay: () => void;
  publicRooms: Room[];
  isPublic: boolean;
  minRating: string;
  roomCode: string;
  setIsPublic: (value: boolean) => void;
  setMinRating: (value: string) => void;
  setRoomCode: (value: string) => void;
  createRoom: (
    settings: Pick<Room, "turnDuration" | "gameType" | "targetScore">,
    onError?: (message: string) => void,
  ) => void;
  joinRoom: (code?: string) => void;
  handleLogout: () => Promise<void>;
  mode: Mode;
  changeMode: (mode: Mode) => void;
  handleSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  username: string;
  setUsername: (value: string) => void;
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  showPassword: boolean;
  setShowPassword: Dispatch<SetStateAction<boolean>>;
  googleButtonRef: RefObject<HTMLDivElement | null>;
};

export default function LegacyScreen({
  roomInvite,
  respondToInvite,
  GOOGLE_CLIENT_ID,
  user,
  initializeGoogleButton,
  socketConnected,
  error,
  message,
  currentRoom,
  updateRoomSettings,
  setProfileTarget,
  availablePlayers,
  pendingInviteIds,
  invitePlayer,
  loading,
  chatMessages,
  chatInput,
  setChatInput,
  sendChatMessage,
  setPlayerReady,
  startGame,
  leaveRoom,
  kickRoomPlayer,
  swapRoomPlayers,
  pathname,
  quickPlay,
  publicRooms,
  isPublic,
  minRating,
  roomCode,
  setIsPublic,
  setMinRating,
  setRoomCode,
  createRoom,
  joinRoom,
  handleLogout,
  mode,
  changeMode,
  handleSubmit,
  username,
  setUsername,
  email,
  setEmail,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  googleButtonRef,
}: Props) {
  const [rankingOpen, setRankingOpen] = useState(false);
  return (
    <main className="page-shell">
      {roomInvite && <RoomInviteNotice roomInvite={roomInvite} onDecline={() => respondToInvite(false)} onAccept={() => respondToInvite(true)} />}

      {GOOGLE_CLIENT_ID && !user && (
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onReady={initializeGoogleButton}
        />
      )}
      <header className="topbar">
        <Link className="brand" href={user ? "/lobby" : "/login"}>
          <span className="brand-mark">♠</span>
          <span>{APP_NAME}</span>
        </Link>
        <span className="topbar-label">HRVATSKI KLASIČNI BELOT</span>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="status-dot" />
            IGRAJ S PRIJATELJIMA
          </div>

          <h1>
            Karte na stol.
            <br />
            <span>Ekipa na okupu.</span>
          </h1>

          <p className="hero-description">
            Okupi četiri igrača, odaberi svoju sobu i pokaži tko najbolje
            poznaje belot.
          </p>

          <div className="suit-decoration" aria-hidden="true">
            <span className="suit-icon suit-spades" />
            <span className="suit-icon suit-hearts" />
            <span className="suit-icon suit-diamonds" />
            <span className="suit-icon suit-clubs" />
          </div>

          <div className="hero-note">
            <span className="note-line" />
            KLASIČNI BELOT · 4 IGRAČA · DVA PARA
          </div>
        </div>

        <div className="auth-panel">
          {user ? (
            <div className="logged-in">
              <div className="panel-symbol">♠</div>
              <div className="panel-kicker">IGRAĆI LOBBY</div>

              <h2>Bok, {user.username}!</h2>

              <div className="user-card">
                <div className="avatar">
                  {user.username.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <strong>{user.username}</strong>
                  <span>{user.email}</span>
                </div>
                <span
                  className={socketConnected ? "online-dot" : "offline-dot"}
                />
              </div>

              <p className="connection-status">
                {socketConnected
                  ? "Povezan s poslužiteljem"
                  : "Povezivanje s poslužiteljem..."}
              </p>

              {error && <div className="message error">{error}</div>}
              {message && <div className="message success">{message}</div>}

              {currentRoom ? (
                <WaitingRoom
                  room={currentRoom}
                  onUpdateSettings={updateRoomSettings}
                  onOpenProfile={(userId, anchor) => setProfileTarget({ userId, anchor })}
                  onCloseProfile={() => setProfileTarget(null)}
                  userId={user.id}
                  availablePlayers={availablePlayers}
                  pendingInviteIds={pendingInviteIds}
                  onInvitePlayer={invitePlayer}
                  loading={loading}
                  socketConnected={socketConnected}
                  error={error}
                  notice={message}
                  messages={chatMessages}
                  chatInput={chatInput}
                  onChatInputChange={setChatInput}
                  onSendChat={sendChatMessage}
                  onSetReady={setPlayerReady}
                  onStart={startGame}
                  onLeave={leaveRoom}
                  onKickPlayer={kickRoomPlayer}
                  onSwapPlayers={swapRoomPlayers}
                />
              ) : pathname.startsWith("/room/") ? (
                <div className="lobby-section">
                  <h3>
                    {loading ? "Soba se učitava..." : "Povezivanje sa sobom..."}
                  </h3>
                </div>
              ) : (
                <Lobby
                  username={user.username}
                  onQuickPlay={quickPlay}
                  rankingOpen={rankingOpen}
                  setRankingOpen={setRankingOpen}
                  activeGames={[]}
                  publicRooms={publicRooms}
                  onOpenProfile={(userId, anchor) => setProfileTarget({ userId, anchor })}
                  onCloseProfile={() => setProfileTarget(null)}
                  loading={loading}
                  socketConnected={socketConnected}
                  currentRoomExists={!!currentRoom}
                  isPublic={isPublic}
                  minRating={minRating}
                  roomCode={roomCode}
                  onPublicChange={setIsPublic}
                  onMinRatingChange={setMinRating}
                  onRoomCodeChange={setRoomCode}
                  onCreateRoom={createRoom}
                  onJoinRoom={joinRoom}
                />
              )}

              <button
                className="secondary-button"
                onClick={handleLogout}
                disabled={loading}
              >
                Odjavi se
              </button>
            </div>
          ) : (
            <>
              <div className="panel-symbol">♠</div>
              <div className="panel-kicker">TVOJA IGRA POČINJE OVDJE</div>

              <h2>
                {mode === "login" ? "Dobro nam došao." : "Pridruži se igri."}
              </h2>

              <p className="panel-description">
                {mode === "login"
                  ? "Prijavi se i vrati se za stol."
                  : "Izradi račun i zaigraj s prijateljima."}
              </p>

              <div className="auth-tabs">
                <button
                  className={mode === "login" ? "active" : ""}
                  onClick={() => changeMode("login")}
                  type="button"
                >
                  Prijava
                </button>
                <button
                  className={mode === "register" ? "active" : ""}
                  onClick={() => changeMode("register")}
                  type="button"
                >
                  Registracija
                </button>
              </div>

              <form onSubmit={handleSubmit} className="auth-form">
                {mode === "register" && (
                  <label>
                    KORISNIČKO IME
                    <input
                      type="text"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder="Npr. BelotIgrac"
                      minLength={3}
                      maxLength={30}
                      autoComplete="username"
                      required
                    />
                  </label>
                )}

                <label>
                  E-MAIL ADRESA
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="ime@email.com"
                    autoComplete="email"
                    required
                  />
                </label>

                <label>
                  LOZINKA
                  <span className="password-input-wrap">
                    <input
                      className="password-input"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Unesi lozinku"
                      minLength={8}
                      maxLength={128}
                      autoComplete={
                        mode === "login" ? "current-password" : "new-password"
                      }
                      required
                    />
                    <button
                      className="password-visibility-button"
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={
                        showPassword ? "Sakrij lozinku" : "Prikaži lozinku"
                      }
                      aria-pressed={showPassword}
                      title={
                        showPassword ? "Sakrij lozinku" : "Prikaži lozinku"
                      }
                    >
                      {showPassword ? (
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8" />
                          <path d="M9.9 5.2A10.7 10.7 0 0112 5c6.5 0 10 7 10 7a15.7 15.7 0 01-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.8-.8" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </span>
                </label>

                {error && (
                  <div className="message error" role="alert">
                    {error}
                  </div>
                )}

                {message && (
                  <div className="message success" role="status">
                    {message}
                  </div>
                )}

                <button
                  className="primary-button"
                  type="submit"
                  disabled={loading}
                >
                  {loading
                    ? "Molimo pričekaj..."
                    : mode === "login"
                      ? "Prijavi se"
                      : "Izradi račun"}
                  {!loading && <span>→</span>}
                </button>
              </form>

              {GOOGLE_CLIENT_ID && (
                <>
                  <div className="google-auth-divider">
                    <span />
                    <span>ILI NASTAVI S</span>
                    <span />
                  </div>
                  <div className="google-signin-button" ref={googleButtonRef} />
                </>
              )}

              <p className="terms-note">
                {mode === "login"
                  ? "Nemaš račun? Odaberi registraciju iznad."
                  : "Registracijom potvrđuješ da želiš igrati po pravilima belota."}
              </p>
            </>
          )}
        </div>
      </section>

      <footer className="footer">
        <span>{APP_NAME}</span>
        <span>ČETIRI IGRAČA. DVA PARA. JEDNA POBJEDA.</span>
      </footer>
    </main>
  );
}
