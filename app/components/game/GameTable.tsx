"use client";

import { useEffect, useState, useRef } from "react";
import { playSound } from "../../hooks/useSound";
import SoundToggle from "../common/SoundToggle";
import HungarianCard from "./HungarianCard";
import GameToast from "./GameToast";
import { GameDialogs } from "./GameDialogs/GameDialogs";
import ChatPanel from "../chat/ChatPanel";
import SharedIpWarning from "../common/SharedIpWarning";
import type { ChatMessage } from "../chat/chat.types";

import type { BelotSuit, BelotRank, BelotCard, TablePlayer, PlayedCard } from "../../types/belot";
export type { BelotSuit, BelotRank, BelotCard, TablePlayer, PlayedCard } from "../../types/belot";

type GameTableProps = {
  gameNotice?: string;
  onNotYourTurn?: () => void;
  onCloseGameNotice?: () => void;
  players: TablePlayer[];
  hand: BelotCard[];
  playedCards: PlayedCard[];
  trickCollectWinner?: number | null;
  currentPlayerId: string | null;
  turnDeadline?: number | null;
  turnDuration?: number | null;
  viewerId: string;
  currentUserId?: number;
  onOpenProfile?: (username: string, anchor: DOMRect) => void;
  onCloseProfile?: () => void;
  messages?: ChatMessage[];
  chatInput?: string;
  onChatInputChange?: (value: string) => void;
  onSendChat?: () => void;
  trump: BelotSuit | null;
  trumpCallerName?: string;
  team1Score: number;
  team2Score: number;
  team1MatchScore?: number;
  team2MatchScore?: number;
  roundHistory?: {
    roundNumber: number;
    team1: number;
    team2: number;
  }[];
  roundNumber?: number;
  matchWinnerTeam?: 1 | 2 | null;
  belotDeclaration?: { playerNumber: 1 | 2 | 3 | 4; suit: BelotSuit };
  team1DeclarationPoints?: number;
  team2DeclarationPoints?: number;
  activeDeclarations?: {
    playerNumber: 1 | 2 | 3 | 4;
    cards: BelotCard[];
    points: number;
  }[];
  finalScore?: {
    team1: number;
    team2: number;
    winningTeam: 1 | 2 | null;
    contractMade?: boolean;
    declarationPoints: number;
  } | null;
  canStartNextDeal?: boolean;
  nextDealLoading?: boolean;
  canPlay?: boolean;
  phase:
    | "dealing"
    | "trump_call"
    | "dealing_remaining"
    | "declarations"
    | "playing"
    | "round_finished"
    | "finished";
  canChooseTrump?: boolean;
  canPassTrump?: boolean;
  canDeclare?: boolean;
  declarationTurnPlayerNumber?: number | null;
  completedDeclarationPlayers?: number[];
  declarationAnnouncements?: { playerNumber: number; points: number[] }[];
  trumpTurnPlayerNumber?: number;
  viewerPlayerNumber?: number;
  belaDecisionOpen?: boolean;
  pendingBelaCard?: BelotCard | null;
  onConfirmBela?: (announce: boolean) => void;
  onPlayCard: (card: BelotCard) => void;
  onChooseTrump?: (suit: BelotSuit) => void;
  onPassTrump?: () => void;
  onSubmitDeclarations?: (cards: BelotCard[]) => void;
  onStartNextDeal?: () => void;
  team1Bela?: number;
  team2Bela?: number;
  belaAnnouncedBy?: 1 | 2 | 3 | 4 | null;
};

const SUITS: Record<
  BelotSuit,
  { symbol: string; name: string; red: boolean; icon: string }
> = {
  hearts: {
    symbol: "♥",
    name: "Herc",
    red: true,
    icon: "/cards/icons/heart-icon.png",
  },
  diamonds: {
    symbol: "♦",
    name: "Karo",
    red: true,
    icon: "/cards/icons/bell-icon.png",
  },
  clubs: {
    symbol: "♣",
    name: "Tref",
    red: false,
    icon: "/cards/icons/acorn-icon.png",
  },
  spades: {
    symbol: "♠",
    name: "Pik",
    red: false,
    icon: "/cards/icons/leaf-icon.png",
  },
};

const SUIT_ORDER: BelotSuit[] = ["hearts", "diamonds", "clubs", "spades"];
const RANK_ORDER: BelotRank[] = ["7", "8", "9", "10", "J", "Q", "K", "A"];

// Kod kombiniranih zvanja prvo prikazi cetverac (npr. J J J J),
// a zatim ostale karte nizova bez ponavljanja iste karte.
function sortDeclarationCards(cards: BelotCard[]): BelotCard[] {
  const rankCounts = new Map<BelotRank, number>();
  for (const card of cards) {
    rankCounts.set(card.rank, (rankCounts.get(card.rank) ?? 0) + 1);
  }
  const fourRanks = [...rankCounts.entries()]
    .filter(([, count]) => count === 4)
    .map(([rank]) => rank)
    .sort((a, b) => RANK_ORDER.indexOf(b) - RANK_ORDER.indexOf(a));

  const fourRankSet = new Set(fourRanks);
  const bySuitAndRank = (a: BelotCard, b: BelotCard) =>
    SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) ||
    RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank);

  // Kartu koja pripada i cetvercu i nizu stavimo zadnju u cetvercu.
  // Tako J J J J(herc) Q(herc) K(herc) ostaje vizualno povezan niz.
  const orderedFourCards = fourRanks.flatMap((rank) => {
    const matching = cards.filter((card) => card.rank === rank).sort(bySuitAndRank);
    const sharedSuit = SUIT_ORDER.find((suit) => {
      const suitRanks = new Set(cards.filter((card) => card.suit === suit).map((card) => card.rank));
      return Array.from({ length: RANK_ORDER.length - 2 }, (_, start) =>
        RANK_ORDER.slice(start, start + 3)
      ).some((sequence) => sequence.includes(rank) && sequence.every((item) => suitRanks.has(item)));
    });
    if (!sharedSuit) return matching;
    return [
      ...matching.filter((card) => card.suit !== sharedSuit),
      ...matching.filter((card) => card.suit === sharedSuit),
    ];
  });

  return [
    ...orderedFourCards,
    ...cards.filter((card) => !fourRankSet.has(card.rank)).sort(bySuitAndRank),
  ];
}

function PlayingCard({
  card,
  onClick,
  disabled = false,
  small = false,
  selected = false,
  originalImage = false,
}: {
  card: BelotCard;
  onClick?: () => void;
  disabled?: boolean;
  small?: boolean;
  selected?: boolean;
  originalImage?: boolean;
}) {
  return (
    <div className={small ? "played-hungarian-card" : "hand-hungarian-card"}>
      <HungarianCard
        card={card}
        onClick={onClick}
        disabled={disabled}
        selected={selected}
        originalImage={originalImage}
      />
    </div>
  );
}

export default function GameTable({
  gameNotice,
  onNotYourTurn,
  onCloseGameNotice,
  players,
  hand,
  playedCards,
  trickCollectWinner = null,
  currentPlayerId,
  turnDeadline,
  turnDuration,
  viewerId,
  currentUserId,
  onOpenProfile,
  onCloseProfile,
  messages = [],
  chatInput = "",
  onChatInputChange,
  onSendChat,
  trump,
  trumpCallerName,
  team1Score,
  team2Score,
  team1MatchScore = team1Score,
  team2MatchScore = team2Score,
  roundHistory = [],
  roundNumber = 1,
  matchWinnerTeam = null,
  belotDeclaration,
  team1DeclarationPoints = 0,
  team2DeclarationPoints = 0,
  activeDeclarations = [],
  finalScore = null,
  canStartNextDeal = false,
  nextDealLoading = false,
  canPlay = false,
  phase,
  canChooseTrump = false,
  canDeclare = false,
  declarationTurnPlayerNumber,
  completedDeclarationPlayers = [],
  declarationAnnouncements = [],
  trumpTurnPlayerNumber,
  viewerPlayerNumber,
  belaDecisionOpen = false,
  pendingBelaCard = null,
  team1Bela = 0,
  team2Bela = 0,
  belaAnnouncedBy = null,
  onConfirmBela,
  onPlayCard,
  onChooseTrump,
  onPassTrump,
  onSubmitDeclarations,
  onStartNextDeal,
}: GameTableProps) {
  const profileHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (profileHoverTimer.current) clearTimeout(profileHoverTimer.current); }, []);
  // Zvuk samo pri dolasku na vlastiti potez, ne pri svakom renderu.
  const lastTurnSoundKey = useRef<string | null>(null);
  const ownTurnSoundKey =
    viewerId && (canChooseTrump || canDeclare || canPlay)
      ? `${roundNumber}:${phase}:${hand.length}`
      : null;

  useEffect(() => {
    if (ownTurnSoundKey === null) {
      lastTurnSoundKey.current = null;
      return;
    }
    if (lastTurnSoundKey.current === ownTurnSoundKey) return;
    lastTurnSoundKey.current = ownTurnSoundKey;
    playSound("/sound/na_potezu.mp3", 0.6);
  }, [ownTurnSoundKey]);

  const [belaNotice, setBelaNotice] = useState<{ round: number; playerNumber: number } | null>(null);
  useEffect(() => {
    if (belaAnnouncedBy === null) {
      setBelaNotice(null);
      return;
    }
    setBelaNotice({ round: roundNumber, playerNumber: belaAnnouncedBy });
    const timer = window.setTimeout(() => setBelaNotice(null), 2000);
    return () => window.clearTimeout(timer);
  }, [roundNumber, belaAnnouncedBy]);

  const [showRoundHistory, setShowRoundHistory] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"score" | "chat" | null>(null);
  const latestIncomingId = messages.reduce((latest, message) =>
    message.userId !== currentUserId ? Math.max(latest, message.id) : latest, 0);
  const [lastReadMessageId, setLastReadMessageId] = useState(latestIncomingId);
  const hasUnreadChat = mobilePanel !== "chat" && latestIncomingId > lastReadMessageId;

  function changeMobilePanel(panel: "score" | "chat" | null) {
    if (mobilePanel === "chat" || panel === "chat") setLastReadMessageId(latestIncomingId);
    setMobilePanel(panel === mobilePanel ? null : panel);
  }

  useEffect(() => {
    if (!mobilePanel) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (mobilePanel === "chat") setLastReadMessageId(latestIncomingId);
        setMobilePanel(null);
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [mobilePanel, latestIncomingId]);

  const [turnNow, setTurnNow] = useState(() => Date.now());
  useEffect(() => {
    if (turnDeadline == null) return;
    let frame = 0;
    const tick = () => {
      setTurnNow(Date.now());
      if (Date.now() < turnDeadline) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [turnDeadline]);
  const turnFraction = turnDeadline != null && turnDuration
    ? Math.max(0, Math.min(1, (turnDeadline - turnNow) / (turnDuration * 1000)))
    : null;
  const [playerAvatars, setPlayerAvatars] = useState<Record<string, number>>({});
  const playerNamesKey = players.map((player) => player.username).join("|");

  useEffect(() => {
    let active = true;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
    const names = playerNamesKey.split("|").filter(Boolean);
    Promise.all(names.map(async (username) => {
      try {
        const response = await fetch(`${apiUrl}/profiles/by-name/${encodeURIComponent(username)}`);
        if (!response.ok) return null;
        const data = await response.json();
        return { username, avatarId: data.profile?.avatarId as number };
      } catch {
        return null;
      }
    })).then((results) => {
      if (!active) return;
      const next: Record<string, number> = {};
      for (const result of results) {
        if (result && Number.isInteger(result.avatarId) && result.avatarId >= 1 && result.avatarId <= 12) {
          next[result.username] = result.avatarId;
        }
      }
      setPlayerAvatars(next);
    });
    return () => { active = false; };
  }, [playerNamesKey]);

  const [declarationSelection, setDeclarationSelection] = useState<{
    turnKey: string;
    cards: BelotCard[];
  }>({ turnKey: "", cards: [] });
  const declarationTurnKey = `${roundNumber}:${phase}:${declarationTurnPlayerNumber ?? 0}`;
  const selectedDeclarationCards =
    declarationSelection.turnKey === declarationTurnKey
      ? declarationSelection.cards
      : [];

  const declarationTurnPlayerName =
    players.find((player) => player.seat + 1 === declarationTurnPlayerNumber)
      ?.username ?? `igrač ${declarationTurnPlayerNumber ?? ""}`;

  function toggleDeclarationCard(card: BelotCard) {
    setDeclarationSelection((selection) => {
      const currentCards =
        selection.turnKey === declarationTurnKey ? selection.cards : [];
      const isSelected = currentCards.some(
        (selected) =>
          selected.suit === card.suit && selected.rank === card.rank,
      );

      return {
        turnKey: declarationTurnKey,
        cards: isSelected
          ? currentCards.filter(
              (selected) =>
                selected.suit !== card.suit || selected.rank !== card.rank,
            )
          : [...currentCards, card],
      };
    });
  }

  // Redoslijed poteza je suprotan smjeru kazaljke na satu: nakon mene igra desni igrac.
  const positions = ["bottom", "right", "top", "left"] as const;
  const viewer = players.find((player) => player.id === viewerId);
  const viewerSeat = viewer?.seat ?? 0;
  // Mi = vlastita ekipa, Vi = protivnici (sjedala 0/2 i 1/3).
  const viewerIsTeam2 = viewerSeat % 2 === 1;

  const sortedPlayers = [...players].sort((a, b) => {
    const aPosition = (a.seat - viewerSeat + 4) % 4;
    const bPosition = (b.seat - viewerSeat + 4) % 4;
    return aPosition - bPosition;
  });

  const playerByNumber = (playerNumber: number) =>
    players.find((player) => player.seat + 1 === playerNumber);
  const sortedHand = [...hand].sort((first, second) => {
    const suitDifference =
      SUIT_ORDER.indexOf(first.suit) - SUIT_ORDER.indexOf(second.suit);
    return (
      suitDifference ||
      RANK_ORDER.indexOf(first.rank) - RANK_ORDER.indexOf(second.rank)
    );
  });

  // Prikaz dvije skrivene karte dok adut još nije odabran.
  const showHiddenCards = trump === null && hand.length === 6;

  const canPassTrump =
    canChooseTrump && !playerByNumber(trumpTurnPlayerNumber ?? 0)?.isDealer;

  return (
    <main className="belot-game">
      <div className="belot-game-sound-bar">
        <div className="game-mobile-tools">
          <button type="button" className="game-mobile-tool" aria-label="Rezultat" aria-controls="game-side-panel" aria-expanded={mobilePanel === "score"} onClick={() => changeMobilePanel("score")}>
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 20h16M6 16v-5M12 16V4M18 16V8"/></svg>
          </button>
          <button type="button" className="game-mobile-tool" aria-label={hasUnreadChat ? "Chat — nova poruka" : "Chat"} aria-controls="game-side-panel" aria-expanded={mobilePanel === "chat"} onClick={() => changeMobilePanel("chat")}>
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 4h16v13H10l-6 4z"/></svg>
            {hasUnreadChat && <span className="game-mobile-unread" aria-hidden="true" />}
          </button>
        </div>
        <SoundToggle dark />
      </div>
      {mobilePanel && <button type="button" className="game-mobile-backdrop" aria-label="Zatvori bočni panel" onClick={() => changeMobilePanel(null)} />}
      <div className="belot-layout">
        <aside id="game-side-panel" className={`belot-sidebar${mobilePanel ? ` mobile-panel-open mobile-panel-${mobilePanel}` : ""}`}>
          <div className="game-mobile-panel-header">
            <strong>{mobilePanel === "score" ? "Rezultat" : "Chat"}</strong>
            <button type="button" className="game-mobile-tool" aria-label="Zatvori panel" onClick={() => changeMobilePanel(null)}>×</button>
          </div>
          <div className="belot-sidebar-card">
            <div className="belot-sidebar-title">BELO T</div>

            <div className="result-table">
              <div className="result-header">
                <span>REZULTAT</span>
                <span>MI</span>
                <span>VI</span>
              </div>

              <div className="result-row">
                <span>Ovo dijeljenje</span>
                <strong>{viewerIsTeam2 ? (finalScore?.team2 ?? team2Score) : (finalScore?.team1 ?? team1Score)}</strong>
                <strong>{viewerIsTeam2 ? (finalScore?.team1 ?? team1Score) : (finalScore?.team2 ?? team2Score)}</strong>
              </div>
              <div className="result-row">
                <span>Zvanja</span>
                <strong>{viewerIsTeam2 ? (team2DeclarationPoints + team2Bela) : (team1DeclarationPoints + team1Bela)}</strong>
                <strong>{viewerIsTeam2 ? (team1DeclarationPoints + team1Bela) : (team2DeclarationPoints + team2Bela)}</strong>
              </div>
              <div className="result-row total-row">
                <span>Ukupno</span>
                <strong>{viewerIsTeam2 ? (team2MatchScore) : (team1MatchScore)}</strong>
                <strong>{viewerIsTeam2 ? (team1MatchScore) : (team2MatchScore)}</strong>
              </div>

              <button
                type="button"
                className="round-history-toggle"
                onClick={() => setShowRoundHistory((previous) => !previous)}
              >
                <span>Pregled cijele partije</span>
                <span>{showRoundHistory ? "▲" : "▼"}</span>
              </button>

              {showRoundHistory && (
                <div className="round-history">
                  <div className="round-history-header">
                    <span>Runda</span>
                    <span>MI</span>
                    <span>VI</span>
                  </div>

                  {roundHistory.map((round) => (
                    <div className="round-history-row" key={round.roundNumber}>
                      <span>{round.roundNumber}.</span>
                      <strong>{viewerIsTeam2 ? (round.team2) : (round.team1)}</strong>
                      <strong>{viewerIsTeam2 ? (round.team1) : (round.team2)}</strong>
                    </div>
                  ))}

                  {roundHistory.length === 0 && (
                    <div className="round-history-empty">
                      Još nema završenih rundi.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <ChatPanel
            messages={messages}
            currentUserId={currentUserId}
            input={chatInput}
            onInputChange={onChatInputChange}
            onSend={onSendChat}
          />
        </aside>
        <section className="belot-main-panel">
          <div className="belot-table-wrapper">
            {trump && (
              <div className="belot-trump-indicator" title={`Adut: ${SUITS[trump].name}${trumpCallerName ? ` · Pozvao: ${trumpCallerName}` : ""}`}>
                <img src={SUITS[trump].icon} alt={`Adut: ${SUITS[trump].name}`} />
                {trumpCallerName && <strong>{trumpCallerName}</strong>}
              </div>
            )}
            <section className="belot-table">
              <div className="table-decoration" />

              <div className={`played-cards${trickCollectWinner !== null && playedCards.length === 4 ? " trick-collecting" : ""} trick-winner-${trickCollectWinner !== null ? positions[((trickCollectWinner - 1 - viewerSeat) + 4) % 4] : "none"}`}>
              {playedCards.map((played, index) => {
                const player = playerByNumber(played.playerNumber);
                const playerPosition = player
                  ? positions[(player.seat - viewerSeat + 4) % 4]
                  : positions[index];

                return (
                  <div
                    className={`played-card played-card-${playerPosition} played-card-order-${index + 1}`}
                    key={`${played.playerNumber}-${index}`}
                  >
                    <PlayingCard card={played.card} small />
                    <span>
                      {player?.username ?? `Igrač ${played.playerNumber}`}
                    </span>
                  </div>
                );
              })}

              {playedCards.length === 0 && phase === "playing" && (
                <div className="empty-table-message">Čeka se prva karta...</div>
              )}
            </div>

            {phase === "round_finished" &&
              finalScore?.contractMade === false && finalScore.winningTeam !== null && (
                <div className="declaration-reveal" role="status" style={{ minHeight: 76, zIndex: 12 }}>
                  <strong style={{ fontSize: 13, letterSpacing: "0.12em" }}>PAD</strong>
                  <span style={{ color: "#f8f5e9", fontWeight: 700, textAlign: "center" }}>
                    {players.filter((player) => player.seat % 2 === (finalScore.winningTeam === 1 ? 1 : 0)).map((player) => player.username).join(" i ")} su pali!
                  </span>
                </div>
              )}

            {phase === "finished" && matchWinnerTeam != null && (
              <div className="declaration-reveal" role="status" style={{ minHeight: 100, zIndex: 13, textAlign: "center" }}>
                <strong style={{ color: "#e7c66b", fontSize: belotDeclaration ? 28 : 14, letterSpacing: "0.12em" }}>{belotDeclaration ? "BELOT!" : "KRAJ PARTIJE"}</strong>
                {belotDeclaration && (
                  <span style={{ color: "#f8f5e9", fontWeight: 600 }}>
                    {playerByNumber(belotDeclaration.playerNumber)?.username} ima svih 8 karata iste boje ({SUITS[belotDeclaration.suit].name}).
                  </span>
                )}
                <span style={{ color: "#f8f5e9", fontSize: 18, fontWeight: 700 }}>
                  {players.filter(player => player.seat % 2 === (matchWinnerTeam === 1 ? 0 : 1)).map(player => player.username).join(" i ")} su pobijedili!
                </span>
                <span style={{ color: "#e7c66b" }}>{belotDeclaration ? "Automatska pobjeda" : `${team1MatchScore} : ${team2MatchScore}`}</span>
              </div>
            )}

            <GameDialogs
              phase={phase}
              canChooseTrump={canChooseTrump}
              canPassTrump={canPassTrump}
              trumpTurnPlayerNumber={trumpTurnPlayerNumber}
              suitOrder={SUIT_ORDER}
              suits={SUITS}
              onChooseTrump={onChooseTrump}
              onPassTrump={onPassTrump}
              completedDeclarationPlayers={completedDeclarationPlayers.length}
              canDeclare={canDeclare}
              declarationTurnPlayerName={declarationTurnPlayerName}
              selectedDeclarationCards={selectedDeclarationCards}
              onSubmitDeclarations={onSubmitDeclarations}
            />
              {phase === "declarations" && declarationAnnouncements.map(announcement => {
                const position = positions[(announcement.playerNumber - 1 - viewerSeat + 4) % 4];
                return (
                  <div key={announcement.playerNumber} className={`player-declaration-announcement declaration-announcement-${position}`} role="status">
                    {announcement.points.length ? String(Math.max(...announcement.points)) : "Nema zvanja"}
                  </div>
                );
              })}
              {belaNotice && belaNotice.round === roundNumber && belaAnnouncedBy === belaNotice.playerNumber && (
                <div className={`player-declaration-announcement declaration-announcement-${positions[(belaNotice.playerNumber - 1 - viewerSeat + 4) % 4]}`} role="status">
                  Bela
                </div>
              )}
            </section>
            {activeDeclarations
              .filter((declaration) => declaration.playerNumber === viewerSeat + 1)
              .map((declaration) => (
                <div className="player-declaration-cards local-declaration-cards"
                  key={`local-declaration-${declaration.playerNumber}`}
                  aria-label={`Zvanje: ${declaration.points} bodova`}>
                  {sortDeclarationCards(declaration.cards).map((card, index) => (
                    <PlayingCard key={`${card.suit}-${card.rank}-${index}`} card={card} small disabled originalImage />
                  ))}
                </div>
              ))}
            {gameNotice && <div className="game-hand-notice">
              <GameToast message={gameNotice} onClose={() => onCloseGameNotice?.()} />
            </div>}
            {viewer?.isDealer && (
              <div className="dealer-deck local-dealer-deck" role="img" aria-label="Djelitelj karata" title="Djelitelj">
                      <span className="dealer-deck-card dealer-deck-card-back" />
                      <span className="dealer-deck-card dealer-deck-card-middle" />
                      <span className="dealer-deck-card dealer-deck-card-front" />
                    </div>
            )}
            <div className="table-players">
            {sortedPlayers.map((player, index) => {
              const position = positions[index];
              const isCurrent = player.id === currentPlayerId;

              return (
                <div
                  key={player.id}
                  className={`table-player player-${position} ${
                    isCurrent ? "active-player" : ""
                  }`}
                >
                  <div className="player-avatar" role="button" tabIndex={0} aria-label={`Profil igrača ${player.username}`} onMouseEnter={(event) => { const anchor = event.currentTarget.getBoundingClientRect(); if (profileHoverTimer.current) clearTimeout(profileHoverTimer.current); profileHoverTimer.current = setTimeout(() => onOpenProfile?.(player.username, anchor), 500); }} onMouseLeave={() => { if (profileHoverTimer.current) clearTimeout(profileHoverTimer.current); onCloseProfile?.(); }} onClick={(event) => { if (profileHoverTimer.current) clearTimeout(profileHoverTimer.current); onOpenProfile?.(player.username, event.currentTarget.getBoundingClientRect()); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenProfile?.(player.username, event.currentTarget.getBoundingClientRect()); } }} style={isCurrent && turnFraction !== null ? {
                    borderColor: "transparent",
                    background: `linear-gradient(#fff, #fff) padding-box, conic-gradient(#e7c66b ${turnFraction * 360}deg, #173a2d 0deg) border-box`,
                    boxShadow: "0 3px 12px rgba(0,0,0,.32)",
                  } : undefined}>
                    <img
                      src={`/avatars/avatar-${String(playerAvatars[player.username] ?? 1).padStart(2, "0")}.png`}
                      alt={player.username}
                      className="man"
                      onError={(event) => {
                        const image = event.currentTarget;
                        if (!image.src.endsWith("/avatars/avatar-01.png")) image.src = "/avatars/avatar-01.png";
                      }}
                    />
                  </div>
                  <SharedIpWarning visible={player.sameIpWarning} />
                  {player.isDealer && position !== "bottom" && (
                    <div className="dealer-deck" role="img" aria-label="Djelitelj karata" title="Djelitelj">
                      <span className="dealer-deck-card dealer-deck-card-back" />
                      <span className="dealer-deck-card dealer-deck-card-middle" />
                      <span className="dealer-deck-card dealer-deck-card-front" />
                    </div>
                  )}
                  {activeDeclarations
                    .filter((declaration) => position !== "bottom" && declaration.playerNumber === player.seat + 1)
                    .map((declaration) => (
                      <div
                        className="player-declaration-cards"
                        key={`declaration-${declaration.playerNumber}`}
                        aria-label={`Zvanje: ${declaration.points} bodova`}
                      >
                        {sortDeclarationCards(declaration.cards)
                          .map((card, cardIndex) => (
                          <PlayingCard
                            key={`${card.suit}-${card.rank}-${cardIndex}`}
                            card={card}
                            small
                            disabled
                            originalImage
                          />
                        ))}
                      </div>
                    ))}
                  <div className="player-info">
                    <span className="profile-name-button" style={{ cursor: "default" }}><strong>{player.username}</strong></span>
                  </div>
                  {isCurrent && <span className="turn-indicator">●</span>}
                </div>
              );
            })}

            </div>
            {belaDecisionOpen && pendingBelaCard && (
                    <div className="bela-confirmation-overlay">
                      <div className="bela-confirmation-card">
                        <p>Želite li zvati belu?</p>
                        <div className="bela-confirmation-actions">
                          <button
                            type="button"
                            className="primary-button"
                            onClick={() => onConfirmBela?.(true)}
                          >
                            Bela
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => onConfirmBela?.(false)}
                          >
                            Ne
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
          </div>
      {(sortedHand.length > 0 || showHiddenCards) && (
      <footer className="belot-hand-area">
        <div className="belot-hand">
          {sortedHand.map((card, index) => (
            <PlayingCard
              key={`${card.suit}-${card.rank}-${index}`}
              card={card}
              selected={
                canDeclare &&
                selectedDeclarationCards.some(
                  (selected) =>
                    selected.suit === card.suit && selected.rank === card.rank,
                )
              }
              onClick={() => {
                if (canDeclare) {
                  toggleDeclarationCard(card);
                } else if (canPlay) {
                  onPlayCard(card);
                } else {
                  onNotYourTurn?.();
                }
              }}
            />
          ))}

          {showHiddenCards &&
            Array.from({ length: 2 }).map((_, index) => (
              <div
                key={`hidden-card-${index}`}
                className="hand-hungarian-card hidden-hand-card"
              >
                <img src="/cards/back/back.png" alt="Skrivena karta" />
              </div>
            ))}
        </div>
      </footer>
      )}
        </section>
      </div>




    </main>
  );
}
