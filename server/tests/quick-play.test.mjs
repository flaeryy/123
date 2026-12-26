import assert from "node:assert/strict";
import test from "node:test";
import { roomManager } from "../src/rooms/room-manager.ts";

test("Brza igra bira najpuniju dostupnu sobu, zatim najstariju", () => {
  const first = roomManager.createRoom("a", 1, "Ana");
  const second = roomManager.createRoom("b", 2, "Bozo");
  first.createdAt = new Date(0);
  const pick = (...pending) => roomManager.quickRoom(1, new Set(pending));
  assert.equal(pick(), first);
  roomManager.joinRoom("c", 3, "Ivo", second.code, 1, 1);
  assert.equal(pick(), second);
  assert.equal(pick(second.code), first);
  assert.equal(pick(first.code, second.code), undefined);
  roomManager.createRoom("d", 4, "Pero", false);
  roomManager.createRoom("e", 5, "Luka", true, 4, 4);
  first.status = "playing";
  roomManager.joinRoom("f", 6, "Mia", second.code, 1, 1);
  roomManager.joinRoom("g", 7, "Jura", second.code, 1, 1);
  assert.equal(pick(), undefined);
  assert.equal(roomManager.quickRoom(4, new Set()).minRating, 4);
  assert.ok(second.players.every(player => !player.isReady));
});
