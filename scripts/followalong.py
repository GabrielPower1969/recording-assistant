#!/usr/bin/env python3
"""跟读版 (listen, then repeat): a recording version for someone who cannot read the script yet.

Every line of an existing version is split into short phrases, and every phrase gets its own reference clip cut
from an existing recording of that line (a TTS voice, a parent's take), so the reader presses R to hear it and
then says it. Cut points come from Paraformer character timings, placed in the middle of the silence between two
phrases. Everything runs on this machine.

    python3 followalong.py --lines <version>/lines.json --clips <folder with <id>.wav or .mp3> --out <new version folder>
                           [--name 慕溪跟读版] [--max 9] [--names 路得,拿俄米] [--asr-dir <folder with <id>.chars.json>]

--max    longest phrase in Chinese characters before a new one starts (default 9; a four-year-old manages 4-9)
--names  proper names the dictation may mishear; phrases that contain one list it in `names`
Then put it on the coach's list:  python3 serve.py <new version folder> --name "<project>" --group "<group>"
Chinese only for now: the split counts Han characters and the timings come from Paraformer-zh.
"""
import argparse, difflib, json, re, subprocess, sys, tempfile
from pathlib import Path

HAN = re.compile(r"[一-鿿]")


def han(s):
    return len(HAN.findall(s))


def phrases(text, longest):
    parts = [p for p in re.split(r"(?<=[，。！？；、…—])", text) if p.strip()]
    merged = []
    for p in parts:                       # a piece with no character in it (…… ——) belongs to the one before
        if merged and not HAN.search(p):
            merged[-1] += p
        else:
            merged.append(p)
    res, cur = [], ""
    for p in merged:
        if cur and (han(cur) >= 4 and han(cur) + han(p) > longest or han(cur) >= longest):
            res.append(cur)
            cur = p
        else:
            cur += p
    if cur:
        if res and han(cur) < 3:          # never leave one or two characters on their own
            res[-1] += cur
        else:
            res.append(cur)
    return [r.strip() for r in res]


def duration(f):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)]))


def char_timings(clips, ids, asr_dir):
    """<id>.chars.json for every line: reuse what is in asr_dir, run Paraformer (menv asr) for the rest."""
    todo = [i for i in ids if not (asr_dir / f"{i}.chars.json").exists()]
    if todo:
        for i in todo:
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(clips[i]), "-ar", "16000", "-ac", "1", str(asr_dir / f"{i}.wav")], check=True)
        r = subprocess.run(["menv", "asr", "--engine", "paraformer", *[f"{i}.wav" for i in todo]], cwd=asr_dir, capture_output=True, text=True)
        if r.returncode:
            sys.exit(f"menv asr failed:\n{r.stderr[-800:]}")
    return {i: json.loads((asr_dir / f"{i}.chars.json").read_text()) for i in ids}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lines", type=Path, required=True)
    ap.add_argument("--clips", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--name", default="跟读版")
    ap.add_argument("--max", type=int, default=9)
    ap.add_argument("--names", default="")
    ap.add_argument("--asr-dir", type=Path)
    a = ap.parse_args()

    src = json.loads(a.lines.read_text())
    src = src if isinstance(src, list) else src["lines"]
    clips = {}
    for L in src:
        f = next((a.clips / f"{L['id']}{e}" for e in (".wav", ".mp3", ".m4a") if (a.clips / f"{L['id']}{e}").exists()), None)
        if not f:
            sys.exit(f"no clip for {L['id']} in {a.clips}")
        clips[L["id"]] = f
    names = [n for n in a.names.split(",") if n] + sorted({n for L in src for n in L.get("names", [])})
    tmp = tempfile.TemporaryDirectory()
    asr_dir = a.asr_dir or Path(tmp.name)
    asr_dir.mkdir(parents=True, exist_ok=True)
    timings = char_timings(clips, [L["id"] for L in src], asr_dir)

    (a.out / "ref").mkdir(parents=True, exist_ok=True)
    out, order, merged_back = [], 0, 0
    for L in src:
        lid, text, chars = L["id"], L["t"], timings[L["id"]]
        ph = phrases(text, a.max)
        script = [(i, k) for i, p in enumerate(ph) for k in HAN.findall(p)]
        heard = "".join(c["t"] for c in chars)
        match = {}
        for b in difflib.SequenceMatcher(None, "".join(k for _, k in script), heard, autojunk=False).get_matching_blocks():
            for j in range(b.size):
                match[b.a + j] = b.b + j
        span = {}                           # phrase -> first and last heard character
        for si, (pi, _) in enumerate(script):
            if si in match:
                lo, hi = span.get(pi, (match[si], match[si]))
                span[pi] = (min(lo, match[si]), max(hi, match[si]))
        dur = duration(clips[lid])
        cuts = [0.0]
        for pi in range(len(ph) - 1):
            if pi in span and pi + 1 in span:
                e, s = chars[span[pi][1]]["e"], chars[span[pi + 1][0]]["s"]
                cuts.append(round((e + s) / 2, 3) if s > e else e)
            else:
                cuts.append(None)            # this boundary was not heard clearly: keep the two phrases together
        texts, starts = [], []
        for pi, p in enumerate(ph):
            if pi > 0 and cuts[pi] is None:
                texts[-1] += p
                merged_back += 1
            else:
                texts.append(p)
                starts.append(cuts[pi])
        starts.append(dur)
        role, _, mood = (L.get("m") or "").partition("｜")
        mood = re.split(r"[；;，,。｜]", mood)[0]
        for gi, p in enumerate(texts):
            pid = f"{lid}_{chr(97 + gi)}"
            t0, t1 = max(0.0, starts[gi] - 0.08), min(dur, starts[gi + 1] + 0.12)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", str(t0), "-to", str(t1), "-i", str(clips[lid]),
                            "-af", "afade=t=in:d=0.03,areverse,afade=t=in:d=0.08,areverse", "-ac", "1", "-b:a", "128k",
                            str(a.out / "ref" / f"{pid}.mp3")], check=True)
            order += 1
            out.append({"id": pid, "order": order, "size": "mid", "anySize": True, "chapter": L.get("chapter", ""), "t": p,
                        "m": f"{role}｜{mood}" if mood else role, "d": f"先按 R 听一遍，再学着说。整句是：{text}",
                        "names": [n for n in names if n in p], "target": round(t1 - t0, 2), "lang": "zh", "ref": f"{pid}.mp3"})
    (a.out / "lines.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
    (a.out / "session.json").write_text(json.dumps({"name": a.name}, ensure_ascii=False))
    longest = max(out, key=lambda x: han(x["t"]))
    print(f"{len(src)} lines -> {len(out)} phrases in {a.out}")
    print(f"longest: {longest['id']} ({han(longest['t'])} characters); boundaries not heard, kept together: {merged_back}")
    print(f"next: python3 {Path(__file__).with_name('serve.py')} {a.out} --name \"<project>\" --group \"<group>\"")


if __name__ == "__main__":
    main()
