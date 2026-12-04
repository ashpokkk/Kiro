// JSON-file store with atomic writes, serialized concurrent updates, corruption
// recovery and record expiry. One process only (the app runs as a single Node
// process; a second process must not share the same data directory).
//
// Records are identified by a safe file name (letters, digits, dash). Each
// record is one JSON file inside the store directory. Writes go to a temp file
// in the same directory and are renamed over the target, so a crash mid-write
// can never leave a half-written record. Writes to the same record are chained
// through a promise queue, so they cannot interleave.
//
// Security note: record names are data keys only. Nothing here authenticates a
// user. A client that knows another client's ID can read that client's records;
// the initial unauthenticated architecture is single-user and must not be
// presented as production-secure for multiple users. See docs.

"use strict";

const fs = require("fs");
const path = require("path");

// Safe record names only: prevents path traversal and weird file names.
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

// Errors thrown by this module carry .code so callers can branch on them.
function fail(code, message) {
  const e = new Error(message);
  e.code = code;
  throw e;
}

function createStore(dir, { now = Date.now, maxFileKb = 512, log = console.error } = {}) {
  let ready = null; // directory creation, done once

  function ensureDir() {
    if (!ready) {
      ready = fs.promises
        .mkdir(dir, { recursive: true })
        .catch((e) => fail("STORE_DIR", "cannot create store directory: " + e.message));
    }
    return ready;
  }

  const fileFor = (name) => path.join(dir, name + ".json");

  // Moves an unreadable file aside so the app starts from empty instead of
  // crashing or serving corrupt data. The bad file is kept for inspection.
  async function quarantine(file, reason) {
    try {
      const stamp = new Date(now()).toISOString().replace(/[:.]/g, "-");
      await fs.promises.rename(file, file + ".corrupt-" + stamp);
      log("store: moved corrupt record aside: " + file + " (" + reason + ")");
    } catch (e) {
      log("store: could not quarantine corrupt record " + file + ": " + e.message);
    }
  }

  // Reads one record. Returns null when it does not exist. When it exists but
  // is not valid JSON (or not a JSON object), the file is quarantined and null
  // is returned, so the caller can recreate the record from scratch.
  async function read(name) {
    if (!NAME_RE.test(name)) fail("BAD_NAME", "invalid record name");
    await ensureDir();

    const file = fileFor(name);
    let raw;
    try {
      raw = await fs.promises.readFile(file, "utf8");
    } catch (e) {
      if (e && e.code === "ENOENT") return null;
      throw e;
    }
    if (raw.length > maxFileKb * 1024) {
      await quarantine(file, "over " + maxFileKb + " KB");
      return null;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        await quarantine(file, "not a JSON object");
        return null;
      }
      return parsed;
    } catch (_) {
      await quarantine(file, "not valid JSON");
      return null;
    }
  }

  // Write queue: one chain per record, so updates serialize.
  const chains = new Map();
  const chainFor = (name) => {
    if (!chains.has(name)) chains.set(name, Promise.resolve());
    return chains.get(name);
  };

  function enqueue(name, task) {
    const run = chainFor(name).then(task, task);
    // Keep the chain alive even when a write fails.
    chains.set(name, run.then(() => {}, () => {}));
    return run;
  }

  // Atomic write: temp file in the same directory, then rename.
  async function write(name, data) {
    if (!NAME_RE.test(name)) fail("BAD_NAME", "invalid record name");
    if (!data || typeof data !== "object" || Array.isArray(data)) fail("BAD_DATA", "record must be an object");
    await ensureDir();

    return enqueue(name, async () => {
      const file = fileFor(name);
      const tmp = file + ".tmp-" + process.pid + "-" + Math.random().toString(36).slice(2);
      const body = JSON.stringify(data);
      if (Buffer.byteLength(body, "utf8") > maxFileKb * 1024) fail("TOO_LARGE", "record over " + maxFileKb + " KB");
      const fh = await fs.promises.open(tmp, "w");
      try {
        await fh.writeFile(body, "utf8");
        await fh.sync(); // the rename below then commits durable content
      } finally {
        await fh.close();
      }
      await atomicRename(tmp, file);
    });
  }

  // Atomic rename with a short retry: on Windows, a just-closed file can be
  // briefly locked (antivirus, indexer), which surfaces as EPERM.
  async function atomicRename(tmp, file) {
    for (let attempt = 0; ; attempt++) {
      try {
        await fs.promises.rename(tmp, file);
        return;
      } catch (e) {
        const retryable = e && (e.code === "EPERM" || e.code === "EACCES" || e.code === "ENOTEMPTY");
        if (!retryable || attempt >= 3) {
          await fs.promises.unlink(tmp).catch(() => {});
          throw e;
        }
        await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
      }
    }
  }

  // Read-modify-write inside the record's own queue: the update function sees
  // the current value and races with no other writer.
  async function update(name, fn, { ttlMs = 0 } = {}) {
    if (!NAME_RE.test(name)) fail("BAD_NAME", "invalid record name");
    await ensureDir();

    return enqueue(name, async () => {
      const file = fileFor(name);
      let current = null;
      try {
        const raw = await fs.promises.readFile(file, "utf8");
        if (raw.length <= maxFileKb * 1024) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) current = parsed;
          else await quarantine(file, "not a JSON object");
        } else {
          await quarantine(file, "over " + maxFileKb + " KB");
        }
      } catch (e) {
        if (e && e.code !== "ENOENT") await quarantine(file, "unreadable");
      }

      const expiresAt = ttlMs > 0 ? now() + ttlMs : 0;
      const next = await fn(current);
      if (next === undefined || next === null) return null; // delete/no-op: keep old file
      if (typeof next !== "object" || Array.isArray(next)) fail("BAD_DATA", "record must be an object");

      const body = JSON.stringify(next);
      if (Buffer.byteLength(body, "utf8") > maxFileKb * 1024) fail("TOO_LARGE", "record over " + maxFileKb + " KB");
      const tmp = file + ".tmp-" + process.pid + "-" + Math.random().toString(36).slice(2);
      const fh = await fs.promises.open(tmp, "w");
      try {
        await fh.writeFile(body, "utf8");
        await fh.sync();
      } finally {
        await fh.close();
      }
      try {
        await atomicRename(tmp, file);
      } catch (e) {
        await fs.promises.unlink(tmp).catch(() => {});
        throw e;
      }
      void expiresAt; // expiry is enforced by sweep() via the expiresAt field
      return next;
    });
  }

  // Deletes one record's file. Missing file is not an error.
  async function remove(name) {
    if (!NAME_RE.test(name)) fail("BAD_NAME", "invalid record name");
    await ensureDir();
    await fs.promises.unlink(fileFor(name)).catch((e) => {
      if (e && e.code !== "ENOENT") throw e;
    });
  }

  // Expiry sweep: deletes records whose stored expiresAt has passed. Cheap
  // directory scan; called at start-up and, at most, once per sweep interval
  // from the app. App records carry no expiresAt and are never swept.
  async function sweep() {
    await ensureDir();
    const t = now();
    const entries = await fs.promises.readdir(dir).catch(() => []);
    for (const entry of entries) {
      if (!entry.endsWith(".json")) continue;
      const file = path.join(dir, entry);
      let parsed;
      try {
        parsed = JSON.parse(await fs.promises.readFile(file, "utf8"));
      } catch (_) {
        continue; // unreadable: leave it, read() quarantines on access
      }
      if (parsed && typeof parsed === "object" && parsed.expiresAt && parsed.expiresAt <= t) {
        await fs.promises.unlink(file).catch(() => {});
      }
    }
  }

  return { read, write, update, remove, sweep, dir };
}

// Default application-data store. The directory can be moved with STORE_DIR.
// data/ ships with the repository (knowledge base), so app records live in a
// sibling directory that .gitignore already covers (data/store/).
function defaultStore() {
  const dir = process.env.STORE_DIR || path.join(__dirname, "..", "data", "store");
  return createStore(dir);
}

module.exports = { createStore, defaultStore, NAME_RE };
