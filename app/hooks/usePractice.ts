import { useEffect, useState, type RefObject } from "react";
import type { Socket } from "socket.io-client";
import type { BelotCard, BelotSuit, ClientGameState } from "../types/belot";
import { getLegalCards, hasBela } from "../../server/src/game/rules";

type Snapshot = {
  state: ClientGameState;
  winner: number | null;
  fast: boolean;
  reveal: boolean;
  hands: BelotCard[][];
  revision: number;
  log: string[];
};
type Response = { success: boolean; message?: string };
type Control = { type: "speed" | "reveal" | "stop" } | { type: "restart"; scenario: string };
type Action =
  | Control
  | { type: "pass_trump" }
  | { type: "choose_trump"; trumpSuit: BelotSuit }
  | { type: "play_card"; card: BelotCard; announceBela: boolean }
  | { type: "submit_declarations"; cards: BelotCard[] };

export function usePractice(
  socketRef: RefObject<Socket | null>,
  connected: boolean,
  showNotice: (message: string) => void,
  setError: (message: string) => void,
) {
  const [enabled, setEnabled] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [pending, setPending] = useState<BelotCard | null>(null);
  const [starting, setStarting] = useState(false);
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !connected) return;
    let active = true;
    function stop() {
      setSnapshot(null);
      setPending(null);
      setStarting(false);
    }
    function receive(value: Snapshot) {
      setSnapshot(value);
      setStarting(false);
    }
    function failed() {
      stop();
      setError("Trening je prekinut. Pokreni novu partiju.");
    }
    socket.on("practice_state", receive);
    socket.on("practice_stopped", failed);
    socket.on("disconnect", stop);
    socket.timeout(5000).emit("practice_enabled", (err: Error | null, ok: boolean) => {
      if (active) setEnabled(!err && ok === true);
    });
    return () => {
      active = false;
      socket.off("practice_state", receive);
      socket.off("practice_stopped", failed);
      socket.off("disconnect", stop);
      if (socket.connected) socket.emit("practice_action", { move: { type: "stop" } }, () => {});
      setEnabled(false);
      stop();
    };
  }, [socketRef, connected, setError]);

  function start() {
    const socket = socketRef.current;
    if (!socket?.connected || starting || !enabled) return;
    setStarting(true);
    setError("");
    socket.timeout(8000).emit("practice_start", (error: Error | null, response?: Response) => {
      setStarting(false);
      if (error || !response?.success) setError(response?.message ?? "Nije moguće pokrenuti trening.");
    });
  }
  function send(move: Action) {
    const socket = socketRef.current;
    if (!socket?.connected || !snapshot) return;
    socket
      .timeout(8000)
      .emit(
        "practice_action",
        { move, revision: snapshot.revision },
        (error: Error | null, response?: Response) => {
          if (error || !response?.success) {
            showNotice(response?.message ?? "Nema odgovora servera.");
            return;
          }
          if (move.type === "stop" || move.type === "restart") {
            setPending(null);
            setGeneration((n) => n + 1);
            if (move.type === "stop") setSnapshot(null);
          }
        },
      );
  }
  function play(card: BelotCard) {
    const game = snapshot?.state;
    if (!game?.trumpSuit || game.currentPlayerNumber !== 1) return;
    const legal = getLegalCards(
      game.myHand,
      game.currentTrick[0]?.card.suit ?? null,
      game.trumpSuit,
      game.currentTrick,
    );
    if (!legal.some((c) => c.rank === card.rank && c.suit === card.suit))
      return showNotice("Ta karta nije dozvoljena.");
    if (
      (card.rank === "K" || card.rank === "Q") &&
      card.suit === game.trumpSuit &&
      hasBela(game.myHand, game.trumpSuit)
    ) {
      setPending(card);
    } else send({ type: "play_card", card, announceBela: false });
  }
  return {
    enabled,
    starting,
    start,
    snapshot,
    send,
    generation,
    actions: {
      sendCardToServer: play,
      pendingBelaCard: pending,
      confirmBelaDecision: (announceBela: boolean) => {
        if (pending) send({ type: "play_card", card: pending, announceBela });
        setPending(null);
      },
      chooseTrumpOnServer: (trumpSuit: BelotSuit) => send({ type: "choose_trump", trumpSuit }),
      passTrumpOnServer: () => send({ type: "pass_trump" }),
      submitDeclarations: (cards: BelotCard[]) => send({ type: "submit_declarations", cards }),
    },
  };
}
