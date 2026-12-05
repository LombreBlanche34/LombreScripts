// ==UserScript==
// @name         Kovaaks Simulator
// @author       Lombre_Blanche
// @version      1.4.1
// @description  Progressive pitch hitmarkers, muted local shots, kill sound, mute of your own character and of the Turf Wars start sound. Settings: lombreModules.js
// @run-at       document-end
// @priority     10
// ==/UserScript==

(function () {
    "use strict";

    // Kute (crankshaft-style) calls the script with `this` = { _console, _css, settings, unload }.
    // Krunker replaces window.console later, so logs go through Kute's real console when there is one.
    const kuteCtx = (this && this !== window && typeof this === "object") ? this : null;
    const console = (kuteCtx && kuteCtx._console) || window.console;

    const NAME = "kovaaks_sim.js";
    const VERSION = "1.4.1";
    const TAG = "[LombreScripts] [Kovaaks_Simulator.js]";
    const PREFIX = "lombre_kovaaks_simulator_";
    const VERSION_URL = "https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/versions/kovaaks.txt";
    const DEBUG = localStorage.getItem("kovaaksSim_debug") === "1"; // "1" -> verbose logs (key kept out of the menu)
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
        if (window.__lombreKovaaksUnload === unload) delete window.__lombreKovaaksUnload;
        info("Unloaded");
    }
    if (typeof window.__lombreKovaaksUnload === "function") {
        try { window.__lombreKovaaksUnload(); } catch (e) { }
    }
    window.__lombreKovaaksUnload = unload;
    if (kuteCtx) kuteCtx.unload = unload;

    /** Calls `cb(value)` once `check()` returns something truthy, polling every `ms`. */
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
    const DEFAULTS = {
        status: true,
        reset_delay: 500,
        pitch_increment: 0.5,
        max_pitch: 10,
        hitmarker_sounds: ["hit_0", "crit_0", "crit_1"],
        kill_sound_volume: 0.5,
        kill_sound_you_text_color: ["rgb(255, 255, 255)", "#fff"],
        kill_sound_you_text_username: "You",
        mute_my_character: true,
        mute_turf_wars_start: true
    };

    /** Values are saved JSON-encoded by the menu, but older ones are raw strings: accept both. */
    function readStored(key) {
        const raw = localStorage.getItem(key);
        if (raw === null) return null;
        try { return JSON.parse(raw); } catch (e) { return raw; }
    }

    function initStorage() {
        localStorage.setItem(PREFIX + "version", VERSION);
        localStorage.removeItem(PREFIX + "kill_sound_sound_link"); // legacy key
        let added = false;
        for (const [name, value] of Object.entries(DEFAULTS)) {
            if (localStorage.getItem(PREFIX + name) === null) {
                localStorage.setItem(PREFIX + name, JSON.stringify(value));
                added = true;
            }
        }
        return added;
    }

    let cfg;
    function loadConfig() {
        const get = (name) => readStored(PREFIX + name);
        const num = (name) => {
            const v = parseFloat(get(name));
            return Number.isFinite(v) ? v : DEFAULTS[name];
        };
        const set = (name) => {
            const v = get(name);
            return new Set((Array.isArray(v) ? v : DEFAULTS[name]).map(s => String(s).trim().toLowerCase()));
        };
        cfg = {
            enabled: get("status") !== false,
            resetDelay: num("reset_delay"),
            pitchIncrement: num("pitch_increment"),
            maxPitch: num("max_pitch"),
            hitSounds: set("hitmarker_sounds"),
            killVolume: num("kill_sound_volume"),
            youColors: set("kill_sound_you_text_color"),
            youName: String(get("kill_sound_you_text_username") ?? DEFAULTS.kill_sound_you_text_username).trim(),
            muteMe: (get("mute_my_character") ?? DEFAULTS.mute_my_character) === true,
            muteTurfStart: (get("mute_turf_wars_start") ?? DEFAULTS.mute_turf_wars_start) === true
        };
        debug("Config", cfg);
    }

    // Settings saved in the Modules menu apply at once (key null = import / reset)
    const onSettings = (e) => {
        const key = e.detail && e.detail.key;
        if (key && !key.startsWith(PREFIX)) return;
        initStorage(); // after a reset, write the defaults back
        loadConfig();
    };
    window.addEventListener("lombre-settings", onSettings);
    teardown.push(() => window.removeEventListener("lombre-settings", onSettings));

    // ---------- audio ----------
    // Krunker plays its sounds with Howler and calls sound.rate(1) right after play(), which resets
    // playbackRate. The pitch goes through `detune` instead (nobody touches it):
    // 1200 * log2(rate) cents = the same pitch as playbackRate = rate.
    let pending = 0;          // pitch waiting for the hitmarker's buffer to start
    let pendingUntil = 0;     // ...only for a few ms, so it never lands on an unrelated sound
    let hitCount = 0;
    let resetTimer = 0;

    function setDetune(node, cents) {
        const param = node.detune;
        if (!param) return;
        try {
            param.cancelScheduledValues(0);
            param.setValueAtTime(cents, node.context.currentTime);
        } catch (e) {
            try { param.value = cents; } catch (e2) { }
        }
    }

    function hookAudioStart() {
        const proto = window.AudioBufferSourceNode && window.AudioBufferSourceNode.prototype;
        if (!proto || !proto.start) return;
        const originalStart = proto.start;
        const hook = function start() {
            if (pending && performance.now() <= pendingUntil) {
                const cents = 1200 * Math.log2(pending);
                pending = 0;
                setDetune(this, cents);
                const result = originalStart.apply(this, arguments);
                setDetune(this, cents); // again, once started
                debug(`Pitch ${Math.round(cents)} cents`);
                return result;
            }
            return originalStart.apply(this, arguments);
        };
        proto.start = hook;
        teardown.push(() => { if (proto.start === hook) proto.start = originalStart; });
    }

    // Sounds of your own character. The game plays them with play() (no position); other players'
    // steps, shots... go through play3D(), so they are not touched. Hit, kill, damage and UI sounds stay.
    const MY_CHARACTER = /^(step_|jump_|slide_|swsh_|aim_|reload_|melee_equip|equip|land_|weapon_)/;

    function hookSoundPlay(SOUND) {
        const originalPlay = SOUND.play;
        const hook = function play(name, volume, loop) {
            if (cfg.enabled && typeof name === "string") {
                // The game's own headshot sound (no volume given): the kill sound replaces it
                if (volume === undefined && name === "headshot_0") return;
                // Your own shots are played at 0.85
                if (volume === 0.85 && name.startsWith("weapon_")) return;
                // Option: every sound of your own character (steps, jump, slide, knife, reload, aim...)
                if (cfg.muteMe && MY_CHARACTER.test(name)) return;
                // Option: the loud sound played when a Turf Wars game starts
                if (cfg.muteTurfStart && name === "pop_3") return;

                if (cfg.hitSounds.has(name)) {
                    hitCount++;
                    const rate = Math.min(1 + (hitCount - 1) * cfg.pitchIncrement, cfg.maxPitch);
                    if (rate !== 1) {
                        pending = rate;
                        pendingUntil = performance.now() + 50;
                    }
                    clearTimeout(resetTimer);
                    resetTimer = setTimeout(() => { hitCount = 0; }, cfg.resetDelay);
                    debug(`Hit #${hitCount} ${name} x${rate.toFixed(2)}`);
                }
            }
            return originalPlay.apply(this, arguments);
        };
        SOUND.play = hook;
        teardown.push(() => {
            clearTimeout(resetTimer);
            pending = 0;
            if (SOUND.play === hook) SOUND.play = originalPlay;
        });
    }

    // ---------- kill sound: the kill feed writes "You" (white) in the chat ----------
    const KILL_SELECTOR = "span.chatMsg span[style*='color:#'], span.chatMsg span[style*='color: rgb']";

    function watchKills(chatList) {
        const observer = new MutationObserver((mutations) => {
            if (!cfg.enabled) return;
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType !== 1 || node.tagName !== "DIV") continue;
                    if (!node.textContent.includes(cfg.youName)) continue; // cheap filter first
                    const span = node.querySelector(KILL_SELECTOR);
                    if (!span) continue;
                    if (span.textContent.trim() === cfg.youName && cfg.youColors.has(span.style.color.trim().toLowerCase())) {
                        window.SOUND.play("headshot_0", cfg.killVolume, false);
                        debug("Kill sound");
                    }
                }
            }
        });
        observer.observe(chatList, { childList: true });
        teardown.push(() => observer.disconnect());
    }

    // ---------- start ----------
    const firstRun = initStorage();
    loadConfig();
    ui()?.defineRanges({
        [PREFIX + "reset_delay"]: [0, 3000, 10],
        [PREFIX + "pitch_increment"]: [0, 2, 0.05],
        [PREFIX + "max_pitch"]: [1, 20, 0.5],
        [PREFIX + "kill_sound_volume"]: [0, 1, 0.05]
    });

    waitFor(() => window.SOUND && typeof window.SOUND.play === "function" && window.SOUND, (SOUND) => {
        hookAudioStart();
        hookSoundPlay(SOUND);
        info(`v${VERSION} ready${cfg.enabled ? "" : " (disabled in the Modules menu)"}`);
        if (firstRun) ui()?.toast("Kovaaks Simulator: the recommended mod is 'LombreKovaaksHS'", "info", 8000);
        ui()?.checkUpdate(NAME, VERSION, VERSION_URL);
    }, 100);

    waitFor(() => document.getElementById("chatList"), watchKills, 500);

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
