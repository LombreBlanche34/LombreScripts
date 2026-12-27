// ==UserScript==
// @name         Lombre Modules
// @author       Lombre_Blanche
// @version      1.1.2
// @description  Shared "Modules" menu, notifications and update checks for the Lombre scripts (load it once)
// @run-at       document-end
// @priority     100
// ==/UserScript==

// Shared by every Lombre script (kovaaks.js, noCustomWeaponSounds.js...): the scripts no longer carry
// their own copy of the menu. Their settings live in localStorage under "lombre_<module>_<setting>".
// API: window.LombreModules = { toast, checkUpdate, defineRanges, defineOrder, open, close, version }
// A setting named "group__name" shows under a "group" sub-section of its module.
// Every saved setting fires window event "lombre-settings" ({ detail: { key } }, key null = several changed).

(function () {
    "use strict";

    const kuteCtx = (this && this !== window && typeof this === "object") ? this : null;
    const console = (kuteCtx && kuteCtx._console) || window.console;
    const TAG = "[LombreScripts] [LombreModules.js]";
    const VERSION = "1.1.2";
    const Z_TOP = 2147483000; // same layer as Kute's own windows

    // ---------- lifecycle: one copy per page, fully removable ----------
    const teardown = [];
    let stopped = false;
    function unload() {
        if (stopped) return;
        stopped = true;
        for (const fn of teardown.splice(0).reverse()) {
            try { fn(); } catch (e) { console.error(TAG, "unload step failed", e); }
        }
        if (window.__lombreModulesUnload === unload) delete window.__lombreModulesUnload;
    }
    // Kute may run this file twice: keep what the modules registered with the previous copy
    const inheritedRanges = (window.LombreModules && window.LombreModules._ranges) || {};
    if (typeof window.__lombreModulesUnload === "function") {
        try { window.__lombreModulesUnload(); } catch (e) { }
    }
    window.__lombreModulesUnload = unload;
    if (kuteCtx) kuteCtx.unload = unload;

    // ---------- helpers ----------
    const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

    function readStored(key) {
        const raw = localStorage.getItem(key);
        if (raw === null) return null;
        try { return JSON.parse(raw); } catch (e) { return raw; }
    }

    const changed = (key) => window.dispatchEvent(new CustomEvent("lombre-settings", { detail: { key } }));

    function toast(message, type = "success", ms = 4000) {
        document.querySelector(".lombre-notification")?.remove();
        const colors = { success: "#4CAF50", error: "#ff4444", info: "#2196F3", warn: "#ff9800" };
        const el = document.createElement("div");
        el.className = "lombre-notification";
        el.textContent = message;
        el.style.cssText = `position:fixed;top:20px;right:20px;max-width:420px;padding:14px 24px;white-space:pre-line;
            background:${colors[type] || colors.info};color:#fff;border-radius:4px;font-size:14px;font-weight:500;
            z-index:${Z_TOP + 1};box-shadow:0 4px 12px rgba(0,0,0,.4);pointer-events:none;`;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), ms);
    }

    const newer = (a, b) => { // version a > version b
        const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
        for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
        return false;
    };

    /** Checks `url` ("version;changes") at most every 6 h; a toast only for a really newer version. */
    async function checkUpdate(name, version, url) {
        const stamp = `lombreUpdate_${name}`; // no "lombre_" prefix: stays out of the menu
        if (Date.now() - (Number(localStorage.getItem(stamp)) || 0) < 6 * 3600e3) return;
        try {
            const response = await fetch(url, { cache: "no-store" });
            if (!response.ok) return;
            localStorage.setItem(stamp, String(Date.now()));
            const [latest = "", change = ""] = (await response.text()).trim().split(";");
            if (latest.trim() && newer(latest.trim(), version)) {
                // Pearl gives every script of a game pack an object called `pearl` (pearl.cuffuffles.dev/mods.html)
                const how = window.__lombreBrowserExtension
                    ? "Download the extension ZIP again, extract it over the old folder, then click the reload arrow on LombreScripts in your extensions page and reload Krunker."
                    : typeof pearl !== "undefined"
                        ? "Download LombreScripts.pearl again, open it in Pearl and choose Update."
                        : "Run the installer again to update.";
                toast(`${name}: new version ${latest.trim()} (you have ${version})\n${change}\n${how}`, "info", 10000);
            }
        } catch (e) { /* offline, GitHub down: try again next time */ }
    }

    // ---------- settings menu ----------
    const ranges = { ...inheritedRanges }; // key -> [min, max, step], filled by the modules
    const defineRanges = (map) => Object.assign(ranges, map);
    const orders = {}; // module -> setting names in display order (sub-sections follow their first setting)
    const defineOrder = (module, names) => { orders[module] = names; };
    const rangeFor = (key, value) => ranges[key] || (Number.isInteger(value) && Math.abs(value) >= 50
        ? [0, Math.max(1000, Math.abs(value) * 2), 1]
        : [0, Math.max(1, Math.abs(value) * 4), 0.01]);

    function getModuleSettings() {
        const modules = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || !key.startsWith("lombre_")) continue;
            const parts = key.split("_");
            const module = parts[1] + "_" + parts[2];
            (modules[module] ||= {})[key.slice(`lombre_${module}_`.length)] = { key, value: readStored(key) };
        }
        return modules;
    }

    function renderSetting(name, { key, value }) {
        const k = esc(key);
        let input;
        if (typeof value === "boolean") {
            input = `<label class="ls-switch"><input type="checkbox" class="ls-input" data-key="${k}" data-type="boolean" ${value ? "checked" : ""}><span></span></label>`;
        } else if (typeof value === "number") {
            const [min, max, step] = rangeFor(key, value);
            input = `<div class="ls-row">
                <input type="range" class="ls-input ls-slider" data-key="${k}" data-type="number" min="${min}" max="${max}" step="${step}" value="${value}">
                <input type="number" class="ls-input ls-field ls-num" data-key="${k}" data-type="number" step="any" value="${value}">
            </div>`;
        } else if (value !== null && typeof value === "object") {
            input = `<textarea class="ls-input ls-field ls-json" data-key="${k}" data-type="json" spellcheck="false">${esc(JSON.stringify(value, null, 2))}</textarea>`;
        } else {
            input = `<input type="text" class="ls-input ls-field" data-key="${k}" data-type="string" value="${esc(value ?? "")}">`;
        }
        return `<div class="ls-setting"><div class="ls-label">${esc(name.replace(/_/g, " "))}</div>${input}</div>`;
    }

    function renderModule(module, params) {
        const status = params.status;
        const version = params.version ? params.version.value : null;
        const order = orders[module] || [];
        const rank = (name) => { const i = order.indexOf(name); return i === -1 ? order.length : i; };
        const entries = Object.entries(params)
            .filter(([name]) => name !== "status" && name !== "version")
            .sort((a, b) => rank(a[0]) - rank(b[0]));
        const groups = new Map(); // "" = no sub-section
        for (const [name, data] of entries) {
            const cut = name.indexOf("__");
            const group = cut === -1 ? "" : name.slice(0, cut);
            if (!groups.has(group)) groups.set(group, []);
            groups.get(group).push(renderSetting(cut === -1 ? name : name.slice(cut + 2), data));
        }
        const body = [...groups].sort((a, b) => (a[0] === "" ? -1 : b[0] === "" ? 1 : 0)).map(([group, html]) => group === ""
            ? html.join("")
            : `<div class="ls-group"><div class="ls-group-title" data-action="collapse"><span class="ls-arrow">▼</span>${esc(group.replace(/_/g, " "))}</div>
                <div class="ls-group-body">${html.join("")}</div></div>`).join("");
        return `<section class="ls-module" data-module="${esc(module)}">
            <header class="ls-header" data-action="collapse">
                <span class="ls-arrow">▼</span>
                <span class="ls-title">${esc(module.replace(/_/g, " "))}</span>
                <span class="ls-dim">(${Object.keys(params).length})</span>
                ${status && typeof status.value === "boolean" ? `<label class="ls-switch ls-small" data-action="none">
                    <input type="checkbox" class="ls-input" data-key="${esc(status.key)}" data-type="boolean" ${status.value ? "checked" : ""}><span></span></label>` : ""}
                ${version ? `<span class="ls-dim">v${esc(version)}</span>` : ""}
            </header>
            <div class="ls-body">${body || `<div class="ls-dim">No other setting</div>`}</div>
        </section>`;
    }

    const MENU_CSS = `
        #lombreMenuOverlay{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:${Z_TOP};display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px)}
        #lombreMenuWindow{background:#1a1a1a;width:1000px;max-width:95%;max-height:90vh;border-radius:8px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.5);display:flex;flex-direction:column;color:#fff}
        #lombreMenuWindow .ls-top{background:rgba(0,0,0,.4);padding:20px 25px;border-bottom:2px solid rgba(255,255,255,.05)}
        #lombreMenuWindow .ls-top-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:15px}
        #lombreMenuWindow h2{margin:0;font-size:22px;font-weight:600}
        #lombreMenuWindow .ls-sub{margin:5px 0 0;color:rgba(255,255,255,.4);font-size:13px}
        #lombreMenuWindow .ls-buttons{display:flex;gap:8px;flex-wrap:wrap}
        #lombreMenuWindow button{color:#fff;border:none;padding:10px 20px;border-radius:4px;cursor:pointer;font-size:14px;font-weight:500}
        #lombreMenuWindow button:hover{filter:brightness(1.15)}
        #lombreMenuWindow .ls-content{padding:25px;overflow-y:auto;flex:1}
        #lombreMenuWindow .ls-module{background:rgba(0,0,0,.2);margin-bottom:10px;border-radius:6px;overflow:hidden}
        #lombreMenuWindow .ls-header{background:rgba(255,255,255,.1);padding:15px 20px;cursor:pointer;display:flex;align-items:center;gap:12px;user-select:none}
        #lombreMenuWindow .ls-header:hover{background:rgba(255,255,255,.15)}
        #lombreMenuWindow .ls-arrow{font-size:14px;transition:transform .2s}
        #lombreMenuWindow .ls-collapsed .ls-arrow{transform:rotate(-90deg)}
        #lombreMenuWindow .ls-collapsed .ls-body{display:none}
        #lombreMenuWindow .ls-title{font-size:16px;font-weight:500}
        #lombreMenuWindow .ls-dim{color:rgba(255,255,255,.45);font-size:13px}
        #lombreMenuWindow .ls-body{padding:20px;background:rgba(0,0,0,.3)}
        #lombreMenuWindow .ls-setting{margin-bottom:22px}
        #lombreMenuWindow .ls-label{color:rgba(255,255,255,.85);font-size:14px;margin-bottom:10px}
        #lombreMenuWindow .ls-row{display:flex;align-items:center;gap:15px}
        #lombreMenuWindow .ls-field{width:100%;box-sizing:border-box;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.1);color:#fff;padding:10px 12px;border-radius:4px;font-size:14px}
        #lombreMenuWindow .ls-field:focus{outline:none;border-color:#2196F3}
        #lombreMenuWindow .ls-field.ls-bad{border-color:#ff4444}
        #lombreMenuWindow .ls-field.ls-ok{border-color:rgba(76,175,80,.7)}
        #lombreMenuWindow .ls-num{width:90px;text-align:center}
        #lombreMenuWindow .ls-json{min-height:100px;font-family:'Courier New',monospace;font-size:13px;resize:vertical}
        #lombreMenuWindow .ls-slider{flex:1;height:6px;-webkit-appearance:none;appearance:none;border-radius:3px;outline:none;
            background:linear-gradient(to right,#2196F3 var(--p,0%),rgba(255,255,255,.15) var(--p,0%))}
        #lombreMenuWindow .ls-slider::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#fff;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.3)}
        #lombreMenuWindow .ls-switch{position:relative;display:inline-block;width:54px;height:28px;cursor:pointer;flex-shrink:0}
        #lombreMenuWindow .ls-switch input{opacity:0;width:0;height:0}
        #lombreMenuWindow .ls-switch span{position:absolute;inset:0;background:rgba(255,255,255,.2);border-radius:28px;transition:.3s}
        #lombreMenuWindow .ls-switch span::before{content:"";position:absolute;width:22px;height:22px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.3s}
        #lombreMenuWindow .ls-switch input:checked+span{background:#2196F3}
        #lombreMenuWindow .ls-switch input:checked+span::before{transform:translateX(26px)}
        #lombreMenuWindow .ls-small{width:44px;height:22px}
        #lombreMenuWindow .ls-small span::before{width:16px;height:16px}
        #lombreMenuWindow .ls-small input:checked+span{background:#4CAF50}
        #lombreMenuWindow .ls-small input:checked+span::before{transform:translateX(22px)}
        #lombreMenuWindow .ls-group{margin:0 0 14px;border:1px solid rgba(255,255,255,.08);border-radius:6px;overflow:hidden}
        #lombreMenuWindow .ls-group-title{background:rgba(255,255,255,.06);padding:10px 14px;cursor:pointer;display:flex;align-items:center;gap:10px;font-size:15px;user-select:none}
        #lombreMenuWindow .ls-group-title:hover{background:rgba(255,255,255,.1)}
        #lombreMenuWindow .ls-group-body{padding:16px 14px 0}
        #lombreMenuWindow .ls-group.ls-collapsed .ls-group-body{display:none}
        #lombreMenuWindow .ls-empty{color:rgba(255,255,255,.4);text-align:center;padding:80px 20px;font-size:16px}
    `;

    function paintSlider(slider) {
        const min = +slider.min, max = +slider.max;
        slider.style.setProperty("--p", `${((+slider.value - min) / (max - min || 1)) * 100}%`);
    }

    function saveInput(el) {
        const key = el.dataset.key;
        let value;
        switch (el.dataset.type) {
            case "boolean": value = el.checked; break;
            case "number":
                value = parseFloat(el.value);
                if (!Number.isFinite(value)) return el.classList.add("ls-bad");
                for (const twin of document.querySelectorAll(`#lombreMenuWindow [data-key="${CSS.escape(key)}"]`)) {
                    if (twin === el) continue;
                    twin.value = value;
                    if (twin.classList.contains("ls-slider")) paintSlider(twin);
                }
                if (el.classList.contains("ls-slider")) paintSlider(el);
                break;
            case "json":
                try { value = JSON.parse(el.value); } catch (e) {
                    el.classList.add("ls-bad");
                    return toast("Invalid JSON", "error");
                }
                break;
            default: value = el.value;
        }
        el.classList.remove("ls-bad");
        localStorage.setItem(key, JSON.stringify(value));
        changed(key);
        if (el.dataset.type === "json") {
            el.classList.add("ls-ok");
            setTimeout(() => el.classList.remove("ls-ok"), 500);
        }
    }

    const ACTIONS = {
        close: () => close(),
        discord: () => window.open("https://discord.gg/9aUJK9yAq9", "_blank"),
        support: () => window.open("https://krunker.io/social.html?p=profile&q=Lombre_Blanche", "_blank"),
        export() {
            const name = `lombre_settings_${Date.now()}.json`;
            const url = URL.createObjectURL(new Blob([JSON.stringify(getModuleSettings(), null, 2)], { type: "application/json" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast(`Settings exported: Downloads/${name}`);
        },
        import() {
            const picker = document.createElement("input");
            picker.type = "file";
            picker.accept = ".json";
            picker.onchange = async () => {
                const file = picker.files[0];
                if (!file) return;
                try {
                    let count = 0;
                    for (const params of Object.values(JSON.parse(await file.text()))) {
                        for (const { key, value } of Object.values(params)) {
                            if (typeof key !== "string" || !key.startsWith("lombre_")) continue;
                            localStorage.setItem(key, JSON.stringify(value));
                            count++;
                        }
                    }
                    changed(null);
                    toast(`${count} settings imported`);
                    open();
                } catch (e) {
                    toast("Invalid JSON file", "error");
                }
            };
            picker.click();
        },
        reset() {
            if (!confirm("⚠️ Reset all module settings?\n\nThis deletes every saved Lombre setting and cannot be undone.\nThe modules recreate their defaults.")) return;
            Object.keys(localStorage).filter(k => k.startsWith("lombre_")).forEach(k => localStorage.removeItem(k));
            changed(null); // modules listen and write their defaults back
            toast("Settings reset");
            open();
        }
    };

    function open() {
        close();
        if (!document.getElementById("lombre-styles")) {
            const style = document.createElement("style");
            style.id = "lombre-styles";
            style.textContent = MENU_CSS;
            document.head.appendChild(style);
        }
        const modules = getModuleSettings();
        const count = Object.keys(modules).length;
        const overlay = document.createElement("div");
        overlay.id = "lombreMenuOverlay";
        overlay.tabIndex = -1;
        overlay.innerHTML = `<div id="lombreMenuWindow">
            <div class="ls-top">
                <div class="ls-top-row">
                    <div><h2>Lombre Module Settings</h2>
                        <p class="ls-sub">${count} module(s) loaded. Changes apply at once.</p></div>
                    <div class="ls-buttons">
                        <button data-action="import" style="background:#2196F3">Import</button>
                        <button data-action="export" style="background:#2196F3">Export</button>
                        <button data-action="reset" style="background:#ff9800">Reset</button>
                        <button data-action="discord" style="background:#5865F2">Discord</button>
                        <button data-action="support" style="background:#00C853">Support ❤️</button>
                        <button data-action="close" style="background:#ff4444">Close</button>
                    </div>
                </div>
                <input type="text" class="ls-field ls-search" placeholder="Search modules...">
            </div>
            <div class="ls-content">${count
                ? Object.entries(modules).map(([m, p]) => renderModule(m, p)).join("")
                : `<div class="ls-empty">📦<br>No Lombre modules found</div>`}</div>
        </div>`;

        overlay.addEventListener("click", (e) => {
            e.stopPropagation();
            if (e.target === overlay) return close();
            const actionEl = e.target.closest("[data-action]");
            if (!actionEl) return;
            const action = actionEl.dataset.action;
            if (action === "collapse") actionEl.parentElement.classList.toggle("ls-collapsed");
            else if (ACTIONS[action]) ACTIONS[action]();
        });
        overlay.addEventListener("input", (e) => {
            const el = e.target;
            if (el.classList.contains("ls-search")) {
                const term = el.value.toLowerCase();
                for (const section of overlay.querySelectorAll(".ls-module")) {
                    section.style.display = section.dataset.module.toLowerCase().replace(/_/g, " ").includes(term) ? "" : "none";
                }
            } else if (el.classList.contains("ls-slider")) {
                saveInput(el);
            }
        });
        overlay.addEventListener("change", (e) => {
            if (e.target.classList.contains("ls-input") && !e.target.classList.contains("ls-slider")) saveInput(e.target);
        });
        // Nothing typed or clicked in the popup reaches the game (pointer lock, binds, chat)
        for (const type of ["mousedown", "mouseup", "pointerdown", "pointerup", "wheel", "keyup", "keypress"]) {
            overlay.addEventListener(type, e => e.stopPropagation());
        }
        overlay.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Escape") close();
        });

        document.body.appendChild(overlay);
        overlay.querySelectorAll(".ls-slider").forEach(paintSlider);
        if (document.pointerLockElement) document.exitPointerLock();
        overlay.focus();
    }

    function close() {
        document.getElementById("lombreMenuOverlay")?.remove();
    }

    // ---------- "Modules" entry in Krunker's main menu ----------
    function addMenuButton(container) {
        document.getElementById("lombre_settings")?.remove(); // an old copy from a standalone script
        // Krunker's menu is Svelte: copy the scoped class from a plain entry (Exit, as Kute does)
        const sample = document.querySelector("#clientExit .menuItemTitle")
            || [...container.querySelectorAll(".menuItem > .menuItemIcon")].map(i => i.parentElement.querySelector(".menuItemTitle")).find(Boolean);
        const svelte = sample ? [...sample.classList].find(c => c.startsWith("svelte-")) || "" : "";

        const btn = document.createElement("div");
        btn.id = "lombre_settings";
        btn.className = `menuItem ${svelte}`.trim();
        btn.innerHTML = `<span class="material-icons-outlined menuItemIcon ${svelte}">extension</span>
            <div class="menuItemTitle ${svelte}">Modules</div>`;
        btn.addEventListener("mouseenter", () => { try { window.SOUND.play("tick_0", 0.1); } catch (e) { } });
        for (const type of ["mousedown", "mouseup", "pointerdown", "pointerup"]) btn.addEventListener(type, e => e.stopPropagation());
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            try { window.playSelect && window.playSelect(); } catch (err) { }
            document.getElementById("lombreMenuOverlay") ? close() : open();
        });

        // Before "Exit" (it can be nested), like Kute's own entries
        let anchor = document.getElementById("clientExit") || container.lastElementChild;
        while (anchor && anchor.parentElement && anchor.parentElement !== container) anchor = anchor.parentElement;
        if (anchor && anchor.parentElement === container) container.insertBefore(btn, anchor);
        else container.appendChild(btn);
        teardown.push(() => btn.remove());
    }

    // Wait for Krunker's menu entries (Exit, or any plain entry after ~5 s), at most 60 s
    let tries = 0, timer = 0;
    (function waitMenu() {
        if (stopped) return;
        const container = document.getElementById("menuItemContainer");
        tries++;
        if (container && (document.querySelector("#clientExit .menuItemTitle")
            || (tries > 20 && container.querySelector(".menuItem > .menuItemIcon")))) return addMenuButton(container);
        if (tries < 240) timer = setTimeout(waitMenu, 250);
    })();
    teardown.push(() => clearTimeout(timer));

    // ---------- public API ----------
    const api = { version: VERSION, toast, checkUpdate, defineRanges, defineOrder, open, close, readStored, _ranges: ranges };
    window.LombreModules = api;
    window.hideCustomPopup = close; // older Lombre scripts call this
    teardown.push(() => {
        close();
        if (window.LombreModules === api) delete window.LombreModules;
        if (window.hideCustomPopup === close) delete window.hideCustomPopup;
    });
    console.log(TAG, `v${VERSION} ready`);
    checkUpdate("lombreModules.js", VERSION, "https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/versions/lombreModules.txt");
}).call(this);
