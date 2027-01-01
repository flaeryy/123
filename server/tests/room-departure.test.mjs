import assert from "node:assert/strict";
import test from "node:test";
import { pool } from "../src/db/index.ts";
import { roomManager } from "../src/rooms/room-manager.ts";
import { createRoomCleanupService } from "../src/services/room-cleanup.service.ts";
import { createGameTimerService } from "../src/services/game-timer.service.ts";

function setup(t, hostSeat = 1) {
  const room = roomManager.createRoom("a", 1, "Ana", false);
  t.after(() => roomManager.closeRoom(room.code));
  for (const [id, userId] of [["b", 2], ["c", 3], ["d", 4]]) {
    roomManager.joinRoom(id, userId, id, room.code, 1);
  }
  if (hostSeat !== 1) roomManager.swapPlayers("a", 0, hostSeat - 1);
  for (const p of room.players) roomManager.setReady(p.id, true);
  roomManager.startGame("a");

  // Provjeri i SQL parametre bez spajanja na stvarnu bazu.
  const queries = [];
  const query = async (config, values) => {
    const text = config.text ?? config;
    queries.push({ text, values });
    return { rows: text.startsWith("select") ? [[42, "playing"]] : [] };
  };
  t.mock.method(pool, "query", query);
  t.mock.method(pool, "connect", async () => ({ query, release() {} }));

  const events = [];
  const emit = (event, data) => events.push({ event, data });
  const io = { emit, to: () => ({ emit }) };
  const state = {
    roomCode: room.code, phase: "playing", currentPlayerNumber: hostSeat,
    matchSettings: { turnDuration: 15 }, activeDeclarations: [],
    players: room.players.map(p => ({ socketId: p.id, playerNumber: p.seat })),
  };
  const activeGames = new Map([[room.code, state]]);
  const socketUsers = new Map(room.players.map(p => [p.id, p.userId]));
  const pendingRoomOperations = new Set();
  const cleanup = createRoomCleanupService(io, {
    activeGames, socketUsers, pendingRoomOperations,
    stopTurnTimer: code => timers.stopTurnTimer(code),
    roomWithIpWarnings: value => value,
  });
  const client = { id: "a", leave: code => emit("leave", code), emit: (name, data) => emit("private:" + name, data) };
  const timers = createGameTimerService({
    activeGames, pendingTrickResolutions: new Set(), pendingDeclarationReveals: new Set(),
    onTimeout: id => cleanup.removeRoomMember(id, client, "timeout"),
    broadcastAvailablePlayers: () => {},
  });
  return { room, state, timers, cleanup, events, queries, activeGames, socketUsers, pendingRoomOperations };
}

for (const seat of [1, 2, 3, 4]) {
  test("Istek vremena domaćina na mjestu " + seat + " ostavlja partnera kao admina", async t => {
    const { room, state, timers, events, queries, activeGames, socketUsers, pendingRoomOperations } = setup(t, seat);
    const partner = room.players.find(p => Math.abs(p.seat - seat) === 2);
    const remaining = room.players.filter(p => p.id !== "a").map(p => [p.id, p.seat]);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    timers.syncTurnTimer(state);
    t.mock.timers.tick(15000);
    await new Promise(resolve => setImmediate(resolve));

    assert.equal(roomManager.getRoom(room.code), room);
    assert.equal(room.status, "waiting");
    assert.equal(room.isPublic, false);
    assert.deepEqual(room.players.map(p => [p.id, p.seat]), remaining);
    assert.deepEqual(room.players.filter(p => p.isHost), [partner]);
    assert.ok(room.players.every(p => !p.isReady));
    assert.equal(socketUsers.size, 3);
    assert.equal(activeGames.size + pendingRoomOperations.size, 0);
    assert.equal(events.filter(e => e.event === "game_aborted").length, 1);
    const aborted = events.find(e => e.event === "game_aborted").data;
    assert.equal(aborted.reason, "timeout");
    assert.equal(aborted.message, "Partija je prekinuta zbog neaktivnosti igrača Ana.");
    assert.equal(events.find(e => e.event === "private:turn_timeout").data.message, aborted.message);
    assert.ok(!events.some(e => e.event === "room_closed" || e.event === "turn_timeout"));
    assert.ok(queries.some(q => q.text.startsWith('delete from "game_players"') && q.values.at(-1) === 1));
    assert.ok(queries.some(q => q.values?.[0] === true && q.values.at(-1) === partner.userId));
    assert.ok(queries.some(q => q.values?.[0] === "waiting"));
    assert.equal(queries.filter(q => q.text.startsWith('update "users"')).length, 1);

    roomManager.joinRoom("e", 5, "Eva", room.code, 1);
    assert.equal(room.players.find(p => p.id === "e").seat, seat);
    for (const p of room.players) roomManager.setReady(p.id, true);
    assert.equal(roomManager.startGame(partner.id).status, "playing");
  });
}

test("Odlazak igrača zadržava admina, a ponovljeni odlazak nema učinka", async t => {
  const { cleanup, room, events } = setup(t);
  assert.equal(await cleanup.removeRoomMember("b"), true);
  assert.equal(events.find(e => e.event === "game_aborted").data.reason, "leave");
  assert.equal(await cleanup.removeRoomMember("b"), false);
  assert.equal(room.status, "waiting");
  assert.deepEqual(room.players.filter(p => p.isHost).map(p => p.id), ["a"]);
  assert.equal(events.filter(e => e.event === "game_aborted").length, 1);
  assert.equal(events.some(e => e.event === "room_closed"), false);
});

test("Ručni izlazak domaćina ostavlja mjesto nasuprot partneru praznim", async t => {
  const { cleanup, room } = setup(t);
  await cleanup.removePlayerFromRoom({ id: "a", leave: () => {} });
  assert.equal(room.players.find(p => p.isHost).seat, 3);
  assert.deepEqual(room.players.map(p => p.seat), [2, 3, 4]);
});

test("Istek vremena običnog igrača ne mijenja domaćina", async t => {
  const { cleanup, room, events } = setup(t);
  await cleanup.removeRoomMember("c", undefined, "timeout");
  assert.deepEqual(room.players.map(p => p.seat), [1, 3, 4]);
  assert.equal(room.players.find(p => p.isHost).id, "a");
  assert.equal(events.find(e => e.event === "game_aborted").data.room.code, room.code);
});

test("Bez partnera ostaje jedan admin, prazna soba se briše", async t => {
  const { room, cleanup } = setup(t);
  for (const id of ["b", "a", "c"]) {
    await cleanup.removeRoomMember(id);
    assert.equal(room.players.filter(p => p.isHost).length, 1);
  }
  await cleanup.removeRoomMember("d");
  assert.equal(roomManager.getRoom(room.code), undefined);
});
