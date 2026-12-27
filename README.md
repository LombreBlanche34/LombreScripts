# LombreScripts

Krunker scripts for the **[Kute](https://github.com/NullDev/Kute)** client and for your **browser** (Pearl, Chrome...), by Lombre_Blanche.

- [Kovaaks Simulator](#-kovaaks-simulator): satisfying hit and kill sounds
- [No Custom Weapon Sounds](#-no-custom-weapon-sounds): no more weird skin sounds
- [No Skins](#-no-skins): everyone with default skins, clean and easy to read
- [Spawn Alert](#-spawn-alert): a short text when an enemy respawns
- [Sound Mixer](#%EF%B8%8F-sound-mixer): the volume of every type of sound, one by one
- [Install in 1 minute](#install-1-minute) (Kute)
- [Install in the browser](#install-in-the-browser-pearl-chrome) (Pearl, Chrome...)
- [Install in Pearl as a game pack](#install-in-pearl-as-a-game-pack) (Pearl only)

---

## 🎯 Kovaaks Simulator

Makes Krunker sound like an aim trainer (Kovaak's).

- **Hit sounds go higher and higher** while you keep hitting (head or body). Stop hitting for half a second and it starts low again. You *hear* your tracking.
- **Your own gunshots are muted**, so you only hear your hits.
- **Kill sound**: the headshot sound now plays when **you get a kill**, instead of on every headshot.
- **Your own character is muted**: no more footsteps, jumps, slides, knife swings, reloads or aim sounds from you. You still hear the enemies, your hits and kills.
- **No loud sound when a Turf Wars game starts.**

> 💡 Use it with my mod **LombreKovaaksHS** the first time: it makes the effect very clear.

**Demo (sound ON):**

https://github.com/user-attachments/assets/bb83665b-88da-4f4c-9563-6a36cbde3155

<details>
<summary><b>Settings</b> (in the <b>Modules</b> menu)</summary>

| Setting | What it does | Default |
|---|---|---|
| status | Turns the script on or off | on |
| reset delay | Time (ms) without a hit before the pitch goes back to normal | 500 |
| pitch increment | How much higher each hit sounds | 0.5 |
| max pitch | The highest the pitch can go | 10 |
| hitmarker sounds | Which game sounds get the pitch effect | hit_0, crit_0, crit_1 |
| kill sound volume | Volume of the kill sound | 0.5 |
| mute my character | Mutes all the sounds of **your** character (steps, jump, slide, knife, reload, aim, weapon swap) | on |
| mute turf wars start | Mutes the loud sound at the start of Turf Wars games | on |
| kill sound you text color / username | How the script spots **your** kills in the kill feed (see below) | white / You |

**"I can't change my name with it!"** These two settings do **not** change your name or color in the chat.
The script reads the kill feed: when it sees **"You"** written in **white**, it plays the kill sound.
Only change them if your kill feed shows something else (another color, another language...).

</details>

---

## 🔇 No Custom Weapon Sounds

Weapon skins with custom sounds (quacks, lasers, memes...) play the **normal gun sound** instead.
If you use a mod with its own gun sounds, you get the mod's sounds.

You choose: **your** weapons, **enemy** weapons, or both.

**Demo (sound ON):**

https://github.com/user-attachments/assets/9140150a-fb5f-42c0-a179-41aa5713e469

<details>
<summary><b>Settings</b> (in the <b>Modules</b> menu)</summary>

| Setting | What it does | Default |
|---|---|---|
| status | Turns the script on or off | on |
| my weapons | Normal sounds for your guns | on |
| ennemi weapons | Normal sounds for enemy guns | on |

</details>

---

## 👤 No Skins

Every player shows the **default look**: no weapon skins, hats, back items, faces or dyes.
Easier to read fights, and no flashy skins in your face.

- Only **your screen** changes: other players still see their skins.
- It applies to **everyone, you included**.
- Some **melee** items can still show.

![No Skins on the Krunker Plaza](media/no-skins.jpg)

<details>
<summary><b>Settings</b> (in the <b>Modules</b> menu)</summary>

| Setting | What it does | Default |
|---|---|---|
| status | Turns the script on or off (works from the next game you join) | on |

**How it works:** custom games have a "No Cosmetics" option. When you join a game, the script turns this option on for you only, so the game itself shows everyone with default skins.

</details>

---

## 🔔 Spawn Alert

When an **enemy respawns**, a short text shows at the top of your screen: **"Name spawned"**.

- **The name only**, never where the enemy is.
- In **FFA**: every other player. In **team modes**: only the other team.
- Your own spawn (and the players already alive when you spawn) don't trigger it.

![Spawn Alert in game](media/spawn-alert.jpg)

<details>
<summary><b>Settings</b> (in the <b>Modules</b> menu)</summary>

| Setting | What it does | Default |
|---|---|---|
| status | Turns the script on or off | on |
| display time | How long the text stays (ms) | 2000 |
| text color | Color of the text | #ff5c5c |
| text size | Size of the text (px) | 22 |

</details>

---

## 🎚️ Sound Mixer

Change the volume of **each type of sound** on its own, from 0% (muted) to 200%.
Its menu in Modules has **4 sections**:

- **my sounds**: your shots, footsteps, jump / land / slide, melee, reload / aim / equip, hitmarkers, kill and headshot.
- **enemy sounds**: the other players' shots, footsteps, jump / land / slide, melee, reload / aim / equip, plus the damage you take and the bullets flying near you.
- **ally sounds**: one slider for **every sound your teammates make** (team modes). Put it at 0 to mute your allies.
- **other sounds**: game mode sounds, countdown, taunts and sprays, menu and store, music and ambient, everything else, and **any single sound** by its name.

![Sound Mixer in the Modules menu](media/sound-mixer.jpg)

<details>
<summary><b>Settings</b> (in the <b>Modules</b> menu)</summary>

| Setting | What it does | Default |
|---|---|---|
| status | Turns the script on or off | on |
| the sliders | Volume of that type of sound (%) | 100 |
| custom sounds (other sounds) | Volume of precise sounds, by name: `{ "pop_3": 0, "weapon_4*": 50 }`. A name ending with `*` takes every sound starting with it. Wins over the sliders | `{}` |
| show sound names (other sounds) | Shows the last sounds played (name, menu, volume) at the bottom right, to know which name to put in custom sounds | off |

**Good to know:**
- 0% mutes the sound. Above 100%, a sound can only go up to the game's max volume.
- The other scripts still apply: if **Kovaaks** mutes a sound, the Sound Mixer can't bring it back.
- To know who is an ally, the script reads each player's **team** when they appear (never where they are).

</details>

---

## ⚙️ Lombre Modules

Adds the **Modules** button to the Krunker menu, with the settings of all the scripts (search, import / export, reset).
It's installed automatically and the other scripts need it.
If it's missing, the scripts still work and show a notice: click **How to install**, or **Don't show again** to hide it for good.

---

## Install (1 minute)

> You need **Kute** installed and opened at least once.

### Option A: copy and paste (fastest)

1. Press **Windows + R** on your keyboard.
2. Paste this line and press **Enter**:

   ```
   powershell -c "irm https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/install.ps1 | iex; pause"
   ```

3. A window says **Done!**: press Enter, then **restart Kute**.

### Option B: download and double-click

1. **[Click here to download](https://github.com/LombreBlanche34/LombreScripts/archive/refs/heads/main.zip)**.
2. Right-click the ZIP, then **Extract All**.
3. Double-click **install.bat**.
   If Windows shows a blue warning: click **More info**, then **Run anyway**.
4. **Restart Kute**.

---

## Install in the browser (Pearl, Chrome...)

For those who play Krunker in a browser: **Pearl**, Chrome, Edge, Brave, Opera GX...
The scripts come as an extension, with the same **Modules** menu and the same settings.

1. **[Click here to download the extension](https://github.com/LombreBlanche34/LombreScripts/releases/download/extension/LombreScripts-extension.zip)**.
2. Right-click the ZIP, then **Extract All**. Keep the folder somewhere you won't delete it (Documents for example): the browser loads the scripts from it.
3. Open the **extensions page** of your browser: type `chrome://extensions` in the address bar (or open it from the browser's menu).
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and choose the extracted folder (the one with `manifest.json` inside).
6. **Reload Krunker**.

> ⚠️ Don't use the browser extension and Kute's install at the same time in the same place: on Kute, use the Kute install above.

---

## Install in Pearl as a game pack

In **Pearl**, you can also get the scripts as a **game pack**: one file, nothing to extract, no developer mode.

1. **[Click here to download the game pack](https://github.com/LombreBlanche34/LombreScripts/releases/download/extension/LombreScripts.pearl)** (`LombreScripts.pearl`).
2. Open the file: Pearl shows what is in it (6 scripts) and adds it.
   If you already have Krunker in Pearl (another pack, like cuffuffles' one), Pearl asks: **add it as a new game**, or use **Merge packs** to get both packs in one Krunker.
3. Start Krunker from Pearl (**Krunker LombreScripts** if you added it as a new game).

> ⚠️ Use the game pack **or** the extension, not both: the scripts would run twice.

---

## Use

- In game, press **Esc** and click **Modules** to change the settings.
- Turn a script off: its **status** setting in the Modules menu. On Kute you can also use **Kute settings, Client, Manage Userscripts**, and untick it.

## Update

When a new version is out, a message shows up in game. Your settings are kept.

- **Kute:** run the install again (Option A or B): it replaces the old files.
- **Browser:** download the ZIP again and extract it **over the old folder** (replace the files). Then on the extensions page, click the **reload arrow** on LombreScripts and reload Krunker.
- **Pearl game pack:** download `LombreScripts.pearl` again, open it and choose **Update**. Your settings and the mods you added yourself stay.

## Uninstall

- **Kute:** delete the files in `Documents\kute\scripts`: `lombreModules.js`, `kovaaks.js`, `noCustomWeaponSounds.js`, `noSkins.js`, `spawnAlert.js`, `soundMixer.js`.
- **Browser:** on the extensions page, click **Remove** on LombreScripts, then delete the folder.
- **Pearl game pack:** open `chrome://gaming` and remove **Krunker LombreScripts**. If you merged it into another Krunker, choose **Mods** on that game and switch off the 6 LombreScripts scripts.

## Help

Questions or bugs: [Discord](https://discord.gg/9aUJK9yAq9)
