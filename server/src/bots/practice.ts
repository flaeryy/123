import type { Socket } from "socket.io";
import { randomInt } from "node:crypto";
import { createDeck, shuffleDeck, type Card } from "../game/cards.js";
import {
  chooseTrump,
  createGameState,
  createNextDeal,
  passTrump,
  playCard,
  submitDeclarations,
  type GameState,
} from "../game/game-engine.js";
import { createPlayerGameView } from "../game/player-game-view.js";
import { TurnTimerManager } from "../game/turn-timer.js";
import { botMove, turn, type Move } from "./strategy.js";

// Trening nema članstvo u sobi, zapise u bazi ni rok za potez korisnika.
const view = createPlayerGameView(new TurnTimerManager(), () => new Set());
const names = ["Bot Marko", "Bot Ivan", "Bot Luka"];
const deck = createDeck();
const suits = { hearts: "srce", diamonds: "bundeva", clubs: "žir", spades: "list" };

export function practiceDeal(socketId: string, username: string, scenario = "random") {
  const state = createGameState(
    "practice",
    [{ socketId, username }, ...names.map((username, index) => ({ socketId: "bot:" + index, username }))],
    1,
    { matchSettings: { gameType: "prolaz", targetScore: 201, turnDuration: 30 } },
  );
  if (scenario === "random") return state;
  const ranks =
    scenario === "bela"
      ? ["K", "Q"]
      : scenario === "run"
        ? ["7", "8", "9", "10"]
        : scenario === "belot"
          ? ["7", "8", "9", "10", "J", "Q", "K", "A"]
          : null;
  if (!ranks) throw new Error("Nepoznat scenarij.");
  const fixed = deck.filter((c) => c.suit === "hearts" && ranks.includes(c.rank));
  const cards = [...fixed, ...shuffleDeck(deck.filter((c) => !fixed.includes(c)))];
  state.players.forEach((p, i) => {
    p.hand = cards.slice(i * 8, i * 8 + 6);
  });
  state.remainingCards = [6, 14, 22, 30, 7, 15, 23, 31].map((i) => cards[i]);
  state.declarationHands = state.players.map((p) => [...p.hand]);
  return state;
}

function readMove(data: Move, state: GameState): Move {
  const owned = (c: Card) => {
    const card = state.players[0].hand.find((x) => x.rank === c?.rank && x.suit === c?.suit);
    if (!card) throw new Error("Karta nije u tvojoj ruci.");
    return card;
  };
  if (data.type === "pass_trump") return { type: data.type };
  if (data.type === "choose_trump" && deck.some((c) => c.suit === data.trumpSuit))
    return { type: data.type, trumpSuit: data.trumpSuit };
  if (data.type === "play_card")
    return { type: data.type, card: owned(data.card), announceBela: data.announceBela === true };
  if (data.type === "submit_declarations" && Array.isArray(data.cards) && data.cards.length <= 8)
    return { type: data.type, cards: data.cards.map(owned) };
  throw new Error("Nepoznat potez.");
}

export function advance(state: GameState, move: Move): GameState {
  const player = state.players.find((p) => p.playerNumber === turn(state));
  if (!player) throw new Error("Pričekaj sljedeći potez.");
  switch (move.type) {
    case "pass_trump":
      return passTrump(state);
    case "choose_trump":
      return chooseTrump(state, player.playerNumber, move.trumpSuit);
    case "submit_declarations":
      return submitDeclarations(state, player.playerNumber, move.cards);
    case "play_card":
      return playCard(state, player.playerNumber, move.card, move.announceBela);
  }
}

function describe(move: Move) {
  switch (move.type) {
    case "pass_trump":
      return "dalje";
    case "choose_trump":
      return "zove " + suits[move.trumpSuit];
    case "submit_declarations":
      return move.cards.length ? "prijavljuje zvanje" : "nema zvanja";
    case "play_card":
      return move.card.rank + " · " + suits[move.card.suit] + (move.announceBela ? " · Bela!" : "");
  }
}

type Request = {
  revision: number;
  move:
    | Move
    | { type: "restart"; scenario: string }
    | { type: "speed" }
    | { type: "reveal" }
    | { type: "stop" };
};
type Reply = (response: { success: boolean; message?: string }) => void;

export function registerPractice(
  socket: Socket,
  enabled: boolean,
  busy: () => boolean,
  presence: () => void,
) {
  socket.on("practice_enabled", (reply) => {
    if (typeof reply === "function") reply(enabled);
  });
  if (!enabled) return;
  let game: GameState | null = null;
  let revision = 0;
  let fast = false;
  let reveal = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let log: string[] = [];

  function stop() {
    clearTimeout(timer);
    timer = undefined;
    game = null;
    socket.data.practicing = false;
    presence();
  }
  function send(state: GameState, winner: number | null = null) {
    socket.emit("practice_state", {
      state: view(state, socket.id),
      revision,
      fast,
      reveal,
      log,
      winner,
      hands: reveal ? state.players.slice(1).map((p) => p.hand) : [],
    });
  }
  function later(ms: number, fn: () => void) {
    timer = setTimeout(() => {
      timer = undefined;
      if (!socket.connected || !game) return;
      try {
        if (busy()) throw new Error("Već si u sobi.");
        fn();
      } catch (error) {
        console.error("Prekid treninga", error);
        stop();
        socket.emit("practice_stopped");
      }
    }, ms);
  }
  function commit(next: GameState) {
    game = next;
    revision++;
    send(next);
    if (next.phase === "round_finished") {
      later(fast ? 900 : 3000, () => commit(createNextDeal(next)));
    } else if (next.activeDeclarations.length) {
      later(fast ? 750 : 2500, () => commit({ ...next, activeDeclarations: [] }));
    } else {
      const player = next.players.find((p) => p.playerNumber === turn(next));
      if (player && player.playerNumber !== 1)
        later(fast ? 180 : randomInt(800, 1501), () => move(next, botMove(player, next)));
    }
  }
  function move(state: GameState, action: Move) {
    const number = turn(state)!;
    const updated = advance(state, action);
    const player = state.players[number - 1];
    log = [player.username + " · " + describe(action), ...log].slice(0, 6);
    if (action.type === "play_card" && state.currentTrick.length === 3) {
      const shown = {
        ...state,
        players: updated.players,
        currentPlayerNumber: 0,
        currentTrick: [...state.currentTrick, { playerNumber: number, card: action.card }],
      };
      game = shown;
      revision++;
      send(shown);
      later(fast ? 240 : 950, () => {
        send(shown, updated.currentPlayerNumber);
        later(fast ? 260 : 930, () => commit(updated));
      });
    } else commit(updated);
  }
  socket.on("practice_start", (reply: Reply) => {
    if (typeof reply !== "function" || !socket.connected) return;
    if (busy() || game) return reply({ success: false, message: "Već si u sobi ili treningu." });
    socket.data.practicing = true;
    log = [];
    reveal = fast = false;
    commit(practiceDeal(socket.id, socket.data.user.username));
    presence();
    reply({ success: true });
  });
  socket.on("practice_action", (request: Request, reply: Reply) => {
    if (typeof reply !== "function" || !socket.connected) return;
    try {
      if (!game) throw new Error("Trening nije pokrenut.");
      const action = request.move;
      if (action.type === "stop") stop();
      else if (busy()) throw new Error("Već si u sobi.");
      else if (action.type === "speed" || action.type === "reveal") {
        if (action.type === "speed") fast = !fast;
        else reveal = !reveal;
        send(game);
      } else if (action.type === "restart") {
        const next = practiceDeal(socket.id, socket.data.user.username, action.scenario);
        clearTimeout(timer);
        timer = undefined;
        log = [];
        commit(next);
      } else {
        if (timer || turn(game) !== 1 || request.revision !== revision)
          throw new Error("Pričekaj svoj potez.");
        move(game, readMove(action, game));
      }
      reply({ success: true });
    } catch (error) {
      reply({ success: false, message: error instanceof Error ? error.message : "Neispravan potez." });
    }
  });
  socket.on("disconnect", () => {
    if (game) stop();
  });
}
