// ==UserScript==
// @name         Spawn Alert
// @author       Lombre_Blanche
// @version      1.0.1
// @description  Shows "<name> spawned" at the top of the screen when an enemy respawns. Name only, never where. Settings: lombreModules.js
// @run-at       document-start
// @priority     10
// ==/UserScript==

// How: the server sends a "0" message when players appear (msgpack: ["0", [player, player...], ...]).
// Each player is a block of fields: 1 = in-game id, 5 = name, 9 = team (null in FFA), 31 = account id.
// Your account id comes from the "a" message sent on load. The script only READS these messages,
// shows the name, and never uses the position that is in them.

(function () {
    "use strict";

    const kuteCtx = (this && this !== window && typeof this === "object") ? this : null;
    const console = (kuteCtx && kuteCtx._console) || window.console;

    const NAME = "spawnAlert.js";
    const VERSION = "1.0.1";
    const TAG = "[LombreScripts] [spawnAlert.js]";
    const PREFIX = "lombre_spawn_alert_";
    const VERSION_URL = "https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/versions/spawnAlert.txt";
    const DEBUG = localStorage.getItem("spawnAlert_debug") === "1";
    const info = (...a) => console.log(TAG, ...a);
    const debug = DEBUG ? info : () => { };
    const ui = () => window.LombreModules; // shared menu / notifications (lombreModules.js), optional

    // ---------- lifecycle: one copy per page, fully removable ----------
    const teardown = [];
    let stopped = false;
    function unload() {
        if (stopped) return;
        stopped = true;
        for (const fn of teardown.splice(0).reverse()) {
            try { fn(); } catch (e) { console.error(TAG, "unload step failed", e); }
        }
        if (window.__lombreSpawnAlertUnload === unload) delete window.__lombreSpawnAlertUnload;
        info("Unloaded");
    }
    if (typeof window.__lombreSpawnAlertUnload === "function") {
        try { window.__lombreSpawnAlertUnload(); } catch (e) { }
    }
    window.__lombreSpawnAlertUnload = unload;
    if (kuteCtx) kuteCtx.unload = unload;

    // ---------- settings ----------
    const DEFAULTS = { status: true, display_time: 2000, text_color: "#ff5c5c", text_size: 22 };
    function initStorage() {
        localStorage.setItem(PREFIX + "version", VERSION);
        for (const [name, value] of Object.entries(DEFAULTS)) {
            if (localStorage.getItem(PREFIX + name) === null) localStorage.setItem(PREFIX + name, JSON.stringify(value));
        }
    }
    let cfg;
    function loadConfig() {
        const get = (name) => {
            const raw = localStorage.getItem(PREFIX + name);
            try { return raw === null ? DEFAULTS[name] : JSON.parse(raw); } catch (e) { return raw; }
        };
        const num = (name) => { const v = parseFloat(get(name)); return Number.isFinite(v) ? v : DEFAULTS[name]; };
        cfg = {
            enabled: get("status") !== false,
            time: Math.max(300, num("display_time")),
            color: String(get("text_color") || DEFAULTS.text_color),
            size: Math.min(60, Math.max(10, num("text_size")))
        };
    }
    const onSettings = (e) => {
        const key = e.detail && e.detail.key;
        if (key && !key.startsWith(PREFIX)) return;
        initStorage();
        loadConfig();
    };
    window.addEventListener("lombre-settings", onSettings);
    teardown.push(() => window.removeEventListener("lombre-settings", onSettings));
    initStorage();
    loadConfig();

    // ---------- minimal msgpack reader (only what the game sends) ----------
    function decode(u) {
        const view = new DataView(u.buffer, u.byteOffset, u.byteLength);
        const text = new TextDecoder();
        let pos = 0;
        const str = (n) => { const s = text.decode(u.subarray(pos, pos + n)); pos += n; return s; };
        const arr = (n) => { const a = new Array(n); for (let i = 0; i < n; i++) a[i] = read(); return a; };
        const map = (n) => { const o = {}; for (let i = 0; i < n; i++) { const k = read(); o[k] = read(); } return o; };
        function read() {
            const b = u[pos++];
            if (b <= 0x7f) return b;
            if (b >= 0xe0) return b - 0x100;
            if ((b & 0xe0) === 0xa0) return str(b & 0x1f);
            if ((b & 0xf0) === 0x90) return arr(b & 0x0f);
            if ((b & 0xf0) === 0x80) return map(b & 0x0f);
            let v;
            switch (b) {
                case 0xc0: return null;
                case 0xc2: return false;
                case 0xc3: return true;
                case 0xc4: v = u[pos]; pos += 1 + v; return null;                  // bin: skipped
                case 0xc5: v = view.getUint16(pos); pos += 2 + v; return null;
                case 0xc6: v = view.getUint32(pos); pos += 4 + v; return null;
                case 0xca: v = view.getFloat32(pos); pos += 4; return v;
                case 0xcb: v = view.getFloat64(pos); pos += 8; return v;
                case 0xcc: return u[pos++];
                case 0xcd: v = view.getUint16(pos); pos += 2; return v;
                case 0xce: v = view.getUint32(pos); pos += 4; return v;
                case 0xcf: v = Number(view.getBigUint64(pos)); pos += 8; return v;
                case 0xd0: return view.getInt8(pos++);
                case 0xd1: v = view.getInt16(pos); pos += 2; return v;
                case 0xd2: v = view.getInt32(pos); pos += 4; return v;
                case 0xd3: v = Number(view.getBigInt64(pos)); pos += 8; return v;
                case 0xd9: v = u[pos++]; return str(v);
                case 0xda: v = view.getUint16(pos); pos += 2; return str(v);
                case 0xdb: v = view.getUint32(pos); pos += 4; return str(v);
                case 0xdc: v = view.getUint16(pos); pos += 2; return arr(v);
                case 0xdd: v = view.getUint32(pos); pos += 4; return arr(v);
                case 0xde: v = view.getUint16(pos); pos += 2; return map(v);
                case 0xdf: v = view.getUint32(pos); pos += 4; return map(v);
                default: throw new Error("msgpack type " + b.toString(16));
            }
        }
        return read();
    }

    /** Message name without decoding everything: array header, then a short string. */
    function messageType(u) {
        let i = 0;
        if ((u[0] & 0xf0) === 0x90) i = 1; else if (u[0] === 0xdc) i = 3; else return null;
        const b = u[i];
        if ((b & 0xe0) !== 0xa0) return null;
        const n = b & 0x1f;
        if (n === 0 || n > 6) return null;
        let s = "";
        for (let j = 1; j <= n; j++) s += String.fromCharCode(u[i + j]);
        return s;
    }

    // ---------- game state ----------
    const F = { ID: 1, NAME: 5, TEAM: 9, NAME_AGAIN: 28, ACCOUNT: 31 }; // field positions in a player block
    let myAccount = null;  // from "a"
    let myTeam;            // from my own block (undefined until I spawn once)

    /** Several players can come in one message: finds where the 2nd block starts (key, id, ..., name twice). */
    function blockSize(p) {
        for (let i = F.ACCOUNT + 1; i < p.length; i++) {
            if (typeof p[i] === "string" && p[i].length === p[0].length && typeof p[i + F.ID] === "number"
                && typeof p[i + F.NAME] === "string" && p[i + F.NAME] === p[i + F.NAME_AGAIN]) return i;
        }
        return p.length;
    }

    function onPlayers(p) {
        if (!Array.isArray(p) || typeof p[0] !== "string") return;
        const size = blockSize(p);
        const players = [];
        for (let i = 0; i + F.ACCOUNT < p.length; i += size) players.push(p.slice(i, i + size));
        const mine = players.find(r => myAccount !== null && r[F.ACCOUNT] === myAccount);
        if (mine) { myTeam = mine[F.TEAM]; debug("My spawn, team", myTeam); return; } // my own spawn: everyone already alive
        for (const r of players) {
            const name = r[F.NAME], team = r[F.TEAM];
            if (typeof name !== "string") continue;
            const enemy = team === null || team === undefined || (myTeam !== undefined && myTeam !== null && team !== myTeam);
            debug(`Spawn ${name} team ${team} (mine ${myTeam}) -> ${enemy ? "enemy" : "skip"}`);
            if (enemy && cfg.enabled) show(name);
        }
    }

    function onMessage(data) {
        if (stopped || !(data instanceof ArrayBuffer) || data.byteLength < 4) return;
        const u = new Uint8Array(data);
        const type = messageType(u);
        if (type !== "0" && type !== "a" && type !== "init") return;
        try {
            const msg = decode(u);
            if (type === "0") onPlayers(msg[1]);
            else if (type === "a") myAccount = typeof msg[2] === "number" ? msg[2] : myAccount;
            else myTeam = undefined; // new game
        } catch (e) { debug("Unreadable message", e); }
    }

    // ---------- display ----------
    let box = null;
    function container() {
        if (box && box.isConnected) return box;
        box = document.createElement("div");
        box.id = "lombreSpawnAlert";
        box.style.cssText = "position:fixed;top:14%;left:50%;transform:translateX(-50%);z-index:2147483000;" +
            "display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;";
        (document.body || document.documentElement).appendChild(box);
        return box;
    }
    function show(name) {
        if (!document.body) return;
        const line = document.createElement("div");
        line.textContent = `${name} spawned`;
        line.style.cssText = `color:${cfg.color};font-size:${cfg.size}px;font-weight:700;font-family:inherit;` +
            "text-shadow:0 0 4px #000,0 0 2px #000;transition:opacity .3s;opacity:1;white-space:nowrap;";
        const c = container();
        c.appendChild(line);
        while (c.children.length > 5) c.firstChild.remove();
        setTimeout(() => { line.style.opacity = "0"; setTimeout(() => line.remove(), 300); }, cfg.time);
    }
    teardown.push(() => box && box.remove());

    // ---------- hook the game socket's message handlers (read only) ----------
    const proto = WebSocket.prototype;
    const onmessage = Object.getOwnPropertyDescriptor(proto, "onmessage");
    const addEventListener = proto.addEventListener;
    const removeEventListener = proto.removeEventListener;
    const wrapped = new WeakMap(), originals = new WeakMap();
    const wrap = (fn) => {
        let w = wrapped.get(fn);
        if (!w) {
            w = function (event) {
                const result = fn.apply(this, arguments); // the game first, then us
                try { onMessage(event && event.data); } catch (e) { }
                return result;
            };
            wrapped.set(fn, w);
            originals.set(w, fn);
        }
        return w;
    };
    Object.defineProperty(proto, "onmessage", {
        configurable: true,
        enumerable: onmessage.enumerable,
        get() { const current = onmessage.get.call(this); return (current && originals.get(current)) || current; },
        set(fn) { onmessage.set.call(this, typeof fn === "function" ? wrap(fn) : fn); }
    });
    proto.addEventListener = function (type, fn, options) {
        if (type === "message" && typeof fn === "function") return addEventListener.call(this, type, wrap(fn), options);
        return addEventListener.apply(this, arguments);
    };
    proto.removeEventListener = function (type, fn, options) {
        if (type === "message" && typeof fn === "function" && wrapped.has(fn)) return removeEventListener.call(this, type, wrapped.get(fn), options);
        return removeEventListener.apply(this, arguments);
    };
    teardown.push(() => {
        Object.defineProperty(proto, "onmessage", onmessage);
        if (proto.addEventListener !== addEventListener) proto.addEventListener = addEventListener;
        if (proto.removeEventListener !== removeEventListener) proto.removeEventListener = removeEventListener;
    });

    // ---------- start ----------
    info(`v${VERSION} ready${cfg.enabled ? "" : " (disabled in the Modules menu)"}`);
    let tries = 0, timer = 0;
    (function waitMenu() {
        if (stopped) return;
        if (ui()) {
            ui().defineRanges({ [PREFIX + "display_time"]: [500, 6000, 100], [PREFIX + "text_size"]: [10, 60, 1] });
            return ui().checkUpdate(NAME, VERSION, VERSION_URL);
        }
        if (++tries < 120) timer = setTimeout(waitMenu, 500);
    })();
    teardown.push(() => clearTimeout(timer));

    // ---------- lombreModules.js missing: one notice for all the scripts, can be turned off for good ----------
    // (the key does not start with "lombre_", so it never shows up in the Modules menu)
    const noModulesTimer = setTimeout(function warnNoModules() {
        const HIDE_KEY = "lombreScripts_hideModulesWarning";
        if (stopped || window.LombreModules || window.__lombreModulesWarned || localStorage.getItem(HIDE_KEY) === "1") return;
        if (!document.body) return;
        window.__lombreModulesWarned = true;
        const box = document.createElement("div");
        box.id = "lombreModulesWarning";
        box.style.cssText = "position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483000;max-width:520px;" +
            "background:#1a1a1a;color:#fff;border:1px solid #ff9800;border-radius:8px;padding:14px 18px;font:14px/1.45 sans-serif;" +
            "box-shadow:0 10px 30px rgba(0,0,0,.5);pointer-events:auto";
        box.innerHTML = `<div style="font-weight:700;margin-bottom:6px;color:#ff9800">LombreScripts: lombreModules.js is missing</div>
            <div>The scripts still work, but without it you can't change their settings (the <b>Modules</b> menu)
            and you won't see update messages. Run the installer again to add it.</div>
            <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
                <button data-a="how" style="background:#2196F3">How to install</button>
                <button data-a="ok" style="background:#555">OK</button>
                <button data-a="never" style="background:#444">Don't show again</button>
            </div>`;
        for (const b of box.querySelectorAll("button")) b.style.cssText += ";color:#fff;border:none;padding:8px 14px;border-radius:4px;cursor:pointer;font-size:13px";
        for (const type of ["mousedown", "mouseup", "pointerdown", "pointerup", "keydown", "keyup"]) box.addEventListener(type, e => e.stopPropagation());
        box.addEventListener("click", (e) => {
            e.stopPropagation();
            const a = e.target.dataset && e.target.dataset.a;
            if (a === "how") window.open("https://github.com/LombreBlanche34/LombreScripts#install-1-minute", "_blank");
            if (a === "never") localStorage.setItem(HIDE_KEY, "1");
            if (a === "ok" || a === "never") box.remove();
        });
        document.body.appendChild(box);
        if (document.pointerLockElement) document.exitPointerLock();
        info("lombreModules.js is missing: settings menu and update messages are off");
    }, 15000);
    teardown.push(() => clearTimeout(noModulesTimer));
}).call(this);
