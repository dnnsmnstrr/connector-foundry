// Builds the intro videos from this checkout, start to finish: the site,
// the footage, the soundtrack, the frames, and the four .mp4 files with
// their posters. Everything lands in out/intro-video/ at the repository's
// root. README.md, next to this file, says what it needs and how long it
// takes; PLAN.md is the storyboard the scripts follow.
//
// usage: node scripts/intro-video/build.mjs [cut ...] [--from=<step>]
//   cut     short, vertical, long, long-vertical; all four when none is named
//   --from  site (the default), footage, audio, frames or encode: start at
//           that step and keep what the earlier ones left in out/intro-video/
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { HERE, REPO, WEB, WORK } from "./lib.mjs";

const FPS = 30;
// The two paces. A beat is 15 frames at 120 BPM and 16 at 112.5; the hook
// and the outro are two bars each, the reveal one, and a highlight two
// bars of the first pace or three of the slower one (PLAN.md). The poster
// is the frame where the headline has settled and the first pair is seated.
const PACES = {
  first: { frames: 15 * 4 * 11, poster: 45, audio: "audio.wav" },
  long: { frames: 16 * 4 * 14, poster: 48, audio: "audio-long.wav" },
};
const CUTS = {
  short: { long: false, tall: false, file: "intro-short" },
  vertical: { long: false, tall: true, file: "intro-vertical" },
  long: { long: true, tall: false, file: "intro-long" },
  "long-vertical": { long: true, tall: true, file: "intro-long-vertical" },
};
const STEPS = ["site", "footage", "audio", "frames", "encode"];

const args = process.argv.slice(2);
const from = args.find((arg) => arg.startsWith("--from="))?.slice("--from=".length) ?? "site";
const named = args.filter((arg) => !arg.startsWith("--"));
const unknown = [
  ...named.filter((name) => !(name in CUTS)),
  ...(STEPS.includes(from) ? [] : [`--from=${from}`]),
];
if (unknown.length || args.some((arg) => arg.startsWith("--") && !arg.startsWith("--from="))) {
  console.error(
    `usage: node scripts/intro-video/build.mjs [${Object.keys(CUTS).join("] [")}] [--from=${STEPS.join("|")}]`,
  );
  process.exit(2);
}
const cuts = (named.length ? named : Object.keys(CUTS)).map((name) => CUTS[name]);
const doing = (step) => STEPS.indexOf(step) >= STEPS.indexOf(from);

// One program at a time, its output passed through: a capture that fails
// stops the build where it failed.
function run(label, command, commandArgs, cwd = WEB) {
  console.log(`\n== ${label}`);
  const started = Date.now();
  const result = spawnSync(command, commandArgs, { cwd, stdio: "inherit" });
  if (result.error) throw new Error(`${command} did not start: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${label} failed (${command} exited with ${result.status})`);
  console.log(`   ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
const node = (label, script, ...scriptArgs) =>
  run(label, process.execPath, [path.join(HERE, script), ...scriptArgs]);
// What a program prints, for the checks at the end.
function read(command, commandArgs) {
  const result = spawnSync(command, commandArgs, { encoding: "utf8" });
  if (result.error || result.status !== 0)
    throw new Error(`${command} failed: ${result.error?.message ?? result.stderr}`);
  return result.stdout.trim();
}
const flags = (cut) => [...(cut.long ? ["--long"] : []), ...(cut.tall ? ["--v"] : [])];
const framesOf = (cut) =>
  path.join(WORK, ["frames", ...(cut.long ? ["long"] : []), ...(cut.tall ? ["v"] : [])].join("-"));
const frameFile = (n) => `${String(n).padStart(4, "0")}.png`;

// ------------------------------------------------------------------ site
// The footage is of this checkout's own landing page and app, so the
// video shows the catalogue and the interface as they are today.
if (doing("site")) {
  run("catalogue and OpenSCAD sources for the build", process.execPath, ["scripts/sync-scad.mjs"]);
  run("the site", process.execPath, [
    path.join(WEB, "node_modules", "vite", "bin", "vite.js"),
    "build",
    "--outDir",
    path.join(WORK, "site"),
    "--emptyOutDir",
  ]);
}

// --------------------------------------------------------------- footage
// The hero is captured once for each pace and frame; the app's three
// scenes once for each pace, and both frames crop the same footage. One
// capture at a time: each renders with OpenSCAD in the page, and two at
// once make a render miss the frame it is waited for at.
if (doing("footage")) {
  for (const cut of cuts) {
    for (const scene of ["hook", "outro"])
      node(`footage: ${cut.file}, ${scene}`, "capture-hero.mjs", scene, ...flags(cut));
  }
  for (const long of new Set(cuts.map((cut) => cut.long))) {
    for (const scene of ["library", "bench", "holes"]) {
      node(
        `footage: ${long ? "slower" : "first"} pace, ${scene}`,
        "capture-app.mjs",
        scene,
        ...(long ? ["--long"] : []),
      );
    }
  }
}

// ----------------------------------------------------------------- audio
if (doing("audio")) {
  const venv = path.join(REPO, ".venv", "bin", "python");
  const python = fs.existsSync(venv) ? venv : "python3";
  for (const long of new Set(cuts.map((cut) => cut.long))) {
    run(`soundtrack: ${long ? "slower" : "first"} pace`, python, [
      path.join(HERE, "audio.py"),
      WORK,
      ...(long ? ["long"] : []),
    ]);
  }
}

// ---------------------------------------------------------------- frames
if (doing("frames")) {
  for (const cut of cuts) {
    fs.rmSync(framesOf(cut), { recursive: true, force: true });
    node(`frames: ${cut.file}`, "render.mjs", ...flags(cut));
  }
}

// ---------------------------------------------------------------- encode
for (const cut of cuts) {
  const pace = PACES[cut.long ? "long" : "first"];
  const frames = framesOf(cut);
  const count = fs.existsSync(frames)
    ? fs.readdirSync(frames).filter((name) => /^\d{4}\.png$/.test(name)).length
    : 0;
  if (count !== pace.frames)
    throw new Error(`${cut.file}: ${count} frames in ${frames}, and the cut has ${pace.frames}`);
  const poster = path.join(frames, frameFile(pace.poster));
  const video = path.join(WORK, `${cut.file}.mp4`);
  run(`poster: ${cut.file}.jpg`, "ffmpeg", [
    "-v",
    "error",
    "-y",
    "-i",
    poster,
    "-q:v",
    "2",
    "-pix_fmt",
    "yuvj420p",
    path.join(WORK, `${cut.file}.jpg`),
  ]);
  // A site or an app that shows a video's first frame as its thumbnail
  // shows the poster: it takes frame 0's place, where the hook has only
  // begun to fade in. Replaced, not added, so nothing moves off its beat.
  fs.copyFileSync(poster, path.join(frames, frameFile(0)));
  // prettier-ignore
  run(`encode: ${cut.file}.mp4`, "ffmpeg", [
    "-v", "error", "-y",
    "-framerate", String(FPS), "-i", path.join(frames, "%04d.png"),
    "-i", path.join(WORK, pace.audio),
    "-map", "0:v", "-map", "1:a",
    // H.264 that every player takes, with its colours labelled (BT.709,
    // limited range): unlabelled, some players guess and wash the dark
    // background out.
    "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p",
    "-vf", "scale=out_color_matrix=bt709:out_range=tv",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
    "-r", String(FPS),
    // 1.2 dB down from the mix, whose true peak is -1.0 dBFS: encoded to
    // AAC as it is, the first pace's comes out at +0.1. This way both
    // paces stay under -1 dBFS, at -14.6 LUFS integrated.
    "-af", "volume=-1.2dB", "-c:a", "aac", "-b:a", "256k",
    "-movflags", "+faststart",
    "-t", (pace.frames / FPS).toFixed(6),
    video,
  ]);
  // An encode can exit cleanly and still have dropped frames.
  const encoded = Number(
    read("ffprobe", [
      "-v",
      "error",
      "-count_frames",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=nb_read_frames",
      "-of",
      "csv=p=0",
      video,
    ]),
  );
  if (encoded !== pace.frames)
    throw new Error(`${cut.file}.mp4 has ${encoded} frames, and the cut has ${pace.frames}`);
  console.log(
    `   ${cut.file}.mp4: ${encoded} frames, ${(pace.frames / FPS).toFixed(2)} s, ${(fs.statSync(video).size / 1e6).toFixed(1)} MB`,
  );
}
console.log(`\nDone: ${cuts.map((cut) => `${cut.file}.mp4`).join(", ")} in ${WORK}`);
