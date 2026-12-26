import assert from "node:assert/strict";
import test from "node:test";
import { chooseTrump, createGameState, playCard, submitDeclarations } from "../src/game/game-engine.ts";
import { createPlayerGameView } from "../src/game/player-game-view.ts";
import { TurnTimerManager } from "../src/game/turn-timer.ts";

function deal(gameType = "dosta") {
  const players = ["a", "b", "c", "d"].map(socketId => ({ socketId, username: socketId }));
  return chooseTrump(createGameState("1234", players, 1, {
    matchSettings: { gameType, targetScore: 201, turnDuration: 30 },
  }), 1, "hearts");
}

// Zadnji štih osvaja igrač 2 s asom. Ukupno 11 bodova (+10 na kraju).
function finishTrick(overrides = {}, gameType = "dosta") {
  const state = deal(gameType);
  const cards = ["7", "A", "8", "9"].map(rank => ({ suit: "clubs", rank }));
  state.players.forEach((player, index) => {
    player.hand = index === 3 ? [cards[index]] : [];
  });
  return playCard({
    ...state,
    phase: "playing",
    currentPlayerNumber: 4,
    currentTrick: cards.slice(0, 3).map((card, i) => ({ playerNumber: i + 1, card })),
    completedTricks: 7,
    team1TricksWon: 3,
    team2TricksWon: 4,
    team1TrickPoints: 70,
    team2TrickPoints: 71,
    team1MatchScore: 62,
    team2MatchScore: 100,
    ...overrides,
  }, 4, cards[3]);
}

test("Dosta: pad na zadnjem štihu završava meč i kad sirovi bodovi ne dosežu cilj", () => {
  const result = finishTrick();
  assert.equal(result.phase, "finished");
  assert.equal(result.matchWinnerTeam, 2);
  assert.deepEqual([result.team1MatchScore, result.team2MatchScore], [62, 262]);
  assert.deepEqual(result.roundHistory.at(-1), { roundNumber: 1, team1: 0, team2: 162 });
});

test("Dosta: ekipa koja pada prelazi cilj tek u zadnjem štihu i gubi meč", () => {
  const result = finishTrick({
    callingTeam: 2,
    trumpCallerPlayerNumber: 2,
    team1MatchScore: 42,
    team2MatchScore: 130,
    team1TrickPoints: 86,
    team2TrickPoints: 55,
  });
  assert.equal(result.matchWinnerTeam, 1);
  assert.deepEqual([result.team1MatchScore, result.team2MatchScore], [204, 130]);
});

for (const gameType of ["dosta", "prolaz"]) {
  test(gameType + ": provjera cilja prije osmog štiha", () => {
    const result = finishTrick({ completedTricks: 6, team2TricksWon: 3, team2MatchScore: 125 }, gameType);
    assert.equal(result.phase, gameType === "dosta" ? "finished" : "playing");
    assert.equal(result.matchWinnerTeam, gameType === "dosta" ? 2 : null);
    assert.equal(result.team2MatchScore, gameType === "dosta" ? 207 : 125);
  });
}

test("Najave daju samo bodove, a prikaz zvanja samo karte pobjedničkog tima", () => {
  const view = createPlayerGameView(new TurnTimerManager(), () => new Set());
  let state = deal();
  const sequence = ["7", "8", "9"].map(rank => ({ suit: "clubs", rank }));
  const four = ["clubs", "hearts", "diamonds", "spades"].map(suit => ({ suit, rank: "K" }));
  state.players[0].hand = sequence;
  state.players[1].hand = four;
  state = submitDeclarations(state, 1, sequence);
  state = submitDeclarations(state, 2, four);
  const before = view(state, "c");
  assert.deepEqual(before.declarationAnnouncements.map(a => a.points), [[20], [100]]);
  assert.deepEqual(before.activeDeclarations, []);
  assert.equal(before.declarationResult, null);
  assert.deepEqual(before.players[0].hand, []);
  state = submitDeclarations(submitDeclarations(state, 3, []), 4, []);
  const after = view(state, "c");
  assert.deepEqual(after.activeDeclarations.map(d => d.cards), [four]);
  for (const snapshot of [before, after]) {
    for (const key of ["declaredSequences", "declaredFourOfAKind", "pendingDeclarations", "declarationHands"]) {
      assert.equal(key in snapshot, false, key);
    }
  }
});
