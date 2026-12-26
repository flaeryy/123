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

  // Test bele i test BELOT-a uključuju se zasebno. Inače zadrži originalni špil.
  if (process.env.BELOT_TEST_HAND !== "1" && process.env.BELA_TEST_HAND !== "1") {
    return state;
  }

  const targetIndex = state.players.findIndex(
    (player) => player.socketId === socketId,
  );

  if (targetIndex < 0) {
    return state;
  }

  // Privremeni BELOT test: uključuje se izričito putem BELOT_TEST_HAND=1.
  // U produkciji se nikada ne izvršava (provjera na početku funkcije).
  if (process.env.BELOT_TEST_HAND === "1") {
    const hands = state.players.map(player => [...player.hand]);
    const remaining = [...state.remainingCards];
    const deck = [...hands.flat(), ...remaining];
    const belotCards = deck.filter(card => card.suit === "hearts");
    const otherCards = deck.filter(card => card.suit !== "hearts");

    if (hands.length !== 4 || hands.some(hand => hand.length !== 6) ||
        remaining.length !== 8 || belotCards.length !== 8 || otherCards.length !== 24 ||
        new Set(deck.map(card => card.suit + ":" + card.rank)).size !== 32) {
      throw new Error("Neispravan špil za BELOT test.");
    }

    // Šest otvorenih karata i dvije skrivene karte pripadaju istom igraču.
    hands[targetIndex] = belotCards.slice(0, 6);
    remaining[targetIndex] = belotCards[6];
    remaining[targetIndex + 4] = belotCards[7];
    let cursor = 0;
    for (let index = 0; index < 4; index++) {
      if (index === targetIndex) continue;
      hands[index] = otherCards.slice(cursor, cursor + 6);
      cursor += 6;
      remaining[index] = otherCards[cursor++];
      remaining[index + 4] = otherCards[cursor++];
    }

    return {
      ...state,
      players: state.players.map((player, index) => ({ ...player, hand: hands[index] })),
      declarationHands: hands.map(hand => [...hand]),
      remainingCards: remaining,
    };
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
