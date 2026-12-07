import type { RefObject } from "react";
import type { Socket } from "socket.io-client";
import type { BelotCard, BelotSuit } from "../components/game/GameTable";
import type { ClientGameState } from "../types/belot";

type Options = {
  socketRef: RefObject<Socket | null>;
  gameState: ClientGameState | null;
  turnTimeout: { message: string; own: boolean } | null;
  pendingBelaCard: BelotCard | null;
  setPendingBelaCard: (value: BelotCard | null) => void;
  setBelaDecisionMade: (value: boolean) => void;
  showGameNotice: (message: string) => void;
  setError: (value: string) => void;
  setMessage: (value: string) => void;
  setLoading: (value: boolean) => void;
};

export function useGameActions({ socketRef, gameState, turnTimeout, pendingBelaCard, setPendingBelaCard, setBelaDecisionMade, showGameNotice, setError, setMessage, setLoading }: Options) {
  function sendCardToServer(card: BelotCard) {
    const socket = socketRef.current;
    const currentGame = gameState;

    if (!socket) {
      showGameNotice("Nema veze s poslužiteljem.");
      return;
    }

    const currentPlayer = currentGame?.players.find(
      (player) => player.socketId === socket.id,
    );

    if (!currentGame || !currentPlayer) {
      return;
    }

    if (
      turnTimeout ||
      currentGame.phase !== "playing" ||
      currentGame.activeDeclarations.length > 0 ||
      currentGame.currentPlayerNumber !== currentPlayer.playerNumber
    ) {
      showGameNotice("Niste na redu");
      return;
    }

    const hasTrumpKing = currentPlayer.hand.some(
      (handCard) =>
        handCard.suit === currentGame.trumpSuit && handCard.rank === "K",
    );

    const hasTrumpQueen = currentPlayer.hand.some(
      (handCard) =>
        handCard.suit === currentGame.trumpSuit && handCard.rank === "Q",
    );

    const mustConfirmBela =
      currentGame.trumpSuit !== null &&
      card.suit === currentGame.trumpSuit &&
      (card.rank === "K" || card.rank === "Q") &&
      hasTrumpKing &&
      hasTrumpQueen;

    if (mustConfirmBela) {
      // Ne prikazuj pitanje za belu dok server ne potvrdi legalnost karte.
      socket.emit(
        "validate_card",
        { card },
        (response: { success: boolean; message?: string }) => {
          if (!response?.success) {
            showGameNotice(response?.message ?? "Ta karta nije dozvoljena.");
            return;
          }
          setPendingBelaCard(card);
        },
      );
      return;
    }

    socket.emit(
      "play_card",
      { card, announceBela: false },
      (response: { success: boolean; message?: string }) => {
        if (!response?.success) {
          showGameNotice(response?.message ?? "Kartu nije moguće odigrati.");
        }
      },
    );
  }

  function confirmBelaDecision(announceBela: boolean) {
    const socket = socketRef.current;
    const card = pendingBelaCard;

    if (!socket || !card) {
      return;
    }

    setBelaDecisionMade(true);

    setPendingBelaCard(null);

    socket.emit(
      "play_card",
      { card, announceBela },
      (response: { success: boolean; message?: string }) => {
        if (!response?.success) {
          showGameNotice(response?.message ?? "Kartu nije moguće odigrati.");
        }
      },
    );
  }

  function chooseTrumpOnServer(trumpSuit: BelotSuit) {
    const socket = socketRef.current;

    if (!socket) return;

    socket.emit(
      "choose_trump",
      { trumpSuit },
      (response: { success: boolean; message?: string }) => {
        if (!response?.success) {
          showGameNotice(response?.message ?? "Odabir aduta nije uspio.");
        }
      },
    );
  }

  function passTrumpOnServer() {
    const socket = socketRef.current;

    if (!socket) return;

    socket.emit(
      "pass_trump",
      (response: { success: boolean; message?: string }) => {
        if (!response?.success) {
          showGameNotice(response?.message ?? "Prolaz nije uspio.");
        }
      },
    );
  }

  function submitDeclarations(cards: BelotCard[]) {
    const socket = socketRef.current;

    if (!socket?.connected) {
      setError("Nisi povezan s poslužiteljem.");
      return;
    }

    setError("");
    socket.emit(
      "submit_declarations",
      { cards },
      (response: {
        success: boolean;
        accepted?: boolean;
        complete?: boolean;
        belot?: boolean;
        message?: string;
      }) => {
        if (!response.success) {
          setError(response.message ?? "Zvanje nije prihvaćeno.");
          return;
        }

        if (response.belot) return;

        setMessage(
          response.complete
            ? "Sva zvanja su završena. Počinje igra."
            : response.accepted
              ? "Zvanje je prihvaćeno."
              : "Zvanje preskočeno.",
        );
      },
    );
  }

  function startNextDeal() {
    const socket = socketRef.current;

    if (!socket?.connected) {
      setError("Nisi povezan s poslužiteljem.");
      return;
    }

    setBelaDecisionMade(false);
    setPendingBelaCard(null);

    setLoading(true);
    setError("");
    socket.emit(
      "start_next_deal",
      (response: { success: boolean; message?: string }) => {
        setLoading(false);

        if (!response.success) {
          setError(response.message ?? "Sljedeće dijeljenje nije pokrenuto.");
        }
      },
    );
  }
  return { sendCardToServer, confirmBelaDecision, chooseTrumpOnServer, passTrumpOnServer, submitDeclarations, startNextDeal };
}
