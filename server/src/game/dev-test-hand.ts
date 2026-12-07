import type { GameState } from "./game-engine.js";
import type { Card } from "./cards.js";

export function seedBelaTestHand(
  state: GameState,
  email: string,
  socketId: string,
): GameState {
  if (
    process.env.NODE_ENV === "production" ||
    email.trim().toLowerCase() !== "bozo.nad123@gmail.com"
  ) {
    return state;
  }

  const targetIndex = state.players.findIndex(
    (player) => player.socketId === socketId,
  );

  if (targetIndex < 0) {
    return state;
  }

  const targetSocketId = state.players[targetIndex].socketId;
  const players = state.players.map((player) => ({
    ...player,
    hand: [...player.hand],
  }));
  const belaCards: Card[] = [
    { suit: "hearts", rank: "K" },
    { suit: "hearts", rank: "Q" },
  ];

  for (const belaCard of belaCards) {
    const target = players.find((player) => player.socketId === targetSocketId);
    const holder = players.find((player) =>
      player.hand.some(
        (card) => card.suit === belaCard.suit && card.rank === belaCard.rank,
      ),
    );

    if (!target || !holder || holder.socketId === targetSocketId) {
      continue;
    }

    const targetCardIndex = target.hand.findIndex(
      (card) =>
        !(card.suit === "hearts" && (card.rank === "K" || card.rank === "Q")),
    );
    const holderCardIndex = holder.hand.findIndex(
      (card) => card.suit === belaCard.suit && card.rank === belaCard.rank,
    );

    if (targetCardIndex < 0 || holderCardIndex < 0) {
      continue;
    }

    const exchangedCard = target.hand[targetCardIndex];
    target.hand[targetCardIndex] = belaCard;
    holder.hand[holderCardIndex] = exchangedCard;
  }

  return {
    ...state,
    players,
    declarationHands: players.map((player) => [...player.hand]),
  };
}
