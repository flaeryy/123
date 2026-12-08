"use client";

import {
  useEffect,
  useRef,
  useState,
  useContext,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
//import { io, type Socket } from "socket.io-client";
import { AppShellContext } from "./AppShellContext";
import type { BelotCard } from "./components/game/GameTable";
import WaitingRoom, {
  type AvailablePlayer,
} from "./components/lobby/WaitingRoom";
import { useRoomChat } from "./hooks/useRoomChat";
import { useSocket } from "./hooks/useSocket";
import { useSocketEvents } from "./hooks/useSocketEvents";
import { useAuth } from "./hooks/useAuth";
import { useAuthActions } from "./hooks/useAuthActions";
import { useRestoreSession } from "./hooks/useRestoreSession";
import PlayerProfileModal from "./components/profile/PlayerProfileModal";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

import type { ClientGameState, User, Mode, Room, RoomResponse, ActiveGame } from "./types/belot";
import { useRoomActions } from "./hooks/useRoomActions";
import { useGameActions } from "./hooks/useGameActions";
import { useGoogleAuth } from "./hooks/useGoogleAuth";
import { useGameNotice } from "./hooks/useGameNotice";
import { useShuffleSound } from "./hooks/useShuffleSound";
import HomeScreen from "./components/screens/HomeScreen";
import LobbyScreen from "./components/screens/LobbyScreen";
import GameScreen from "./components/screens/GameScreen";

function HomeContent() {
  const pathname = usePathname();
  const router = useRouter();
  const [authStep, setAuthStep] = useState<1 | 2>(1);
  const [avatarId, setAvatarId] = useState(1);
  const [avatarRevision, setAvatarRevision] = useState(0);
  const [pendingProfile, setPendingProfile] = useState<User | null>(null);
  const [mode, setMode] = useState<Mode>("login");
  const [authReady, setAuthReady] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [, setShowPassword] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [publicRooms, setPublicRooms] = useState<Room[]>([]);
  const [activeGames, setActiveGames] = useState<ActiveGame[]>([]);
  const [availablePlayers, setAvailablePlayers] = useState<AvailablePlayer[]>(
    [],
  );
  const [roomInvite, setRoomInvite] = useState<{
    roomCode: string;
    hostName: string;
  } | null>(null);
  const [pendingInviteIds, setPendingInviteIds] = useState<number[]>([]);
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [roomCode, setRoomCode] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [minRating, setMinRating] = useState("0");
  const [gameStarted, setGameStarted] = useState(false);
  const [initialRoomUserId, setInitialRoomUserId] = useState<number | null>(null);
  const initialRoomReady = !!user && initialRoomUserId === user.id;
  const [turnTimeout, setTurnTimeout] = useState<{
    message: string;
    own: boolean;
  } | null>(null);
  const { gameNotice, setGameNotice, showGameNotice } = useGameNotice(gameStarted);
  // Upravljanje Socket.IO vezom izdvojeno je u zaseban hook.
  const [profileTarget, setProfileTarget] = useState<{
    userId?: number;
    username?: string;
    anchor?: DOMRect;
  } | null>(null);
  const { socketRef, socketConnected } = useSocket(user, API_URL);
  const { logout, restoreSession } = useAuth(API_URL);

  const {
    chatMessages,
    chatInput,
    setChatInput,
    sendChatMessage,
    registerChatListeners,
    clearChat,
  } = useRoomChat(socketRef, setError, user?.id ?? null);
  const [pendingBelaCard, setPendingBelaCard] = useState<BelotCard | null>(
    null,
  );
  const [, setBelaDecisionMade] = useState(false);

  const autoJoinRoomCodeRef = useRef<string | null>(null);

  const [gameState, setGameState] = useState<ClientGameState | null>(null);
  const [trickCollectWinner, setTrickCollectWinner] = useState<number | null>(
    null,
  );

  // Dohvat javnih soba za prijavljene i neprijavljene korisnike.
  useEffect(() => {
    if (pathname !== "/" && pathname !== "/login" && pathname !== "/lobby") return;
    let cancelled = false;
    let fetching = false;

    const fetchPublicRooms = async () => {
      if (fetching || cancelled) return;
      fetching = true;
      try {
        const response = await fetch(`${API_URL}/rooms/public`);

        if (!response.ok) {
          throw new Error("Dohvat soba nije uspio.");
        }

        const data: RoomResponse = await response.json();

        if (!cancelled && data.success) {
          if (data.rooms && pathname !== "/lobby") setPublicRooms(data.rooms);
          setActiveGames(data.activeGames ?? []);
        }
      } catch (error) {
        if (!cancelled) console.error("Greška pri dohvatu javnih soba:", error);
      } finally {
        fetching = false;
      }
    };

    void fetchPublicRooms();

    const interval = window.setInterval(() => {
      void fetchPublicRooms();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [pathname]);

  const { verifyEmail, acceptAuth, submitAuthModal, closeAuthModal, handleLogout, changeMode, updateLocalUsername } = useAuthActions({
    API_URL,
    router,
    pendingProfile,
    username,
    avatarId,
    mode,
    authStep,
    loading,
    email,
    password,
    logout,
    setLoading,
    setError,
    setMessage,
    setMode,
    setPendingProfile,
    setUsername,
    setAuthStep,
    setUser,
    setPassword,
    setShowPassword,
    setCurrentRoom,
    setPublicRooms,
    setGameState,
    setGameStarted,
    user,
  });

  const { googleButtonRef, initializeGoogleButton } = useGoogleAuth({ API_URL, GOOGLE_CLIENT_ID, setLoading, setError, setMessage, acceptAuth });

  useRestoreSession({ restoreSession, setPendingProfile, setUsername, setAuthStep, setUser, setAuthReady, router, verifyEmail });

  useEffect(() => {
    if (
      !user &&
      sessionStorage.getItem("belot_session") &&
      sessionStorage.getItem("belot_user")
    ) {
      return;
    }

    if (pathname === "/") {
      return;
    }
    if (!user) {
      if (pathname !== "/login" && pathname !== "/") {
        router.replace("/login");
      }
      return;
    }

    if (pathname === "/login") {
      router.replace(currentRoom ? `/room/${currentRoom.code}` : "/lobby");
      return;
    }

    if (currentRoom && pathname === "/lobby") {
      router.replace(`/room/${currentRoom.code}`);
      return;
    }

    const roomRouteMatch = pathname.match(/^\/room\/([A-HJ-NP-Z2-9]{6})$/);

    if (
      roomRouteMatch &&
      currentRoom &&
      currentRoom.code !== roomRouteMatch[1]
    ) {
      router.replace(`/room/${currentRoom.code}`);
    }
  }, [pathname, user, currentRoom, router]);

  useEffect(() => {
    if (!pathname.startsWith("/room/")) {
      autoJoinRoomCodeRef.current = null;
    }

    const roomRouteMatch = pathname.match(/^\/room\/([A-HJ-NP-Z2-9]{6})$/);
    const roomCodeFromRoute = roomRouteMatch?.[1];
    const socket = socketRef.current;

    if (
      !roomCodeFromRoute ||
      !user ||
      !socketConnected ||
      !initialRoomReady ||
      !socket ||
      currentRoom ||
      autoJoinRoomCodeRef.current === roomCodeFromRoute
    ) {
      return;
    }

    autoJoinRoomCodeRef.current = roomCodeFromRoute;
    setLoading(true);
    socket.emit(
      "join_room",
      { roomCode: roomCodeFromRoute },
      (response: RoomResponse) => {
        setLoading(false);

        if (!response.success || !response.room) {
          setError(response.message ?? "Ulazak u sobu nije uspio.");
          router.replace("/lobby");
          return;
        }

        setCurrentRoom(response.room);
        setError("");
      },
    );
  }, [pathname, user, socketConnected, initialRoomReady, currentRoom, router]);

  useSocketEvents({
    user,
    socketRef,
    router,
    registerChatListeners,
    clearChat,
    setError,
    setMessage,
    setAvailablePlayers,
    setPublicRooms,
    updateLocalUsername,
    setCurrentRoom,
    setTurnTimeout,
    setGameState,
    setGameStarted,
    autoJoinRoomCodeRef,
    setTrickCollectWinner,
    setRoomInvite,
    setPendingInviteIds,
    setPendingBelaCard,
    setInitialRoomUserId,
  });

  useEffect(() => {
    if (!user) setInitialRoomUserId(null);
  }, [user]);

  useShuffleSound(gameStarted, gameState);

  const { sendCardToServer, confirmBelaDecision, chooseTrumpOnServer, passTrumpOnServer, submitDeclarations, startNextDeal } = useGameActions({ socketRef, gameState, turnTimeout, pendingBelaCard, setPendingBelaCard, setBelaDecisionMade, showGameNotice, setError, setMessage, setLoading });

  useEffect(() => {
    if (pathname === "/login" && authStep === 1 && authReady) initializeGoogleButton();
  }, [pathname, authStep, authReady, mode]);

  const { createRoom, invitePlayer, joinRoom, leaveRoom, kickRoomPlayer, swapRoomPlayers, updateRoomSettings, setPlayerReady, startGame } = useRoomActions({ socketRef, router, currentRoom, roomCode, isPublic, minRating, autoJoinRoomCodeRef, setLoading, setError, setMessage, setCurrentRoom, setGameState, setGameStarted, setRoomCode, setPendingInviteIds, clearChat });

  function respondToInvite(accepted: boolean) {
    if (!roomInvite) return;
    const code = roomInvite.roomCode;
    socketRef.current?.emit("respond_room_invite", { roomCode: code, accepted });
    setRoomInvite(null);
    if (accepted) joinRoom(code);
  }

  // Jedan popup profila koristimo u lobbyju, cekaonici i tijekom igre.
  function withProfile(content: ReactNode) {
    return (
      <>
        {content}
        {profileTarget && user && (
          <PlayerProfileModal
            userId={profileTarget.userId}
            username={profileTarget.username}
            anchor={profileTarget.anchor}
            myUserId={user.id}
            canEditUsername={!currentRoom && !gameStarted}
            onUsernameChanged={updateLocalUsername}
            onAvatarChanged={() => setAvatarRevision(current => current + 1)}
            apiUrl={API_URL}
            onClose={() => setProfileTarget(null)}
          />
        )}
      </>
    );
  }

  if (!authReady || (user && !initialRoomReady)) {
    return null;
  }
  if (pathname === "/" || (pathname === "/login" && !user)) {
    return withProfile(
      <HomeScreen
        pathname={pathname}
        router={router}
        user={user}
        socketConnected={socketConnected}
        publicRooms={publicRooms}
        activeGames={activeGames}
        loading={loading}
        currentRoom={currentRoom}
        joinRoom={joinRoom}
        GOOGLE_CLIENT_ID={GOOGLE_CLIENT_ID}
        initializeGoogleButton={initializeGoogleButton}
        mode={mode}
        authStep={authStep}
        pendingProfile={pendingProfile}
        email={email}
        password={password}
        username={username}
        avatarId={avatarId}
        error={error}
        message={message}
        googleButtonRef={googleButtonRef}
        setEmail={setEmail}
        setPassword={setPassword}
        setUsername={setUsername}
        setAvatarId={setAvatarId}
        changeMode={changeMode}
        submitAuthModal={submitAuthModal}
        setAuthStep={setAuthStep}
        closeAuthModal={closeAuthModal}
      />,
    );
  }

  // Playing room update can arrive just before the private game view.
  if (user && currentRoom?.status === "playing" && !gameStarted) return null;

  if (user && currentRoom && !gameStarted) {
    return withProfile(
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
      />,
    );
  }

  if (user && !currentRoom && !gameStarted) {
    return withProfile(
      <LobbyScreen
        user={user}
        roomInvite={roomInvite}
        respondToInvite={respondToInvite}
        avatarRevision={avatarRevision}
        socketConnected={socketConnected}
        loading={loading}
        handleLogout={handleLogout}
        setProfileTarget={setProfileTarget}
        error={error}
        message={message}
        publicRooms={publicRooms}
        activeGames={activeGames}
        currentRoom={currentRoom}
        isPublic={isPublic}
        minRating={minRating}
        roomCode={roomCode}
        setIsPublic={setIsPublic}
        setMinRating={setMinRating}
        setRoomCode={setRoomCode}
        createRoom={createRoom}
        joinRoom={joinRoom}
      />,
    );
  }

  if (user && gameStarted) {
    if (!gameState) {
      return (
        <main className="game-only-page">
          <p>Partija se učitava...</p>
        </main>
      );
    }
    return withProfile(
      <GameScreen
        gameState={gameState}
        turnTimeout={turnTimeout}
        setTurnTimeout={setTurnTimeout}
        setCurrentRoom={setCurrentRoom}
        setGameState={setGameState}
        setGameStarted={setGameStarted}
        clearChat={clearChat}
        router={router}
        gameNotice={gameNotice}
        showGameNotice={showGameNotice}
        setGameNotice={setGameNotice}
        setProfileTarget={setProfileTarget}
        trickCollectWinner={trickCollectWinner}
        socketRef={socketRef}
        user={user}
        chatMessages={chatMessages}
        chatInput={chatInput}
        setChatInput={setChatInput}
        sendChatMessage={sendChatMessage}
        currentRoom={currentRoom}
        loading={loading}
        sendCardToServer={sendCardToServer}
        pendingBelaCard={pendingBelaCard}
        confirmBelaDecision={confirmBelaDecision}
        chooseTrumpOnServer={chooseTrumpOnServer}
        passTrumpOnServer={passTrumpOnServer}
        submitDeclarations={submitDeclarations}
        startNextDeal={startNextDeal}
      />,
    );
  }

  // Zaštićena ruta bez korisnika: pričekaj preusmjeravanje na /login.
  return null;
}

export default function Home() {
  const isPersistentShell = useContext(AppShellContext);

  return isPersistentShell ? <HomeContent /> : null;
}
