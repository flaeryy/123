import { useEffect, type ReactNode, type RefObject } from "react";
import type { useRouter } from "next/navigation";
import type { Socket } from "socket.io-client";
import type { User, Room, ClientGameState } from "../../types/belot";
import type { BelotCard, BelotSuit } from "../game/GameTable";
import type { RoomChatMessage } from "../../hooks/useRoomChat";
import GameTable from "../game/GameTable";

type Chat = {
  chatMessages: RoomChatMessage[];
  chatInput: string;
  setChatInput: (value: string) => void;
  sendChatMessage: () => void;
};

type Props = {
  practicePanel?: ReactNode;
  chat: Chat;
  gameState: ClientGameState;
  turnTimeout: { message: string; own: boolean } | null;
  setTurnTimeout: (value: { message: string; own: boolean } | null) => void;
  setCurrentRoom: (value: Room | null) => void;
  setGameState: (value: ClientGameState | null) => void;
  setGameStarted: (value: boolean) => void;
  clearChat: () => void;
  router: ReturnType<typeof useRouter>;
  gameNotice: { message: string } | null;
  showGameNotice: (message: string) => void;
  setGameNotice: (value: { message: string } | null) => void;
  setProfileTarget: (value: { userId?: number; username?: string; anchor?: DOMRect } | null) => void;
  trickCollectWinner: number | null;
  socketRef: RefObject<Socket | null>;
  user: User;
  currentRoom: Room | null;
  loading: boolean;
  sendCardToServer: (card: BelotCard) => void;
  pendingBelaCard: BelotCard | null;
  confirmBelaDecision: (announceBela: boolean) => void;
  chooseTrumpOnServer: (suit: BelotSuit) => void;
  passTrumpOnServer: () => void;
  submitDeclarations: (cards: BelotCard[]) => void;
  startNextDeal: () => void;
};

export default function GameScreen({
  practicePanel,
  chat,
  gameState,
  turnTimeout,
  setTurnTimeout,
  setCurrentRoom,
  setGameState,
  setGameStarted,
  clearChat,
  router,
  gameNotice,
  showGameNotice,
  setGameNotice,
  setProfileTarget,
  trickCollectWinner,
  socketRef,
  user,
  currentRoom,
  loading,
  sendCardToServer,
  pendingBelaCard,
  confirmBelaDecision,
  chooseTrumpOnServer,
  passTrumpOnServer,
  submitDeclarations,
  startNextDeal,
}: Props) {
  const roomCode = currentRoom?.code;
  useEffect(() => {
    if (!turnTimeout || turnTimeout.own || !roomCode) return;

    const timer = window.setTimeout(() => {
      setTurnTimeout(null);
      setGameState(null);
      setGameStarted(false);
      router.replace(`/room/${roomCode}`);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [turnTimeout, roomCode, router, setTurnTimeout, setGameState, setGameStarted]);

  const { chatMessages, chatInput, setChatInput, sendChatMessage } = chat;
  return (
      <main className="game-only-page">
        {turnTimeout && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Partija prekinuta"
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 10000,
              background: "rgba(0,0,0,.72)",
              display: "grid",
              placeItems: "center",
              padding: 20,
            }}
          >
            <div
              style={{
                background: "#143b2d",
                color: "#fff",
                border: "1px solid #e7c66b",
                borderRadius: 12,
                padding: 24,
                textAlign: "center",
                maxWidth: 420,
              }}
            >
              <h2 style={{ color: "#f5d477", fontSize: 22, marginBottom: 10 }}>
                Kraj partije
              </h2>
              <p style={{ overflowWrap: "anywhere", marginBottom: 16 }}>
                {turnTimeout.message}
              </p>
              {turnTimeout.own ? (
                <button
                  type="button"
                  onClick={() => {
                    setTurnTimeout(null);
                    setCurrentRoom(null);
                    setGameState(null);
                    setGameStarted(false);
                    clearChat();
                    router.replace("/lobby");
                  }}
                >
                  Povratak u lobby
                </button>
              ) : (
                <p style={{ color: "#c5dcd2" }}>Povratak u sobu…</p>
              )}
            </div>
          </div>
        )}
        <GameTable
          practicePanel={practicePanel}
          turnDeadline={turnTimeout ? null : gameState.turnDeadline}
          turnDuration={gameState.turnDuration}
          gameNotice={gameNotice?.message}
          onNotYourTurn={() => showGameNotice("Niste na redu")}
          onCloseGameNotice={() => setGameNotice(null)}
          onOpenProfile={practicePanel ? undefined : (username, anchor) => setProfileTarget({ username, anchor })}
          onCloseProfile={() => setProfileTarget(null)}
          players={gameState.players.map((player) => ({
            id: player.socketId,
            username: player.username,
            seat: (player.playerNumber - 1) as 0 | 1 | 2 | 3,
            isDealer: player.isDealer,
            sameIpWarning: player.sameIpWarning,
          }))}
          hand={gameState.myHand}
          playedCards={gameState.currentTrick}
          trickCollectWinner={trickCollectWinner}
          currentPlayerId={
            turnTimeout
              ? null
              : (gameState.players.find(
                  (player) =>
                    player.playerNumber ===
                    (gameState.phase === "trump_call"
                      ? gameState.trumpTurnPlayerNumber
                      : gameState.phase === "declarations"
                        ? gameState.declarationTurnPlayerNumber
                        : gameState.phase === "playing"
                          ? gameState.currentPlayerNumber
                          : null),
                )?.socketId ?? null)
          }
          viewerId={socketRef.current?.id ?? ""}
          currentUserId={user.id}
          messages={chatMessages}
          chatInput={chatInput}
          onChatInputChange={setChatInput}
          onSendChat={sendChatMessage}
          trump={gameState.trumpSuit}
          trumpCallerName={
            gameState.players.find(
              (player) =>
                player.playerNumber === gameState.trumpCallerPlayerNumber,
            )?.username
          }
          team1Score={gameState.team1TrickPoints}
          team2Score={gameState.team2TrickPoints}
          phase={gameState.phase}
          roundNumber={gameState.roundNumber}
          team1MatchScore={gameState.team1MatchScore}
          team2MatchScore={gameState.team2MatchScore}
          roundHistory={gameState.roundHistory}
          matchWinnerTeam={gameState.matchWinnerTeam}
          belotDeclaration={gameState.belotDeclaration}
          finalScore={gameState.finalScore}
          team1DeclarationPoints={gameState.team1DeclaredPoints}
          team2DeclarationPoints={gameState.team2DeclaredPoints}
          team1Bela={gameState.team1Bela}
          team2Bela={gameState.team2Bela}
          belaAnnouncedBy={gameState.belaAnnouncedBy}
          activeDeclarations={gameState.activeDeclarations}
          canStartNextDeal={
            !turnTimeout &&
            gameState.phase === "round_finished" &&
            currentRoom?.players.some(
              (player) => player.userId === user.id && player.isHost,
            ) === true
          }
          nextDealLoading={loading}
          declarationTurnPlayerNumber={gameState.declarationTurnPlayerNumber}
          completedDeclarationPlayers={gameState.completedDeclarationPlayers}
          declarationAnnouncements={gameState.declarationAnnouncements}
          canDeclare={
            !turnTimeout &&
            gameState.phase === "declarations" &&
            gameState.players.some(
              (player) =>
                player.socketId === socketRef.current?.id &&
                player.playerNumber === gameState.declarationTurnPlayerNumber,
            )
          }
          canPlay={
            !turnTimeout &&
            gameState.phase === "playing" &&
            gameState.activeDeclarations.length === 0 &&
            gameState.players.some(
              (player) =>
                player.socketId === socketRef.current?.id &&
                player.playerNumber === gameState.currentPlayerNumber,
            )
          }
          canChooseTrump={
            !turnTimeout &&
            gameState.phase === "trump_call" &&
            gameState.activeDeclarations.length === 0 &&
            gameState.players.some(
              (player) =>
                player.socketId === socketRef.current?.id &&
                player.playerNumber === gameState.trumpTurnPlayerNumber,
            )
          }
          trumpTurnPlayerNumber={gameState.trumpTurnPlayerNumber}
          onPlayCard={sendCardToServer}
          belaDecisionOpen={!!pendingBelaCard}
          pendingBelaCard={pendingBelaCard}
          onConfirmBela={confirmBelaDecision}
          onChooseTrump={chooseTrumpOnServer}
          onPassTrump={passTrumpOnServer}
          onSubmitDeclarations={submitDeclarations}
          onStartNextDeal={startNextDeal}
        />
      </main>
  );
}
