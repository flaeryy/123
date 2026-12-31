import { useState } from "react";
import Icon from "../lobby/Icon";
import Rankings from "../lobby/Rankings";
import "../lobby/LobbyHeader.css";
import "../lobby/Dashboard.css";
import "./GuestHome.css";
import type { RefObject, FormEvent } from "react";
import type { useRouter } from "next/navigation";
import type { User, Room, Mode, ActiveGame } from "../../types/belot";
import Link from "next/link";
import Script from "next/script";
import SoundToggle from "../common/SoundToggle";
import RoomCard from "../lobby/RoomCard";
import ActiveGames from "../lobby/ActiveGames";
import AuthModal from "../auth/AuthModal";

type AuthForm = {
  mode: Mode;
  authStep: 1 | 2;
  pendingProfile: User | null;
  email: string;
  password: string;
  username: string;
  avatarId: number;
  googleButtonRef: RefObject<HTMLDivElement | null>;
  setEmail: (value: string) => void;
  setPassword: (value: string) => void;
  setUsername: (value: string) => void;
  setAvatarId: (value: number) => void;
  changeMode: (mode: Mode) => void;
  submitAuthModal: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  setAuthStep: (value: 1 | 2) => void;
  closeAuthModal: () => Promise<void>;
};

type Props = {
  onlineCount: number | null;
  authForm: AuthForm;
  pathname: string;
  router: ReturnType<typeof useRouter>;
  user: User | null;
  socketConnected: boolean;
  publicRooms: Room[];
  activeGames: ActiveGame[];
  loading: boolean;
  currentRoom: Room | null;
  joinRoom: (code?: string) => void;
  GOOGLE_CLIENT_ID: string | undefined;
  initializeGoogleButton: () => void;
  error: string;
  message: string;
};

export default function HomeScreen({
  onlineCount,
  authForm,
  pathname,
  router,
  user,
  socketConnected,
  publicRooms,
  activeGames,
  loading,
  currentRoom,
  joinRoom,
  GOOGLE_CLIENT_ID,
  initializeGoogleButton,
  error,
  message,
}: Props) {
  const { mode, authStep, pendingProfile, email, password, username, avatarId, googleButtonRef, setEmail, setPassword, setUsername, setAvatarId, changeMode, submitAuthModal, setAuthStep, closeAuthModal } = authForm;
  const [rankingOpen, setRankingOpen] = useState(false);

  function openAuth(nextMode: Mode) {
    changeMode(nextMode);
    router.push("/login");
  }

  if (!user) {
    return (
      <main className="lobby-dashboard club guest-home">
        <header className="belot-lobby-header">
          <div className="belot-lobby-header-inner">
            <Link href="/" className="belot-header-brand">
              <div className="belot-header-logo" aria-hidden="true">
                <img className="belot-logo-ace ace-heart" src="/cards/hearts/heart-ace.png" alt="" />
                <img className="belot-logo-ace ace-bell" src="/cards/bell/bell-ace.png" alt="" />
                <img className="belot-logo-ace ace-acorn" src="/cards/acorn/acorn-ace.png" alt="" />
                <img className="belot-logo-ace ace-leaf" src="/cards/leaf/leaf-ace.png" alt="" />
              </div>
              <div className="belot-header-brand-text"><strong>BELOT</strong></div>
            </Link>
            <nav className="club-nav" aria-label="Pregled igre">
              <span><i />{onlineCount === null ? "Povezivanje…" : `${onlineCount} online`}</span>
              <button type="button" onClick={() => setRankingOpen(true)}>
                <Icon name="cup" /> Rang-lista
              </button>
            </nav>
            <div className="belot-header-right">
              <SoundToggle />
              <button className="guest-login" onClick={() => openAuth("login")}>Prijavi se</button>
            </div>
          </div>
        </header>

        <div className="lobby-dashboard-content">
          <section className="guest-hero">
            <div className="guest-intro">
              <h1>Zaigraj belot!</h1>
              <p>Pronađi suigrače ili pozovi prijatelje za stol.</p>
            </div>
            <div className="guest-jacks" aria-hidden="true">
              <img src="/cards/hearts/heart-unter.png" alt="" />
              <img src="/cards/leaf/leaf-unter.png" alt="" />
              <img src="/cards/bell/bell-unter.png" alt="" />
              <img src="/cards/acorn/acorn-unter.png" alt="" />
            </div>
            <div className="guest-actions">
              <button className="guest-login" onClick={() => openAuth("login")}>
                <Icon name="login" /> Prijavi se
              </button>
              <button className="guest-register" onClick={() => openAuth("register")}>
                <Icon name="register" /> Registriraj se
              </button>
            </div>
          </section>

          <div className="belot-room-columns">
            <section className="lobby-available-section">
              <div className="lobby-available-heading">
                <h2>Slobodne sobe</h2><span>{publicRooms.length}</span>
              </div>
              {publicRooms.length ? (
                <div className="guest-rooms">
                  {publicRooms.map(room => (
                    <RoomCard key={`${room.code}-${room.players[0]?.id}`}
                      room={room} loading={loading} disabled={false}
                      onJoin={() => openAuth("login")} onPrivateJoin={() => openAuth("login")} />
                  ))}
                </div>
              ) : (
                <div className="guest-empty">
                  <img src="/guest-table.webp" alt="" />
                  <strong>Nema slobodnih soba</strong>
                  <p>Prijavi se i otvori prvu sobu.</p>
                </div>
              )}
            </section>
            <aside className="club-side">
              <ActiveGames games={activeGames} />
              <Rankings username="" open={rankingOpen} setOpen={setRankingOpen} />
            </aside>
          </div>
        </div>
        {pathname === "/login" && <>
          {GOOGLE_CLIENT_ID && <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={initializeGoogleButton}/>}
          <AuthModal mode={mode} step={authStep} pending={!!pendingProfile} email={email} password={password} username={username} avatarId={avatarId} loading={loading} error={error} message={message} googleEnabled={!!GOOGLE_CLIENT_ID} googleRef={googleButtonRef} onEmail={setEmail} onPassword={setPassword} onUsername={setUsername} onAvatar={setAvatarId} onMode={changeMode} onSubmit={submitAuthModal} onBack={()=>setAuthStep(1)} onClose={()=>void closeAuthModal()}/>
        </>}
      </main>
    );
  }

  return (
      <main className="belot-home">
        <header className="belot-home-header">
          <Link href="/" className="belot-home-logo">
            <div className="belot-header-logo" aria-hidden="true">
              <img className="belot-logo-ace ace-heart" src="/cards/hearts/heart-ace.png" alt="" />
              <img className="belot-logo-ace ace-bell" src="/cards/bell/bell-ace.png" alt="" />
              <img className="belot-logo-ace ace-acorn" src="/cards/acorn/acorn-ace.png" alt="" />
              <img className="belot-logo-ace ace-leaf" src="/cards/leaf/leaf-ace.png" alt="" />
            </div>
            <div className="belot-header-brand-text">
              <strong>BELOT</strong>
              <small>Online kartaška igra</small>
            </div>
          </Link>

          <div className="belot-home-header-actions">
            <SoundToggle />
              <Link href="/lobby" className="belot-home-profile-link">
                <span className="belot-home-small-avatar">
                  {user.username.charAt(0).toUpperCase()}
                </span>
                <span>{user.username}</span>
              </Link>
          </div>
        </header>

        <div className="belot-home-content">
            <section className="belot-home-user-card">
              <div className="belot-home-avatar">
                {user.username.charAt(0).toUpperCase()}
              </div>

              <div className="belot-home-user-info">
                <strong>{user.username}</strong>
                <span>Belot igrač</span>
              </div>

              <div className="belot-home-online">
                <span className="belot-home-online-dot" />
                {socketConnected ? "Online" : "Povezivanje..."}
              </div>
            </section>

          <div className="belot-room-columns">
          <section className="belot-home-rooms">
            <div className="belot-home-rooms-header">
              <h2>Lista slobodnih igara</h2>
              {user && <span>{publicRooms.length}</span>}
            </div>

            <div className="belot-home-rooms-content">
              {publicRooms.length === 0 ? (
                <div className="belot-home-rooms-notice">
                  <p>Trenutno nema slobodnih soba.</p>
                </div>
              ) : (
                <div className="belot-home-room-list">
                  {publicRooms.map((room) => (
                    <RoomCard
                      key={`${room.code}-${room.players[0]?.id ?? ""}`}
                      room={room}
                      loading={loading}
                      disabled={!!currentRoom}
                      onJoin={joinRoom}
                      onPrivateJoin={() => router.push("/lobby")}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
          <ActiveGames games={activeGames} />
          </div>

          {user && (
            <Link href="/lobby" className="belot-home-enter">
              Uđi u lobby
            </Link>
          )}
        </div>
      </main>
  );
}
