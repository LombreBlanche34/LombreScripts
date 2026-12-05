// ==UserScript==
// @name         No Skins
// @author       Lombre_Blanche
// @version      1.0.1
// @description  Everyone shows default skins (weapons, hats, faces, dyes...), on your screen only. Settings: lombreModules.js
// @run-at       document-start
// @priority     10
// ==/UserScript==

// How: when you join a game, the server sends the game settings. One of them is "noCosm", the
// "No Cosmetics" option hosts can tick in custom games. This script turns it on in that message
// before the game reads it, so the game itself draws every player with default skins.
// Nothing is sent to the server: it only changes what your client shows.

(function () {
    "use strict";

    const kuteCtx = (this && this !== window && typeof this === "object") ? this : null;
    const console = (kuteCtx && kuteCtx._console) || window.console;

    const NAME = "noSkins.js";
    const VERSION = "1.0.1";
    const TAG = "[LombreScripts] [noSkins.js]";
    const PREFIX = "lombre_no_skins_";
    const VERSION_URL = "https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/versions/noSkins.txt";
    const info = (...a) => console.log(TAG, ...a);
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
        if (window.__lombreNoSkinsUnload === unload) delete window.__lombreNoSkinsUnload;
        info("Unloaded");
    }
    if (typeof window.__lombreNoSkinsUnload === "function") {
        try { window.__lombreNoSkinsUnload(); } catch (e) { }
    }
    window.__lombreNoSkinsUnload = unload;
    if (kuteCtx) kuteCtx.unload = unload;

    // ---------- settings ----------
    if (localStorage.getItem(PREFIX + "status") === null) localStorage.setItem(PREFIX + "status", "true");
    localStorage.setItem(PREFIX + "version", VERSION);
    const enabled = () => localStorage.getItem(PREFIX + "status") !== "false"; // read on each game join

    // ---------- the "init" message: ["init", ..., { ...settings, noCosm: false, ... }] in msgpack ----------
    const INIT = [0xa4, 0x69, 0x6e, 0x69, 0x74];             // fixstr "init"
    const NO_COSM = [0xa6, 0x6e, 0x6f, 0x43, 0x6f, 0x73, 0x6d]; // fixstr "noCosm"
    const FALSE = 0xc2, TRUE = 0xc3;
    let applied = 0;

    const bytesAt = (u, at, bytes) => {
        for (let j = 0; j < bytes.length; j++) if (u[at + j] !== bytes[j]) return false;
        return true;
    };

    /** Flips noCosm to true inside an "init" message (same size, edited in place). */
    function patch(data) {
        if (!(data instanceof ArrayBuffer) || data.byteLength < 100 || !enabled()) return;
        const u = new Uint8Array(data);
        let isInit = false;
        for (let i = 0; i < 4 && !isInit; i++) isInit = bytesAt(u, i, INIT); // after the array header
        if (!isInit) return;
        const end = u.length - NO_COSM.length;
        for (let i = 6; i < end; i++) {
            if (u[i] === 0xa6 && bytesAt(u, i, NO_COSM)) {
                const at = i + NO_COSM.length;
                if (u[at] === FALSE) {
                    u[at] = TRUE;
                    applied++;
                    info("Skins hidden for this game");
                }
                return;
            }
        }
    }

    // ---------- hook the game socket's message handlers ----------
    const proto = WebSocket.prototype;
    const onmessage = Object.getOwnPropertyDescriptor(proto, "onmessage");
    const addEventListener = proto.addEventListener;
    const removeEventListener = proto.removeEventListener;
    const wrapped = new WeakMap(); // original listener -> wrapper

    const originals = new WeakMap(); // wrapper -> original listener

    const wrap = (fn) => {
        let w = wrapped.get(fn);
        if (!w) {
            w = function (event) {
                if (!stopped) patch(event && event.data);
                return fn.apply(this, arguments);
            };
            wrapped.set(fn, w);
            originals.set(w, fn);
        }
        return w;
    };

    Object.defineProperty(proto, "onmessage", {
        configurable: true,
        enumerable: onmessage.enumerable,
        get() { // gives back the game's own function, not the wrapper
            const current = onmessage.get.call(this);
            return (current && originals.get(current)) || current;
        },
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
    info(`v${VERSION} ready (${enabled() ? "on" : "off"}, applies when you join a game)`);
    // the shared menu (lombreModules.js) loads at document-end: check for updates once it is there
    let tries = 0, timer = 0;
    (function waitMenu() {
        if (stopped) return;
        if (ui()) return ui().checkUpdate(NAME, VERSION, VERSION_URL);
        if (++tries < 120) timer = setTimeout(waitMenu, 500);
    })();
    teardown.push(() => clearTimeout(timer));
    window.__lombreNoSkinsApplied = () => applied; // for debugging: games where skins were hidden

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
