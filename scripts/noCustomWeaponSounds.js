// ==UserScript==
// @name         No Custom Weapon Sounds
// @author       Lombre_Blanche
// @version      1.1.2
// @description  Default weapon sounds (or the loaded mod's) instead of skin sounds, for you and/or enemies. Settings: lombreModules.js
// @run-at       document-end
// @priority     10
// ==/UserScript==

(function () {
    "use strict";

    // Kute (crankshaft-style) calls the script with `this` = { _console, _css, settings, unload }.
    const kuteCtx = (this && this !== window && typeof this === "object") ? this : null;
    const console = (kuteCtx && kuteCtx._console) || window.console;

    const NAME = "no_custom-weapon-sounds.js";
    const VERSION = "1.1.2";
    const TAG = "[LombreScripts] [no_customWeaponSounds.js]";
    const PREFIX = "lombre_no_customWeaponSounds_";
    const VERSION_URL = "https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/versions/noCustomWeaponSounds.txt";
    const DEBUG = localStorage.getItem("noCustomWeaponSounds_debug") === "1"; // "1" -> log every replacement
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
        if (window.__lombreNoCustomSoundsUnload === unload) delete window.__lombreNoCustomSoundsUnload;
        info("Unloaded");
    }
    if (typeof window.__lombreNoCustomSoundsUnload === "function") {
        try { window.__lombreNoCustomSoundsUnload(); } catch (e) { }
    }
    window.__lombreNoCustomSoundsUnload = unload;
    if (kuteCtx) kuteCtx.unload = unload;

    function waitFor(check, cb, ms) {
        let id = 0;
        const tick = () => {
            if (stopped) return;
            const value = check();
            if (value) cb(value);
            else id = setTimeout(tick, ms);
        };
        teardown.push(() => clearTimeout(id));
        tick();
    }

    // ---------- settings (same localStorage keys as the original script) ----------
    const DEFAULTS = { status: true, my_weapons: true, ennemi_weapons: true };

    function initStorage() {
        localStorage.setItem(PREFIX + "version", VERSION);
        for (const [name, value] of Object.entries(DEFAULTS)) {
            if (localStorage.getItem(PREFIX + name) === null) localStorage.setItem(PREFIX + name, JSON.stringify(value));
        }
    }

    let cfg;
    function loadConfig() {
        const on = (name) => localStorage.getItem(PREFIX + name) !== "false"; // "true" / true / missing -> on
        const enabled = on("status");
        cfg = { mine: enabled && on("my_weapons"), enemies: enabled && on("ennemi_weapons") };
        debug("Config", cfg);
    }

    const onSettings = (e) => {
        const key = e.detail && e.detail.key;
        if (key && !key.startsWith(PREFIX)) return;
        initStorage();
        loadConfig();
    };
    window.addEventListener("lombre-settings", onSettings);
    teardown.push(() => window.removeEventListener("lombre-settings", onSettings));

    // ---------- name conversion: skin sound "weapon_2_14" -> default "weapon_2" ----------
    const SKIN_SOUND = /^(weapon_[^_]+)_/;

    const toDefaultName = (name) => {
        const m = SKIN_SOUND.exec(name);
        return m ? m[1] : name;
    };

    /** ".../sound/weapon_2_14.mp3?build=x" -> ".../sound/weapon_2.mp3?build=x" */
    function toDefaultSrc(src) {
        if (typeof src !== "string" || !src.includes("weapon_")) return src;
        const slash = src.lastIndexOf("/") + 1;
        const file = src.slice(slash);
        const dot = file.indexOf(".");
        const base = dot === -1 ? file : file.slice(0, dot);
        const converted = toDefaultName(base);
        if (converted === base) return src;
        debug(`Enemy sound ${base} -> ${converted}`);
        return src.slice(0, slash) + converted + (dot === -1 ? "" : file.slice(dot));
    }

    // ---------- your sounds: SOUND.play("weapon_X_Y") ----------
    function hookSoundPlay(SOUND) {
        const originalPlay = SOUND.play;
        const hook = function play(name) {
            if (cfg.mine && typeof name === "string" && name.charCodeAt(0) === 119 /* w */ && SKIN_SOUND.test(name)) {
                const args = Array.prototype.slice.call(arguments);
                args[0] = toDefaultName(name);
                debug(`My sound ${name} -> ${args[0]}`);
                return originalPlay.apply(this, args);
            }
            return originalPlay.apply(this, arguments);
        };
        SOUND.play = hook;
        teardown.push(() => { if (SOUND.play === hook) SOUND.play = originalPlay; });
    }

    // ---------- enemy sounds: loaded through new Howl({ src }) or new Audio(src) ----------
    // A Proxy keeps the constructor's prototype, statics and instanceof intact.
    function hookConstructor(name, convertArgs) {
        const Original = window[name];
        if (typeof Original !== "function") return;
        const proxy = new Proxy(Original, {
            construct(target, args, newTarget) {
                if (cfg.enemies && args.length) args = convertArgs(args);
                return Reflect.construct(target, args, newTarget === proxy ? target : newTarget);
            }
        });
        window[name] = proxy;
        teardown.push(() => { if (window[name] === proxy) window[name] = Original; });
    }

    const convertHowlArgs = (args) => {
        const options = args[0];
        if (!options || !options.src) return args;
        const src = Array.isArray(options.src) ? options.src.map(toDefaultSrc) : toDefaultSrc(options.src);
        return [{ ...options, src }, ...args.slice(1)];
    };
    const convertAudioArgs = (args) => [toDefaultSrc(args[0]), ...args.slice(1)];

    // ---------- start ----------
    initStorage();
    loadConfig();
    hookConstructor("Audio", convertAudioArgs);
    waitFor(() => typeof window.Howl === "function", () => hookConstructor("Howl", convertHowlArgs), 100);
    waitFor(() => window.SOUND && typeof window.SOUND.play === "function" && window.SOUND, (SOUND) => {
        hookSoundPlay(SOUND);
        info(`v${VERSION} ready (mine: ${cfg.mine}, enemies: ${cfg.enemies})`);
        ui()?.checkUpdate(NAME, VERSION, VERSION_URL);
    }, 100);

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
