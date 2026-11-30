// Face lighting and hand gestures, run off the page's main thread.
// The page hands over a camera frame (a VideoFrame, no pixels copied); this worker shrinks it, runs MediaPipe and
// answers with plain numbers. Shrinking a 4K frame and reading model results back from the GPU used to run on the
// main thread and froze the page for up to 1.6 s while the GPU was busy (recording, Whisper, TTS); here it can only
// slow these checks, never the page or the recording.
// A classic worker on purpose: MediaPipe's loader needs importScripts, which module workers do not have.
'use strict';
let face = null, hands = null, canvas = null, ctx = null, lib = null;

const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const PATCH = { forehead: [151, 108, 337], cheekA: [50, 101, 118], cheekB: [280, 330, 347], chin: [199, 175] };
const LW = 640, GW = 480;
const lin = y => Math.pow(Math.max(1, y) / 255, 2.2); // back to linear light, so differences read as camera stops
const stops = (a, b) => Math.log2(lin(a) / lin(b));
const median = a => { if (!a.length) return NaN; const s = Float32Array.from(a).sort(); return s[s.length >> 1]; };
function inPoly(x, y, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }

async function load(what) {
  lib ||= await import('/vendor/vision_bundle.mjs');
  const files = await lib.FilesetResolver.forVisionTasks('/vendor/wasm');
  const make = what === 'face'
    ? delegate => lib.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '/vendor/face_landmarker.task', delegate }, runningMode: 'IMAGE', numFaces: 1 })
    : delegate => lib.GestureRecognizer.createFromOptions(files, { baseOptions: { modelAssetPath: '/vendor/gesture_recognizer.task', delegate }, runningMode: 'VIDEO', numHands: 2 });
  const m = await make('GPU').catch(() => make('CPU'));
  if (what === 'face') face = m; else hands = m;
}

const shrink = (frame, w) => createImageBitmap(frame, { resizeWidth: w, resizeHeight: Math.round(w * frame.displayHeight / frame.displayWidth), resizeQuality: 'low' });

function gesture(bmp, t) {
  const r = hands.recognizeForVideo(bmp, t);
  return { landmarks: (r.landmarks || []).map(h => h.map(p => ({ x: p.x, y: p.y }))),
    gestures: (r.gestures || []).map(g => g.map(c => ({ categoryName: c.categoryName, score: c.score }))) };
}

// Measured the way a camera operator reads a face: skin exposure on the forehead and cheeks, the key-to-fill ratio
// between the cheeks, clipped highlights inside the face outline, the face against the wall behind it, and skin hue.
function measureLight(bmp) {
  const W = bmp.width, H = bmp.height;
  if (!canvas) { canvas = new OffscreenCanvas(W, H); ctx = canvas.getContext('2d', { willReadFrequently: true }); }
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  ctx.drawImage(bmp, 0, 0);
  const lm = face.detect(canvas).faceLandmarks?.[0];
  if (!lm) return { none: true };
  const px = ctx.getImageData(0, 0, W, H).data, P = i => [lm[i].x * W, lm[i].y * H];
  const luma = i => .2126 * px[i] + .7152 * px[i + 1] + .0722 * px[i + 2];
  const faceW = Math.hypot(P(234)[0] - P(454)[0], P(234)[1] - P(454)[1]), r = Math.max(2, faceW * .06);
  const sample = ids => { const out = { y: [], cb: [], cr: [], x: 0 };
    for (const id of ids) { const [cx, cy] = P(id); out.x += cx / ids.length;
      for (let y = Math.max(0, cy - r | 0); y <= Math.min(H - 1, cy + r); y++) for (let x = Math.max(0, cx - r | 0); x <= Math.min(W - 1, cx + r); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        const i = (y * W + x) * 4, R = px[i], G = px[i + 1], B = px[i + 2];
        out.y.push(luma(i)); out.cb.push(-.1146 * R - .3854 * G + .5 * B); out.cr.push(.5 * R - .4542 * G - .0458 * B);
      } }
    return out; };
  const fh = sample(PATCH.forehead), ca = sample(PATCH.cheekA), cb = sample(PATCH.cheekB), ch = sample(PATCH.chin);
  const all = [...fh.y, ...ca.y, ...cb.y, ...ch.y], skin = median(all);
  const [L, R] = ca.x < cb.x ? [ca, cb] : [cb, ca]; // the picture's left is the speaker's right cheek
  // Clipping and background: inside the face outline, and beside the head down to the chin.
  const oval = FACE_OVAL.map(P), xs = oval.map(p => p[0]), ys = oval.map(p => p[1]);
  const x0 = Math.max(0, Math.min(...xs) | 0), x1 = Math.min(W - 1, Math.max(...xs) | 0), y0 = Math.max(0, Math.min(...ys) | 0), y1 = Math.min(H - 1, Math.max(...ys) | 0);
  let clip = 0, n = 0;
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) if (inPoly(x, y, oval)) { n++; if (luma((y * W + x) * 4) >= 247) clip++; }
  const bg = [], pad = (x1 - x0) * .25;
  for (let y = 0; y < y1; y += 4) for (let x = 0; x < W; x += 4) if (x < x0 - pad || x > x1 + pad) bg.push(luma((y * W + x) * 4));
  const keep = a => a.filter((_, i) => all[i] < 247); // clipped skin has lost its colour
  const cbs = [...fh.cb, ...ca.cb, ...cb.cb, ...ch.cb], crs = [...fh.cr, ...ca.cr, ...cb.cr, ...ch.cr];
  const mcb = median(keep(cbs)), mcr = median(keep(crs));
  const eye = (lm[33].y + lm[263].y) / 2, chin = lm[152].y;
  return { face: Math.round(skin / 2.55), side: +stops(median(L.y), median(R.y)).toFixed(2), clip: +(clip / Math.max(1, n) * 100).toFixed(1),
    bg: +stops(skin, median(bg)).toFixed(2), hue: +(Math.atan2(mcr, mcb) * 180 / Math.PI).toFixed(1), sat: +(Math.hypot(mcb, mcr) / 1.28).toFixed(1),
    eye: +eye.toFixed(3), size: +((chin - eye) / .23).toFixed(2), x: +(1 - lm[1].x).toFixed(3), // x as seen in the mirrored preview
    oval: FACE_OVAL.map(i => [1 - lm[i].x, lm[i].y]), dots: [...PATCH.forehead, ...PATCH.cheekA, ...PATCH.cheekB, ...PATCH.chin].map(i => [1 - lm[i].x, lm[i].y]) };
}

onmessage = async e => {
  const m = e.data, reply = x => postMessage({ id: m.id, ...x });
  if (m.k === 'init') {
    try { await load(m.what); reply({ ok: true }); } catch (err) { reply({ ok: false, why: String(err?.message || err) }); }
    return;
  }
  const frame = m.frame;
  let bmp = null;
  try {
    if (m.k === 'gesture' && hands) { bmp = await shrink(frame, GW); frame.close(); reply({ res: gesture(bmp, m.t) }); }
    else if (m.k === 'light' && face) { bmp = await shrink(frame, LW); frame.close(); reply({ m: measureLight(bmp) }); }
    else reply({});
  } catch (err) { reply({ why: String(err?.message || err) }); } // one bad frame
  finally { try { frame?.close(); } catch {} bmp?.close(); }
};
