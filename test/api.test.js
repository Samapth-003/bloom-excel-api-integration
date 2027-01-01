import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { fetchAll } from "../src/api.js";
import { fromJSON, open, save } from "../src/convert.js";
import { run } from "../src/index.js";
import { link } from "../cli.js";
import { parseManifest } from "../shared/bloom-core.js";
import { createService, listen } from "../shared/bloom-service.js";

const sample = JSON.parse(fs.readFileSync(new URL("../src/sample.json", import.meta.url), "utf8"));
const manifest = JSON.parse(fs.readFileSync(new URL("../bloom.json", import.meta.url), "utf8"));
const view = (o) => new Response(JSON.stringify(o));

test("reads every page, in order, with the key", async () => {
  const asked = [];
  const r = await fetchAll("https://x.test/v2/view?instrument=NSE%3AM%26M", {
    key: "k",
    fetcher: async (url, o) => {
      asked.push(url);
      assert.equal(o.headers.Authorization, "Bearer k");
      const offset = +new URL(url).searchParams.get("offset");
      return view({ mode: "sample", total: 3, more: offset < 2, records: [{ n: offset }] });
    },
  });
  assert.deepEqual(r.records, [{ n: 0 }, { n: 1 }, { n: 2 }]);
  assert.equal(r.sample, true);
  assert.equal(new URL(asked[2]).searchParams.get("instrument"), "NSE:M&M");
});
test("never returns part of the data", async () => {
  const from = (...pages) => fetchAll("https://x.test", { fetcher: async () => pages.shift() });
  await assert.rejects(from(view({ total: 2, more: true, records: [{}] }), view({ total: 3, records: [{}] })), { code: "CONFLICT" });
  await assert.rejects(from(view({ more: true, records: [] })), /empty page/);
  await assert.rejects(from(view({ a: 1 })), /list of records/);
  await assert.rejects(from(new Response("<html>")), /JSON/);
  await assert.rejects(from(new Response("", { status: 401 })), /key/);
  await assert.rejects(from(new Response("", { status: 500 })), /500/);
  await assert.rejects(fetchAll("ftp://x"), /https/);
  await assert.rejects(fetchAll("https://x.test", { fetcher: async () => { throw new TypeError("x"); } }), { code: "UNAVAILABLE" });
});
test("opens what it saves, in all three formats", async () => {
  const records = [{ symbol: "A", price: 10.5 }, { symbol: "B", price: -2 }];
  for (const type of ["xlsx", "csv", "json"]) {
    const { body } = await save(type, [{ name: "P", records }]);
    const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
    const [sheet] = await open("p." + type, bytes);
    assert.deepEqual(sheet.records.map((r) => Object.values(r)), [["A", 10.5], ["B", -2]], type);
  }
});
test("a workbook says where its data came from and marks samples", async () => {
  const { body } = await save("xlsx", [{ name: "Prices", records: sample.quotes }], { source: "X", now: 0 });
  const sheets = await open("a.xlsx", body);
  const about = Object.fromEntries(sheets.at(-1).records.map((r) => [r.Item, r.Value]));
  assert.equal(about.Source, "X");
  assert.match(about["Sample data"], /not real/);
});
test("JSON lists are found, others are refused", () => {
  assert.equal(fromJSON('{"records":[{"a":1}]}')[0].records.length, 1);
  assert.deepEqual(fromJSON('{"x":[{"a":1}],"y":[{"b":1}],"z":1}').map((s) => s.name), ["x", "y"]);
  for (const bad of ["{", "[]", "3", "null", "[1]"]) assert.throws(() => fromJSON(bad), { code: "INVALID_INPUT" });
});
test("old files and unknown types get a clear answer", async () => {
  await assert.rejects(open("a.xls", new Uint8Array()), /\.xlsx first/);
  await assert.rejects(open("a.pdf", new Uint8Array()), /Choose an/);
  await assert.rejects(open("a.csv", new Uint8Array()), /empty/);
});

test("the Excel link serves all formats to this computer only", async (t) => {
  const server = link(fileURLToPath(new URL("../src/sample.json", import.meta.url)));
  const port = await listen(server, 0);
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + port;
  const csv = await (await fetch(base + "/data.csv")).text();
  assert.match(csv, /^UID,Instrument/);
  assert.equal((await open("d.xlsx", new Uint8Array(await (await fetch(base + "/data.xlsx")).arrayBuffer())))[0].records.length, sample.quotes.length);
  assert.equal((await fetch(base + "/etc/passwd")).status, 404);
  assert.equal((await fetch(base + "/data.csv", { method: "POST" })).status, 405);
  const { request } = await import("node:http");
  const status = await new Promise((done) => request(base + "/data.csv", { headers: { Host: "evil.test" } }, (r) => done(r.resume().statusCode)).end());
  assert.equal(status, 403);
});
test("the manifest is valid and the service answers the gateway", async (t) => {
  parseManifest(manifest);
  const key = "k".repeat(40);
  const service = await createService({ manifest, rules: { run }, key });
  const port = await listen(service.server, 0);
  t.after(() => service.stop());
  const ask = (body) => fetch("http://127.0.0.1:" + port + "/v2/run", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify(body) });
  const ok = await (await ask({ quotes: [], news: sample.news })).json();
  assert.equal(ok.id, "22");
  assert.equal(ok.summary.rows, sample.news.length);
  assert.equal((await ask({})).status, 422);
});
