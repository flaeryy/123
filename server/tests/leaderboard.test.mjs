import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { pool } from "../src/db/index.ts";
import { registerPublicRoutes } from "../src/routes/public.routes.ts";

function setup(t, query) {
  t.mock.method(pool, "query", query);
  const app = Fastify();
  registerPublicRoutes(app, () => 0);
  t.after(() => app.close());
  return params => app.inject("/leaderboard?" + params);
}

test("Top 5 i četiri stranice dijele ograničeni upit za najviše 100 igrača", async t => {
  let queries = 0;
  const get = setup(t, async (_, values) => {
    queries++;
    const limit = values.at(-1);
    return { rows: Array.from({ length: limit }, (_, i) => ["Igrač " + (i + 1), 1, 200 - i]) };
  });
  const preview = (await get("period=all&preview=1")).json();
  assert.equal(preview.players.length, 5);
  for (let page = 0; page < 4; page++) {
    const data = (await get("page=" + page)).json();
    assert.equal(data.players.length, 25);
    assert.equal(data.players[24].username, "Igrač " + (page + 1) * 25);
    assert.equal(data.hasMore, page < 3);
  }
  for (const invalid of ["page=4", "page=-1", "page=1.5", "period=weekly"]) {
    assert.equal((await get(invalid)).statusCode, 400);
  }
  assert.equal(queries, 1);
});

test("Mjesečna lista prelazi na novi mjesec u ponoć u Zagrebu čak i uz aktivnu predmemoriju", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-03-31T21:59:59Z") });
  const months = [];
  const get = setup(t, async (_, values) => {
    if (values[0] !== "finished") return { rows: [["Ana", 1, 51]] };
    months.push(values[1]);
    return { rows: months.length === 1 ? [["Ana", 1, "7"]] : [] };
  });
  assert.equal((await get("period=monthly")).json().players[0].wins, 7);
  assert.equal((await get("period=all")).json().players[0].wins, 51);
  t.mock.timers.tick(1000);
  assert.deepEqual((await get("period=monthly")).json().players, []);
  assert.deepEqual(months, ["2026-03-01", "2026-04-01"]);
});
