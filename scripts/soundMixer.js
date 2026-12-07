// ==UserScript==
// @name         Sound Mixer
// @author       Lombre_Blanche
// @version      1.1.0
// @description  One volume slider per type of sound, in 3 sections: my sounds, enemy sounds, other sounds. Plus any sound by its name. Settings: lombreModules.js
// @run-at       document-start
// @priority     10
// ==/UserScript==

// How: the game plays every sound through window.SOUND: play() for sounds without a position (yours,
// hitmarkers, menus...) and play3D / play3Dv / play3Dv2 / play3DL for sounds with a position (other
// players; for teammates it also checks the team of the player, see "allies"). The script catches window.SOUND as soon as the game creates it, before the other scripts,
// and changes the volume given to these functions. Nothing is sent to the server.

(function () {
    "use strict";

    const kuteCtx = (this && this !== window && typeof this === "object") ? this : null;
    const console = (kuteCtx && kuteCtx._console) || window.console;

    const NAME = "soundMixer.js";
    const VERSION = "1.1.0";
    const TAG = "[LombreScripts] [soundMixer.js]";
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
    // One "sound mixer" module in the Modules menu, with 3 sub-sections: my sounds, enemy sounds,
    // other sounds (setting "my_sounds__shots" = "shots" under "my sounds"). First match wins.
    // "split" types are in both "my sounds" (played without a position) and "enemy sounds" (with one).
    const PREFIX = "lombre_sound_mixer_";
    const MY = "my_sounds", ENEMY = "enemy_sounds", ALLY = "ally_sounds", OTHER = "other_sounds";
    const TYPES = [
        { split: true, name: "shots", test: /^(weapon_|explosion|case_|zap_)/ },
        { split: true, name: "footsteps", test: /^step/ },
        { split: true, name: "jump_land_slide", test: /^(jump_|land_|slide_|bounce_|shoe_)/ },
        { split: true, name: "melee", test: /^(swsh_|melee_|punch_|swing_)/ },
        { split: true, name: "reload_aim_equip", test: /^(reload_|aim_|melee_equip|pick_|gclick_|vcore|weapon_upgraded)|_(equip|inspect)$/ },
        { group: MY, name: "hitmarkers", test: /^(hit_|crit_)/ },
        { group: MY, name: "kill_and_headshot", test: /^(headshot_|medal_)/ },
        { group: ENEMY, name: "damage_taken", test: /^takedmg_/ },
        { group: ENEMY, name: "bullets_near_you", test: /^(whizz_|rico_)/ },
        { group: OTHER, name: "game_mode_sounds", test: /^(pop_|cntd_|woosh_|dom_zone_|bo_|gong_|siren_|nuke_|beep_|firesale_|instantkill_|bhop_|collect_|jug_|build_|break_)/ },
        { group: OTHER, name: "taunts_and_sprays", test: /^(taunt_|spray|cough_|fart_|egg_|scare_|dragon_)/ },
        { group: OTHER, name: "menu_and_store", test: /^(hover_|select_|menu_|tick_|buy_|unwrap_|store|bundle_|limited_|reward|gift_|mystery_|cheer_)/ },
        { group: OTHER, name: "music_and_ambient", test: /^(ambient_|eterno_lofi|inspect_idol|inspect_monte)/ },
        { group: OTHER, name: "everything_else", test: /./ }
    ];
    // TYPES is the display order; reload / equip is checked first (its names also start like shots or melee)
    const MATCH_ORDER = [TYPES[4], ...TYPES.filter((t, i) => i !== 4)];

    /** Setting of a sound: "my_sounds__shots", "enemy_sounds__footsteps", "other_sounds__menu_and_store"... */
    function settingOf(name, positioned) {
        for (const type of MATCH_ORDER) {
            if (type.test.test(name)) return (type.split ? (positioned ? ENEMY : MY) : type.group) + "__" + type.name;
        }
        return OTHER + "__everything_else";
    }

    // ---------- settings ----------
    const DEFAULTS = { status: true };
    const ORDER = [];
    for (const group of [MY, ENEMY, OTHER]) {
        for (const type of [...TYPES].sort((a, b) => (a.split ? 0 : 1) - (b.split ? 0 : 1))) {
            if (type.split ? group === OTHER : type.group !== group) continue;
            DEFAULTS[group + "__" + type.name] = 100;
            ORDER.push(group + "__" + type.name);
        }
    }
    DEFAULTS[OTHER + "__custom_sounds"] = {};        // { "pop_3": 0, "weapon_4*": 50 }: exact name, or a name ending with *
    DEFAULTS[OTHER + "__show_sound_names"] = false;  // small list on screen of the sounds playing, to fill custom_sounds
    ORDER.push(OTHER + "__custom_sounds", OTHER + "__show_sound_names");
    // Your teammates (team modes): every sound they make uses this slider instead of the enemy ones
    DEFAULTS[ALLY + "__all_ally_sounds"] = 100;
    ORDER.splice(ORDER.indexOf(OTHER + "__game_mode_sounds"), 0, ALLY + "__all_ally_sounds");

    function initStorage() {
        for (const key of Object.keys(localStorage)) { // settings of the test builds
            if (/^lombre_(my|enemy|other)_sounds_/.test(key)) localStorage.removeItem(key);
            else if (key.startsWith(PREFIX) && key !== PREFIX + "version" && !(key.slice(PREFIX.length) in DEFAULTS)) localStorage.removeItem(key);
        }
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
        for (const [name, value] of Object.entries(DEFAULTS)) {
            if (typeof value !== "number") continue;
            const v = parseFloat(get(name));
            percent[name] = Number.isFinite(v) ? Math.max(0, v) : 100;
        }
        const exact = new Map(), prefixes = [];
        const custom = get(OTHER + "__custom_sounds");
        if (custom && typeof custom === "object" && !Array.isArray(custom)) {
            for (const [key, value] of Object.entries(custom)) {
                const v = parseFloat(value);
                if (!Number.isFinite(v)) continue;
                if (key.endsWith("*")) prefixes.push([key.slice(0, -1), Math.max(0, v)]);
                else exact.set(key, Math.max(0, v));
            }
            prefixes.sort((a, b) => b[0].length - a[0].length); // the longest prefix wins
        }
        cfg = { enabled: get("status") !== false, percent, exact, prefixes, showNames: get(OTHER + "__show_sound_names") === true };
        showNames(cfg.enabled && cfg.showNames);
    }

    /** Volume factor for a sound (1 = unchanged) and the setting that decided it. */
    function factorOf(name, positioned, ally) {
        if (cfg.exact.has(name)) return [cfg.exact.get(name) / 100, "custom"];
        for (const [start, v] of cfg.prefixes) if (name.startsWith(start)) return [v / 100, "custom"];
        if (ally) return [(cfg.percent[ALLY + "__all_ally_sounds"] ?? 100) / 100, "ally sounds"];
        const setting = settingOf(name, positioned);
        return [(cfg.percent[setting] ?? 100) / 100, setting.replace("__", " / ").replace(/_/g, " ")];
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
            // callerArgs: arguments of game.playerSound(sound, playerId, ...) when it is the caller
            const run = function (self, args, callerArgs) {
                const name = args[0];
                if (!stopped && cfg.enabled && typeof name === "string") {
                    const ally = positioned && !!callerArgs && callerArgs[0] === name && isAllyId(callerArgs[1]);
                    const [factor, setting] = factorOf(name, positioned, ally);
                    if (cfg.showNames) noteSound(name, setting, factor);
                    if (factor !== 1) {
                        const copy = Array.prototype.slice.call(args);
                        while (copy.length <= at) copy.push(undefined);
                        copy[at] = scaled(copy[at], factor);
                        return original.apply(self, copy);
                    }
                }
                return original.apply(self, args);
            };
            const hook = positioned && makeSloppy ? makeSloppy(run) : function () { return run(this, arguments, null); };
            SOUND[method] = hook;
            teardown.push(() => { if (SOUND[method] === hook) SOUND[method] = original; });
        }
        teardown.push(() => { delete SOUND.__lombreMixer; });
        info(`v${VERSION} ready`);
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

    // ---------- allies: who is in your team ----------
    // The game plays the other players' sounds from game.playerSound(sound, playerId, ...), which calls
    // SOUND.play3D... The hook reads playerId from its caller (see makeSloppy). The teams come from the
    // server's "0" message (players appearing: id, team, account) and "a" (your account), read only.
    // Never the position of anyone.
    const teamOf = new Map(); // player id -> team (null in FFA)
    let myAccount = null, mySid = null, myTeam = null;
    function isAllyId(id) {
        if (typeof id !== "number" || id === mySid || myTeam == null) return false;
        const team = teamOf.get(id);
        return team != null && team === myTeam;
    }

    // Reading the caller's arguments needs a non-strict function (this file is strict): built once.
    let makeSloppy = null;
    try {
        makeSloppy = new Function("run", "return function lombreMixer3D() { var a = null; try { var c = lombreMixer3D.caller; a = c && c.arguments; } catch (e) { } return run(this, arguments, a); };");
    } catch (e) { info("Allies can't be told apart here (eval blocked)"); }

    // minimal msgpack reader (only what the game sends)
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
                case 0xc4: v = u[pos]; pos += 1 + v; return null;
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
    const F = { ID: 1, NAME: 5, TEAM: 9, NAME_AGAIN: 28, ACCOUNT: 31 }; // fields of a player block in "0"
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
        for (let i = 0; i + F.ACCOUNT < p.length; i += size) {
            const id = p[i + F.ID], team = p[i + F.TEAM];
            if (typeof id !== "number") continue;
            teamOf.set(id, team);
            if (myAccount !== null && p[i + F.ACCOUNT] === myAccount) { mySid = id; myTeam = team; }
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
            else { teamOf.clear(); mySid = null; myTeam = null; } // new game
        } catch (e) { }
    }
    window.__lombreMixerTeams = () => ({ mySid, myTeam, teams: [...teamOf] }); // for debugging
    // read-only hook of the game socket's message handlers (the game first, then this script)
    (function hookSocket() {
        if (!makeSloppy) return;
        const proto = WebSocket.prototype;
        const onmessage = Object.getOwnPropertyDescriptor(proto, "onmessage");
        const addEventListener = proto.addEventListener;
        const removeEventListener = proto.removeEventListener;
        const wrapped = new WeakMap(), originals = new WeakMap();
        const wrap = (fn) => {
            let w = wrapped.get(fn);
            if (!w) {
                w = function (event) {
                    const result = fn.apply(this, arguments);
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
    })();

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
            if (ui().defineOrder) ui().defineOrder("sound_mixer", ORDER);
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
