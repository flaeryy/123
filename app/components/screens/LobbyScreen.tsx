import { useState } from "react";
import "../lobby/Dashboard.css";
import type { User, Room, RoomInvite, ActiveGame } from "../../types/belot";
import Lobby from "../lobby/Lobby";
import LobbyHeader from "../lobby/LobbyHeader";
import RoomInviteNotice from "../lobby/RoomInviteNotice";

type RoomSettings = {
  quickPlay: () => void;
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
  joinRoom: (code?: string, onError?: (message: string) => void) => void;
};

type Props = {
  onPractice?: () => void;
  onlineCount: number | null;
  roomSettings: RoomSettings;
  user: User;
  roomInvite: RoomInvite | null;
  respondToInvite: (accepted: boolean) => void;
  avatarRevision: number;
  socketConnected: boolean;
  loading: boolean;
  handleLogout: () => Promise<void>;
  setProfileTarget: (value: { userId?: number; username?: string; anchor?: DOMRect } | null) => void;
  error: string;
  message: string;
  publicRooms: Room[];
  activeGames: ActiveGame[];
  currentRoom: Room | null;
};

export default function LobbyScreen({
  onPractice,
  onlineCount,
  roomSettings,
  user,
  roomInvite,
  respondToInvite,
  avatarRevision,
  socketConnected,
  loading,
  handleLogout,
  setProfileTarget,
  error,
  message,
  publicRooms,
  activeGames,
  currentRoom,
}: Props) {
  const [rankingOpen, setRankingOpen] = useState(false);
  const { isPublic, minRating, roomCode, setIsPublic, setMinRating, setRoomCode, createRoom, joinRoom } = roomSettings;
  return (
      <main className="lobby-dashboard club">
        {roomInvite && <RoomInviteNotice roomInvite={roomInvite} onDecline={() => respondToInvite(false)} onAccept={() => respondToInvite(true)} />}

        <LobbyHeader
          onlineCount={onlineCount}
          invite={roomInvite}
          openRanking={() => setRankingOpen(true)}
          avatarRevision={avatarRevision}
          username={user.username}
          socketConnected={socketConnected}
          loading={loading}
          onLogout={handleLogout}
          onOpenProfile={() => setProfileTarget({ userId: user.id })}
        />

        <div className="lobby-dashboard-content">
          <div className="lobby-welcome">
            <div>
              <h1>Pronađi svoju partiju</h1>
              <p>
                Pridruži se slobodnoj sobi ili kreiraj novu i zaigraj belot.
              </p>
            </div>

            {onPractice && socketConnected && (
              <button type="button" disabled={loading} className="practice-launch" onClick={onPractice}>
                Trening s 3 bota
              </button>
            )}
            {!socketConnected && <div
              className={`lobby-connection ${
                socketConnected ? "is-online" : "is-offline"
              }`}
            >
              <span className="lobby-connection-dot" />
              Povezivanje...
            </div>}
          </div>

          {error && (
            <div className="message error" role="alert">
              {error}
            </div>
          )}

          {message && (
            <div key={message} className="message success" role="status">
              {message}
            </div>
          )}

          <Lobby
            onQuickPlay={roomSettings.quickPlay}
            username={user.username}
            rankingOpen={rankingOpen}
            setRankingOpen={setRankingOpen}
            publicRooms={publicRooms}
            activeGames={activeGames}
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
        </div>
      </main>
  );
}
