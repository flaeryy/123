import test from "node:test";
import assert from "node:assert/strict";
import { advance, practiceDeal, registerPractice } from "../src/bots/practice.ts";
import { botMove, turn } from "../src/bots/strategy.ts";
import { createNextDeal } from "../src/game/game-engine.ts";
import { getLegalCards } from "../src/game/rules.ts";

test("100 mečeva do 201 s rotacijom djelitelja i valjanim potezima", () => {
  for (let n = 0; n < 100; n++) {
    let game = practiceDeal("human", "Bozo");
    let moves = 0;
    while (game.phase !== "finished") {
      assert(++moves < 1000);
      if (game.phase === "round_finished") {
        assert.equal(game.completedTricks, 8);
        const next = createNextDeal(game);
        assert.equal(next.dealerPlayerNumber, (game.dealerPlayerNumber % 4) + 1);
        game = next;
      } else if (game.activeDeclarations.length) game = { ...game, activeDeclarations: [] };
      else {
        const player = game.players[turn(game) - 1];
        const move = botMove(player, game);
        if (move.type === "play_card")
          assert(
            getLegalCards(
              player.hand,
              game.currentTrick[0]?.card.suit ?? null,
              game.trumpSuit,
              game.currentTrick,
            ).includes(move.card),
          );
        game = advance(game, move);
      }
    }
    assert(game.matchWinnerTeam);
  }
});
test("Testni scenariji čuvaju špil i omogućuju zvanja", () => {
  for (const name of ["bela", "run", "belot"]) {
    const game = advance(practiceDeal("a", "Bozo", name), { type: "choose_trump", trumpSuit: "hearts" });
    const player = game.players[0];
    assert.equal(new Set(game.players.flatMap((p) => p.hand.map((c) => c.rank + c.suit))).size, 32);
    const move = botMove(player, game);
    if (name === "run") assert(move.cards.length >= 4);
    if (name === "bela")
      assert(["Q", "K"].every((r) => player.hand.some((c) => c.suit === "hearts" && c.rank === r)));
    if (name === "belot") assert.equal(advance(game, move).matchWinnerTeam, 1);
  }
});
test("Trening je privatan, odbija tuđe poteze i zaustavlja se na izlazu", () => {
  const events = {},
    views = [];
  const socket = {
    id: "human",
    connected: true,
    data: { user: { username: "Bozo" } },
    on: (name, fn) => (events[name] = fn),
    emit: (name, v) => views.push(v),
  };
  registerPractice(
    socket,
    false,
    () => false,
    () => {},
  );
  assert.equal(events.practice_start, undefined);
  registerPractice(
    socket,
    true,
    () => false,
    () => {},
  );
  const ok = (r) => assert.equal(r.success, true, r.message);
  events.practice_start(ok);
  const start = views.at(-1);
  assert.equal(start.state.myHand.length, 6);
  assert.equal(start.hands.length, 0);
  assert(start.state.players.slice(1).every((p) => !p.hand.length));
  events.practice_action({ revision: start.revision, move: { type: "pass_trump" } }, ok);
  events.practice_action({ revision: start.revision, move: { type: "pass_trump" } }, (r) =>
    assert(!r.success),
  );
  events.practice_action({ move: { type: "stop" } }, ok);
  assert.equal(socket.data.practicing, false);
});
