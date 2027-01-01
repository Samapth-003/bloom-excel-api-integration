#!/usr/bin/env node
import { createServer } from "node:http";
import { readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchAll } from "./src/api.js";
import { extension, open, save } from "./src/convert.js";

const HELP = `Bloom 22, Excel and API

  node cli.js prices.json prices.xlsx       convert between .json, .csv and .xlsx
  node cli.js https://host/v2/view out.xlsx  save every page of a Bloom view
  node cli.js link prices.json              a live link for Excel, on this computer only

link also takes an address. In Excel choose Data, From Web, and paste the link it prints.
Refresh in Excel reads the file or address again. Options: --port 8422
BLOOM_KEY in the environment is sent as the service key.`;

async function load(source) {
  if (/^https?:/i.test(source)) {
    const { records } = await fetchAll(source, { key: process.env.BLOOM_KEY });
    return [{ name: "Data", records }];
  }
  return open(basename(source), readFileSync(source));
}

/** Serves /data.csv, /data.json and /data.xlsx to programs on this computer. */
export function link(source) {
  return createServer(async (req, res) => {
    const end = (status, type, body) => {
      res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      res.end(req.method === "HEAD" ? undefined : body);
    };
    const text = "text/plain; charset=utf-8";
    // Another website could point its own name at this computer. Only local names may ask.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? "")) return end(403, text, "Use 127.0.0.1");
    if (req.method !== "GET" && req.method !== "HEAD") return end(405, text, "Read only");
    const type = /^\/data\.(csv|json|xlsx)$/.exec(req.url.split("?")[0])?.[1];
    if (!type) return end(404, text, "Use /data.csv, /data.json or /data.xlsx");
    try {
      const out = await save(type, await load(source), { source: basename(source), now: Date.now() });
      end(200, out.type, out.body);
    } catch (error) {
      end(502, text, error.code && error.name === "BloomError" ? error.message : "The data could not be read");
    }
  });
}

async function main(args) {
  const at = args.indexOf("--port");
  const port = at < 0 ? 8422 : Number(args.splice(at, 2)[1]);
  if (!args.length || args.includes("--help")) return console.log(HELP);
  if (args[0] === "link") {
    if (!args[1]) throw new Error("Name a file or address to link");
    await load(args[1]); // fail now, not when Excel asks
    const server = link(args[1]);
    await new Promise((done, fail) => server.once("error", fail).listen(port, "127.0.0.1", done));
    console.log("Excel link: http://127.0.0.1:" + server.address().port + "/data.csv\nKeep this window open. Ctrl+C stops it.");
    return;
  }
  const [from, to] = args;
  if (!to) throw new Error("Name the file to write, such as prices.xlsx");
  const same = (() => {
    try {
      return realpathSync(from) === realpathSync(to) && statSync(to).isFile();
    } catch {
      return false;
    }
  })();
  if (same) throw new Error("Choose a different name for the new file");
  const sheets = await load(from);
  const out = await save(extension(to), sheets, { source: basename(from), now: Date.now() });
  writeFileSync(to, out.body);
  const first = extension(to) !== "xlsx" && sheets.length > 1;
  console.log("Saved " + to + (first ? ". It holds the first of " + sheets.length + " sheets, " + sheets[0].name : ""));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
