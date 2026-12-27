import { randomInt } from "node:crypto";
import type { Card, Suit, Rank } from "../game/cards.js";
import type { GamePlayer, GameState } from "../game/game-engine.js";
import { findFourOfAKinds, findSequences, getLegalCards, hasBela } from "../game/rules.js";

export type Move =
  | { type: "choose_trump"; trumpSuit: Suit }
  | { type: "pass_trump" }
  | { type: "submit_declarations"; cards: Card[] }
  | { type: "play_card"; card: Card; announceBela: boolean };

export function turn(state: GameState) {
  switch (state.phase) {
    case "trump_call":
      return state.trumpTurnPlayerNumber;
    case "declarations":
      return state.declarationTurnPlayerNumber;
    case "playing":
      return state.activeDeclarations.length ? null : state.currentPlayerNumber;
    default:
      return null;
  }
}

const ranks: Rank[] = ["7", "8", "9", "10", "J", "Q", "K", "A"];

export function declarationCards(player: GamePlayer) {
  const { hand, playerNumber } = player;
  if (hand.every((c) => c.suit === hand[0].suit)) return hand;
  const runs = findSequences(hand, playerNumber);
  const fours = findFourOfAKinds(hand, playerNumber);
  return hand.filter(
    (card) =>
      fours.some((f) => f.rank === card.rank) ||
      runs.some((run) => {
        const distance = ranks.indexOf(run.highestRank) - ranks.indexOf(card.rank);
        return run.suit === card.suit && distance >= 0 && distance < run.length;
      }),
  );
}

// Strategija dobiva samo vlastitu ruku i javne podatke o štihu.
export function botMove(
  player: GamePlayer,
  state: Pick<GameState, "phase" | "trumpSuit" | "currentTrick">,
): Move {
  const { hand } = player;
  if (state.phase === "trump_call") {
    const weights: Partial<Record<Rank, number>> = { J: 4, "9": 3, A: 2, "10": 1 };
    const scores = new Map<Suit, number>();
    for (const card of hand) {
      scores.set(card.suit, (scores.get(card.suit) ?? 0) + 2 + (weights[card.rank] ?? 0));
    }
    const [trumpSuit, points] = [...scores].sort((a, b) => b[1] - a[1])[0];
    return player.isDealer || points >= 8 ? { type: "choose_trump", trumpSuit } : { type: "pass_trump" };
  }
  if (state.phase === "declarations") {
    return { type: "submit_declarations", cards: declarationCards(player) };
  }
  const { trumpSuit, currentTrick } = state;
  if (!trumpSuit || state.phase !== "playing") throw new Error("Nije vrijeme za potez.");
  const legal = getLegalCards(hand, currentTrick[0]?.card.suit ?? null, trumpSuit, currentTrick);
  const card = legal[randomInt(legal.length)];
  const announceBela =
    card.suit === trumpSuit && (card.rank === "K" || card.rank === "Q") && hasBela(hand, trumpSuit);
  return { type: "play_card", card, announceBela };
}
