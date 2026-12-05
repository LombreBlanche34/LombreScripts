// ==UserScript==
// @name         Sound Mixer
// @author       Lombre_Blanche
// @version      1.0.0
// @description  One volume slider per type of sound (yours and the enemies' apart), plus any sound by its name. Settings: lombreModules.js
// @run-at       document-start
// @priority     10
// ==/UserScript==

// How: the game plays every sound through window.SOUND: play() for sounds without a position (yours,
// hitmarkers, menus...) and play3D / play3Dv / play3Dv2 / play3DL for sounds with a position (other
// players). The script catches window.SOUND as soon as the game creates it, before the other scripts,
// and changes the volume given to these functions. Nothing is sent to the server.

(function () {
    "use strict";

    const kuteCtx = (this && this !== window && typeof this === "object") ? this : null;
    const console = (kuteCtx && kuteCtx._console) || window.console;

    const NAME = "soundMixer.js";
    const VERSION = "1.0.0";
    const TAG = "[LombreScripts] [soundMixer.js]";
    const PREFIX = "lombre_sound_mixer_";
    const VERSION_URL = "https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/versions/soundMixer.txt";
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
        if (window.__lombreSoundMixerUnload === unload) delete window.__lombreSoundMixerUnload;
        info("Unloaded");
    }
    if (typeof window.__lombreSoundMixerUnload === "function") {
        try { window.__lombreSoundMixerUnload(); } catch (e) { }
    }
    window.__lombreSoundMixerUnload = unload;
    if (kuteCtx) kuteCtx.unload = unload;

    // ---------- sound types ----------
    // First match wins. "split" types have two sliders: my_... (no position) and enemy_... (with a position).
    const TYPES = [
        { name: "hitmarkers", test: /^(hit_|crit_)/ },
        { name: "kill_and_headshot", test: /^(headshot_|medal_)/ },
        { name: "damage_taken", test: /^takedmg_/ },
        { name: "bullets_near_you", test: /^(whizz_|rico_)/ },
        { name: "reload_aim_equip", split: true, test: /^(reload_|aim_|melee_equip|pick_|gclick_|vcore|weapon_upgraded)|_(equip|inspect)$/ },
        { name: "shots", split: true, test: /^(weapon_|explosion|case_|zap_)/ },
        { name: "footsteps", split: true, test: /^step/ },
        { name: "jump_land_slide", split: true, test: /^(jump_|land_|slide_|bounce_|shoe_)/ },
        { name: "melee", split: true, test: /^(swsh_|melee_|punch_|swing_)/ },
        { name: "game_mode_sounds", test: /^(pop_|dom_zone_|bo_|gong_|siren_|nuke_|beep_|firesale_|instantkill_|bhop_|collect_|jug_|build_|break_)/ },
        { name: "taunts_and_sprays", test: /^(taunt_|spray|cough_|fart_|egg_|scare_|dragon_)/ },
        { name: "menu_and_store", test: /^(hover_|select_|menu_|tick_|buy_|unwrap_|store|bundle_|limited_|reward|gift_|mystery_|cheer_)/ },
        { name: "music_and_ambient", test: /^(ambient_|eterno_lofi|inspect_idol|inspect_monte)/ },
        { name: "other_sounds", test: /./ }
    ];

    /** Setting name of a sound: "my_shots", "enemy_footsteps", "hitmarkers"... */
    function settingOf(name, positioned) {
        for (const type of TYPES) {
            if (type.test.test(name)) return type.split ? (positioned ? "enemy_" : "my_") + type.name : type.name;
        }
        return "other_sounds";
    }

    // ---------- settings ----------
    const DEFAULTS = { status: true };
    for (const type of TYPES) {
        if (type.split) { DEFAULTS["my_" + type.name] = 100; DEFAULTS["enemy_" + type.name] = 100; }
        else DEFAULTS[type.name] = 100;
    }
    DEFAULTS.custom_sounds = {};        // { "pop_3": 0, "weapon_4*": 50 }: exact name, or a name ending with *
    DEFAULTS.show_sound_names = false;  // small list on screen of the sounds playing, to fill custom_sounds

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
            try { return raw === null ? DEFAULTS[name] : JSON.parse(raw); } catch (e) { return DEFAULTS[name]; }
        };
        const percent = {};
        for (const name of Object.keys(DEFAULTS)) {
            if (typeof DEFAULTS[name] !== "number") continue;
            const v = parseFloat(get(name));
            percent[name] = Number.isFinite(v) ? Math.max(0, v) : 100;
        }
        const exact = new Map(), prefixes = [];
        const custom = get("custom_sounds");
        if (custom && typeof custom === "object" && !Array.isArray(custom)) {
            for (const [key, value] of Object.entries(custom)) {
                const v = parseFloat(value);
                if (!Number.isFinite(v)) continue;
                if (key.endsWith("*")) prefixes.push([key.slice(0, -1), Math.max(0, v)]);
                else exact.set(key, Math.max(0, v));
            }
            prefixes.sort((a, b) => b[0].length - a[0].length); // the longest prefix wins
        }
        cfg = { enabled: get("status") !== false, percent, exact, prefixes, showNames: get("show_sound_names") === true };
        showNames(cfg.showNames);
    }

    /** Volume factor for a sound (1 = unchanged) and the setting that decided it. */
    function factorOf(name, positioned) {
        if (cfg.exact.has(name)) return [cfg.exact.get(name) / 100, "custom"];
        for (const [start, v] of cfg.prefixes) if (name.startsWith(start)) return [v / 100, "custom"];
        const setting = settingOf(name, positioned);
        return [(cfg.percent[setting] ?? 100) / 100, setting];
    }

    // ---------- the hook ----------
    // Position of the volume argument in each function (the game reads it as `volume || 1`).
    const VOLUME_ARG = { play: 1, play3D: 4, play3Dv: 5, play3Dv2: 5, play3DL: 4 };
    const MUTED = 0.0001; // 0 would be read as 1 by the game; this is silent and keeps what the game expects back

    function scaled(volume, factor) {
        const base = typeof volume === "number" && volume ? volume : 1;
        if (factor <= 0) return MUTED;
        const v = base * factor;
        return factor > 1 ? Math.min(v, Math.max(base, 1)) : v; // the sound engine refuses volumes above 1
    }

    function hookSound(SOUND) {
        if (SOUND.__lombreMixer) return;
        SOUND.__lombreMixer = true;
        for (const [method, at] of Object.entries(VOLUME_ARG)) {
            const original = SOUND[method];
            if (typeof original !== "function") continue;
            const positioned = method !== "play";
            const hook = function (name) {
                if (!stopped && cfg.enabled && typeof name === "string") {
                    const [factor, setting] = factorOf(name, positioned);
                    if (cfg.showNames) noteSound(name, setting, factor);
                    if (factor !== 1) {
                        const args = Array.prototype.slice.call(arguments);
                        while (args.length <= at) args.push(undefined);
                        args[at] = scaled(args[at], factor);
                        return original.apply(this, args);
                    }
                }
                return original.apply(this, arguments);
            };
            SOUND[method] = hook;
            teardown.push(() => { if (SOUND[method] === hook) SOUND[method] = original; });
        }
        teardown.push(() => { delete SOUND.__lombreMixer; });
        info(`v${VERSION} ready${cfg.enabled ? "" : " (disabled in the Modules menu)"}`);
    }

    // Catch window.SOUND the moment the game creates it, so this script sits under the other ones
    // (they compare the original volumes, e.g. 0.85 for your own shots).
    function watchSound() {
        if (window.SOUND && typeof window.SOUND.play === "function") return hookSound(window.SOUND);
        const own = Object.getOwnPropertyDescriptor(window, "SOUND");
        if (!own || own.configurable) {
            let value = own ? own.value : undefined;
            try {
                Object.defineProperty(window, "SOUND", {
                    configurable: true,
                    enumerable: true,
                    get() { return value; },
                    set(v) {
                        value = v;
                        if (v && typeof v.play === "function") {
                            Object.defineProperty(window, "SOUND", { configurable: true, enumerable: true, writable: true, value: v });
                            hookSound(v);
                        }
                    }
                });
                teardown.push(() => {
                    const d = Object.getOwnPropertyDescriptor(window, "SOUND");
                    if (d && d.get) Object.defineProperty(window, "SOUND", { configurable: true, enumerable: true, writable: true, value });
                });
            } catch (e) { }
        }
        // backup in case the game sets SOUND another way
        let id = 0;
        (function poll() {
            if (stopped) return;
            const S = window.SOUND;
            if (S && typeof S.play === "function") return hookSound(S);
            id = setTimeout(poll, 20);
        })();
        teardown.push(() => clearTimeout(id));
    }

    // ---------- "show sound names": the last sounds, bottom right ----------
    let box = null;
    const lines = [];
    function showNames(on) {
        if (!on) { if (box) box.remove(); box = null; lines.length = 0; }
    }
    function noteSound(name, setting, factor) {
        if (!document.body) return;
        if (!box || !box.isConnected) {
            box = document.createElement("div");
            box.id = "lombreSoundNames";
            box.style.cssText = "position:fixed;right:12px;bottom:110px;z-index:2147483000;pointer-events:none;" +
                "font:12px/1.35 monospace;color:#fff;background:rgba(0,0,0,.55);padding:6px 9px;border-radius:6px;white-space:pre;";
            document.body.appendChild(box);
        }
        const text = `${name}  ${setting} ${Math.round(factor * 100)}%`;
        if (lines[0] && lines[0].text === text) lines[0].count++;
        else lines.unshift({ text, count: 1 });
        if (lines.length > 12) lines.length = 12;
        box.textContent = lines.map(l => l.text + (l.count > 1 ? ` x${l.count}` : "")).join("\n");
    }
    teardown.push(() => showNames(false));

    // ---------- start ----------
    initStorage();
    loadConfig();
    const onSettings = (e) => {
        const key = e.detail && e.detail.key;
        if (key && !key.startsWith(PREFIX)) return;
        initStorage();
        loadConfig();
    };
    window.addEventListener("lombre-settings", onSettings);
    teardown.push(() => window.removeEventListener("lombre-settings", onSettings));
    watchSound();

    // the shared menu (lombreModules.js) loads at document-end
    let tries = 0, timer = 0;
    (function waitMenu() {
        if (stopped) return;
        if (ui()) {
            const ranges = {};
            for (const [name, value] of Object.entries(DEFAULTS)) if (typeof value === "number") ranges[PREFIX + name] = [0, 200, 5];
            ui().defineRanges(ranges);
            return ui().checkUpdate(NAME, VERSION, VERSION_URL);
        }
        if (++tries < 120) timer = setTimeout(waitMenu, 500);
    })();
    teardown.push(() => clearTimeout(timer));
}).call(this);
