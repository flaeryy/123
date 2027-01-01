import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db/index.ts";
import { roomManager } from "../src/rooms/room-manager.ts";
import { registerChatHandlers, getRoomChatHistory } from "../src/sockets/chat.handlers.ts";

test("chat follows a live room, never a reused code", async (t) => {
  let send, id = 0, emitted = 0;
  t.mock.method(db, "insert", () => ({
    values: values => ({
      returning: async () => [{ ...values, id: ++id, createdAt: new Date() }],
    }),
  }));
  const room = roomManager.createRoom("a", 1, "Ana");
  t.after(() => roomManager.closeRoom(room.code));
  registerChatHandlers(
    { to: () => ({ emit: () => emitted++ }) },
    { id: "a", on: (_, handler) => { send = handler; } },
    { userId: 1, username: "Ana" },
  );
  for (let i = 0; i < 51; i++) await send({ message: String(i) });
  roomManager.returnToLobby(room.code);
  const history = getRoomChatHistory(roomManager.getRoom(room.code));
  assert.equal(history.length, 50);
  assert.equal(history[0].message, "50");
  assert.deepEqual(getRoomChatHistory({ ...room }), []);
  const pending = send({ message: "late" });
  roomManager.closeRoom(room.code);
  await pending;
  assert.equal(emitted, 51);
});

test("user index follows reconnect, departure and closure", (t) => {
  const room = roomManager.createRoom("a", 1, "Ana");
  t.after(() => roomManager.closeRoom(room.code));
  roomManager.joinRoom("b", 2, "Bozo", room.code, 1);
  assert.throws(() => roomManager.createRoom("c", 2, "Bozo"));
  roomManager.reconnectPlayer(2, "b", "c");
  assert.equal(roomManager.getUserRoom(2), roomManager.getPlayerRoom("c"));
  roomManager.leaveRoom("c");
  assert.equal(roomManager.getUserRoom(2), undefined);
  assert.equal(roomManager.getUserRoom(1), room);
  roomManager.closeRoom(room.code);
  assert.equal(roomManager.getUserRoom(1), undefined);
});
