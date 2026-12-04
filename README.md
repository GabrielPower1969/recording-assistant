<picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/banner-dark.svg"><img alt="Recording Assistant: read a script to camera line by line. The software keeps sound and picture in step, saves and checks every take." src="docs/readme/banner-light.svg" width="100%"></picture>

<p align="center">
  <img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-1F5FA8">
  <img alt="Python standard library" src="https://img.shields.io/badge/core-Python%20stdlib-1F5FA8">
  <img alt="Runs in Chrome" src="https://img.shields.io/badge/runs%20in-Chrome-E2452D">
  <img alt="Nothing uploaded" src="https://img.shields.io/badge/uploads-none-E2452D">
</p>

## 1 · What it is

**You have a script and a camera, and you want clean takes without fiddling. Recording Assistant is a local web page that shows your script like a teleprompter, records sound and picture together, saves each take the moment you stop, and tells you only about the problems you cannot fix later.**

Before: you juggle a script on one screen, a recorder on another, and find out afterwards that a take clipped or skipped a sentence. After: you read one segment at a time; the text scrolls at your pace, a thumbs-up starts a take, the take is on disk and checked a second later, and one command exports the takes you picked, cut and levelled. Everything runs on your machine.

<img alt="The recording page with the English demo script: stress marks on Sam and test, pause bars, the camera preview with a framing guide on the right, and the round tape-recorder keys at the bottom" src="docs/readme/shot-main.png" width="100%">

<sub>A real run of the demo session on 2026-12-05 (Chrome's test camera stands in for a webcam). The red line at the bottom is the app's own low-disk warning, raised because the test machine had about 1 GB free. The interface is in Chinese; scripts can be in English or Chinese.</sub>

## 2 · Architecture

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture-dark.svg"><img alt="Architecture: you (lines.json, camera and microphone, optional glass teleprompter) read into the page in Chrome (coach.html, vision_worker.js), which sends each take to the Python server (serve.py, analyze.py, export.py), which writes takes, lossless audio and exports to your disk." src="docs/readme/architecture-light.svg" width="100%"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/flow-dark.svg"><img alt="One take: count down, read, stop, check, pick, export." src="docs/readme/flow-light.svg" width="100%"></picture>

## 3 · Screenshots

| The project list (day) | A take just saved (night) |
|---|---|
| <img alt="Home page: every recording project on this computer, devices and the seven-step how-to" src="design/screenshots/home-light.png"> | <img alt="Night look: a card in the middle says segment 1 is saved and the next one is coming" src="design/screenshots/take-saved-dark.png"> |
| **Before a take: script with tone and picture notes** | **Every key and gesture (press ?)** |
| <img alt="Recording page before a take, with tone and picture notes above the Chinese script" src="design/screenshots/studio-light.png"> | <img alt="Key sheet: recording, gestures, script, teleprompter, picture and review" src="design/screenshots/keys-light.png"> |

<sub>From <code>design/screenshots/</code>, rendered from the real page with a synthetic camera. More, in day and night, with permanent links: <a href="design/README.md"><code>design/README.md</code></a>.</sub>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/stats-dark.svg"><img alt="0 Python packages for the core, 7 lighting checks, 22 keyboard shortcuts plus 3 hand gestures, -20 LUFS exports. Lines of code: coach.html 2384, serve.py 927, analyze.py 254, followalong.py 145, tts.py 100, vision_worker.js 90, export.py 86." src="docs/readme/stats-light.svg" width="100%"></picture>

## 4 · Install

**Mac (or Linux) without Docker.** The core uses only the Python standard library.

```bash
git clone https://github.com/GabrielPower1969/recording-assistant.git && cd recording-assistant
mkdir -p sessions/demo && cp examples/demo/lines.json sessions/demo/
python3 scripts/serve.py sessions/demo --no-whisper
```

Open <http://localhost:8765/> in Chrome and allow the camera and microphone.

<img alt="Terminal: serve.py puts the demo project on the list, 3 segments, 0 takes, and prints the address to open in Chrome" src="docs/readme/terminal.svg" width="100%">

**Docker (Linux or Mac).** `docker compose up -d`, then open <http://localhost:8765/>. A demo script loads into `sessions/demo/`; `SESSION=my-talk docker compose up -d` starts another. On Linux, if your user ID is not 1000, also set `RA_UID=$(id -u) RA_GID=$(id -g)`. The Docker setup has not been run end to end yet, so please report problems.

**The listening check (Apple Silicon only).** It finds skipped or changed words:

```bash
python3 -m venv .venv && .venv/bin/pip install mlx-whisper
python3 scripts/serve.py sessions/demo --whisper-python .venv/bin/python
```

The model downloads once from Hugging Face; after that, audio is transcribed locally. The Docker image has no listening check; every other check works.

**One address for every project (Mac).** `scripts/install_service.sh` starts the coach at login, so <http://localhost:8765/> always opens on the list of every recording project on this computer.

| You need | Version | Why |
|---|---|---|
| Python | 3.10+ | The server. Standard library only |
| ffmpeg | any recent | Reads levels and makes the exports |
| Google Chrome | any recent | Camera, microphone and the recorder. Other browsers are untested |
| mlx-whisper | optional, Apple Silicon | The listening check (skipped words) |
| Face and hand models | downloaded once, about 23 MB | Lighting check and gestures; checked against pinned SHA-256 hashes (`scripts/fetch_vision.py`). Without them recording still works |

**Export the picked takes.**

```bash
python3 scripts/export.py sessions/demo out/demo
```

One `.wav` and one `.mp4` per picked segment, cut to the spoken span and levelled to -20 LUFS, plus `manifest.json`. Takes are never changed.

**As a Claude Code skill.** Clone this repository to `.claude/skills/recording-coach`; Claude reads [`SKILL.md`](SKILL.md). [`CLAUDE.md`](CLAUDE.md) is the map for working on the code.

<details><summary><b>Every key and gesture</b></summary>

| Key | What it does |
|---|---|
| Space | Start or stop a take |
| C or Enter | Start over: drop the take in progress and count down again |
| Esc | Cancel this take without saving |
| + − | Text size: the teleprompter when one is showing, the script on the page otherwise |
| H | Hand gestures on or off |
| O | Open the folder that holds the recordings, in Finder |
| E | Change the wording of this segment. Saved in `edits.json` beside the script and used at once |
| Z | Long or short segments. A segment written as one piece is also offered cut at its long pauses (`//`) |
| ? | The full list of keys and gestures, on whichever screen has the focus |
| P | Pick the latest take and go to the next segment |
| ← → | Change segment when idle; move the reading position while recording |
| ↑ ↓ | Change scroll speed |
| T | Teleprompter for a glass rig, on a second screen when there is one |
| Shift+T | Teleprompter on this screen, whatever else is connected |
| M / K / L | In the teleprompter: flip the text / show yourself / scroll on or off |
| W | Play the take you just recorded, from the start, filling the screen. Esc closes it |
| X | See yourself full screen with the lighting readings. X or Esc goes back |
| G | Framing guide: grid, head-and-shoulders outline, eye line. Never recorded |
| ⛶ on the preview | Full-screen preview, to set up framing before a take. Esc exits |
| B | Switch to the next version of this project (for example Chinese ↔ English) |
| V | Review what was recorded: one row a segment, open a row for its other takes, delete or clean up in one click |
| R / S | Play the reference clip / the standard pronunciation (English) |

| Gesture (hold about a second) | What it does |
|---|---|
| 👍 thumb up | Start a take |
| 👎 thumb down | Start over |
| 🙅 forearms crossed | Cancel this take |

The hands are found by MediaPipe Gesture Recognizer, in the browser, on this machine, in a worker so the page never waits for it. The hands have to leave the pose before the next gesture counts.

</details>

<details><summary><b>Writing a script (lines.json)</b></summary>

Each version of a project is a folder with a `lines.json`: a list of segments.

```json
{
  "id": "hello",
  "chapter": "Opening",
  "m": "Relaxed, like greeting a friend",
  "d": "Look into the lens. Smile before you speak.",
  "t": "Hi, / I'm *Sam*. // This is a {thorough|THUH-ruh} test.",
  "size": "long",
  "order": 1
}
```

Marks in `t`: `*word*` for stress, ` / ` for a pause, ` // ` for a longer pause, `{word|sounds like}` for a reading aid. In a Chinese line, an English word is followed by its meaning in full-width brackets, `volunteer（志愿者）`: the prompter shows it small and dim, it takes no prompter time and the missed-word check ignores it, while exports and subtitles keep it. An English term with no meaning written after it gets one automatically the first time it appears, learnt from the other segments and from an optional `glossary.json` (`{"coffee chat": "咖啡交流会"}`). In a Chinese line a pause is shown as a new line; English lines keep ｜ and ｜｜.

Optional fields: `zh` (translation), `p` (pronunciation note), `names` (names the transcript may mishear), `target` (original length in seconds), `ref` (a clip in `ref/`), `parts` (show the segment line by line), `lang: "zh"` (Chinese segment), `covers` and `anySize` (long and medium segment views). [`SKILL.md`](SKILL.md) describes them all.

</details>

<details><summary><b>How the checks work: voice-following, sync, lighting</b></summary>

**The text follows your voice.** The scroll has three settings: follow me, steady and still. “Follow me” never recognises words. It listens for when you are speaking and how fast the syllables come, so the text speeds up and slows down with you and waits while you pause. After each take read to the end it corrects itself against the syllable count of the script.

**Picture and sound in step.** Every camera delivers its picture late by its own amount. The delay is measured per microphone and camera, never assumed: three claps in front of the face (Devices panel) give the median offset, stored in `calibration.json`; −10 / +10 trims it by ear. Takes stay as recorded; playback holds the sound back and the export shifts the picture.

**Small differences from the script are fine.** A take that differs by a few words is marked as information. Only a large gap (most of a sentence missing) asks you to listen again.

**Lighting** (the 打光 panel) finds the face with [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) (Apache-2.0, 478 face points, in your browser), then measures:

| Check | How | Working target |
|---|---|---|
| Exposure | Median skin brightness on the forehead and cheeks | 45–70% |
| Key-to-fill ratio | One cheek against the other, in stops | up to 2:1 |
| Clipping | Pixels at 97% or more inside the face outline | under 1% |
| Background | Wall beside the head against the face | no more than half a stop brighter |
| Skin hue | Angle on a vectorscope against the skin-tone line (about 123°) | within 10° |
| Framing | Eye line, face size and position against the guide | eyes on the gold line |
| Consistency | Exposure and hue against the session baseline | within a quarter stop and 5° |

The first picked take becomes the baseline, or press **以现在为准**. The targets are common working values, not a standard. Only clipping and a very dark face cannot be fixed later. The most common reason takes differ from day to day is automatic exposure and white balance in the camera: set both to manual in the camera's own software.

| The machine can check | It cannot check |
|---|---|
| Clipping and very low level | Whether the tone is right |
| Skipped or changed words (with the listening check) | Whether the pronunciation is natural |

</details>

<details><summary><b>Projects, storage, deleting, backup, limits</b></summary>

**Many projects.** The home page lists every project, the one used last at the top: search (`/`), order by last used, created, last take, name, progress or disk space, and file projects into groups (`serve.py ... --group "My app"`). Each folder of a project is one **version** (for example the Chinese reading and the English dub); **B** switches between them. The list is kept in `~/.recording-coach.json`; a new empty folder defaults to `~/Downloads/recording-coach/`.

**Where takes go.** `<session>/takes/`, plus `<version>/audio/<take>.wav` when “另存无损声音” is ticked (the default; lossless sound copied bit for bit). The page shows the folder, the session size and the free disk space.

**Deleting.** “删除” moves a take to the Mac Trash, so you can put it back (in Docker: `takes/.trash/`). “Keep only the last take” is on by default: a new take of a segment sends the earlier ones to the Trash. The bin on a take means “again”: it deletes and starts the countdown. The app never erases a file. **关摄像头** saves the current take and turns the camera off; after 10 minutes with no input the page does this by itself, never during a take.

**Backup.** `scripts/backup.sh /path/to/target`; to restore, unpack the tar in the project folder and run `docker compose up -d`.

**Limits.** Video is high-bitrate H.264 from the browser, not lossless. The A/V offset defaults to 0 for a new microphone and camera pair until you clap. Tested in Chrome only. Laid out for Mac, Windows and iPad screens; phones are not supported. The native Mac run has been tested end to end with simulated devices.

</details>

## 5 · The architecture in plain words

Think of it as **a small radio studio with a patient producer.** You sit at the microphone with the script. The producer holds up one page at a time, rolls the tape when you nod, files every take in the cabinet the second you stop, and only taps the glass when something is really wrong.

| Part | In plain words | Where in the code |
|---|---|---|
| The script stand | Shows one segment at a time, with stress and pause marks, and scrolls at your pace | [`assets/coach.html`](assets/coach.html) |
| The tape machine | Records sound and picture on one clock and sends each take to the server when you stop | [`assets/coach.html`](assets/coach.html) |
| The producer's eyes | Watches your hands for start, again and cancel, and your face for the lighting readings, all in the browser | [`assets/vision_worker.js`](assets/vision_worker.js) |
| The filing clerk | A small Python server that saves each take at once and keeps the list of projects | [`scripts/serve.py`](scripts/serve.py) |
| The sound engineer | Checks level, silence and pace, and (optionally) listens for skipped words | [`scripts/analyze.py`](scripts/analyze.py) |
| The editor | Cuts the picked takes to the spoken part and makes them equally loud | [`scripts/export.py`](scripts/export.py) |
| The house style | The tape-recorder look: aluminium plate, round keys, red only for recording | [`design/DESIGN.md`](design/DESIGN.md), [`design/tokens.css`](design/tokens.css) |

**Follow one take:** you press Space (or hold up a thumb, seen by the **producer's eyes**). After the countdown the **script stand** scrolls with your voice while the **tape machine** records. You press Space again; the take goes to the **filing clerk**, which writes it to `takes/` straight away, and the **sound engineer** checks it a moment later. A card says “saved”, the take is picked and the next segment comes up. At the end, the **editor** turns the picked takes into one `.wav` and one `.mp4` each, at -20 LUFS.

**Why it is built this way:** people should spend their attention on expression, so the software does the levels, silence, timing and formats, and warns only about what cannot be fixed later (clipping, a very dark face, a missing sentence). Saving every take at once means a crash never loses a good reading. And everything stays on the machine, because a recording of your voice and face is yours.

---

<details><summary><b>中文速览</b></summary>

**一句话：** 录音教练：对着镜头按稿子逐段读，其他交给软件。本地网页提供提词器（跟着你的语速滚动），声音和画面用同一个时钟录，每遍停下就存盘并自动检查音量、留白、语速和漏读，最后导出选中的遍数（-20 LUFS）。所有数据都留在本机，不上传。界面是中文。

**怎么装：** `git clone` 后 `mkdir -p sessions/demo && cp examples/demo/lines.json sessions/demo/`，再 `python3 scripts/serve.py sessions/demo --no-whisper`，用 Chrome 打开 http://localhost:8765/。核心只用 Python 标准库，还要 ffmpeg。或 `docker compose up -d`。Mac 上 `scripts/install_service.sh` 开机自启。听写检查只在 Apple Silicon 原生运行时有（装 `mlx-whisper`）。

**架构一句话：** 像一间有耐心制作人的小录音棚：`coach.html` 是提词架和录音机，`vision_worker.js` 看手势和脸（打光），`serve.py` 立刻把每一遍存盘，`analyze.py` 检查，`export.py` 剪好并统一响度。

</details>

<sub>[MIT](LICENSE) · © 2026 Gabriel Chen · Christchurch, New Zealand</sub>
