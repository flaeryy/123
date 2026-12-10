import test from "node:test";
import assert from "node:assert/strict";
import { createGameState, chooseTrump, submitDeclarations, playCard } from "./game-engine.js";
import { createDeck, type Suit } from "./cards.js";

const suits: Suit[] = ["hearts", "diamonds", "clubs", "spades"];
const players = [1, 2, 3, 4].map(n => ({ socketId: String(n), username: `P${n}` }));

function fixture(suit: Suit, playerNumber: 1 | 2 | 3 | 4, gameType: "prolaz" | "dosta") {
  const state = chooseTrump(createGameState("TEST", players, 1, {
    team1MatchScore: 200,
    team2MatchScore: 450,
    matchSettings: { gameType, targetScore: 501, turnDuration: 30 },
  }), 1, suits.find(s => s !== suit)!);
  const deck = createDeck();
  const hand = deck.filter(card => card.suit === suit);
  const rest = deck.filter(card => card.suit !== suit);
  let index = 0;
  state.players = state.players.map(p => ({
    ...p,
    hand: p.playerNumber === playerNumber ? hand : rest.slice(index++ * 8, index * 8),
  }));
  state.declarationHands = state.players.map(p => [...p.hand]);
  state.declarationTurnPlayerNumber = playerNumber;
  return { state, hand };
}

for (const suit of suits) {
  for (const gameType of ["prolaz", "dosta"] as const) {
    for (const playerNumber of [1, 2, 3, 4] as const) {
      test(`BELOT ${suit} ${gameType}, igrač ${playerNumber}`, () => {
        const { state, hand } = fixture(suit, playerNumber, gameType);
        const result = submitDeclarations(state, playerNumber, hand);
        assert.equal(result.phase, "finished");
        assert.equal(result.matchWinnerTeam, playerNumber % 2 ? 1 : 2);
        assert.deepEqual(result.belotDeclaration, { playerNumber, suit });
        assert.equal(result.team1MatchScore, 200);
        assert.equal(result.team2MatchScore, 450);
        assert.equal(result.completedTricks, 0);
        assert.throws(() => playCard(result, playerNumber, hand[0]));
        assert.throws(() => submitDeclarations(result, playerNumber, hand));
      });
    }
  }
}

test("Sedam karata nije BELOT; preskok ne završava meč", () => {
  const { state, hand } = fixture("hearts", 1, "prolaz");
  assert.notEqual(submitDeclarations(state, 1, hand.slice(0, 7)).phase, "finished");
  assert.notEqual(submitDeclarations(state, 1, []).phase, "finished");
});

test("Duplikat, tuđa karta i pogrešan red se odbijaju", () => {
  const { state, hand } = fixture("hearts", 1, "prolaz");
  assert.throws(() => submitDeclarations(state, 1, [...hand.slice(0, 7), hand[0]]));
  assert.throws(() => submitDeclarations(state, 1, [...hand.slice(0, 7), { suit: "clubs", rank: "A" }]));
  assert.throws(() => submitDeclarations(state, 2, hand));
});
