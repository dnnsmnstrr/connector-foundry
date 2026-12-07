"""The soundtrack: music and sound effects as one piece, on one grid.

D minor. Every note and every effect is placed in beats counted from
sample 0; the effects are tuned to the key and go through the same reverb
as the music. Writes audio.wav (48 kHz stereo) and the stems next to it,
into the folder given.

    python audio.py <folder>        the first cut: 120 BPM, 11 bars, 22 s
    python audio.py <folder> long   the slower cut: 112.5 BPM, 14 bars, 29.87 s
                                    (audio-long.wav, stems-long/)

Needs numpy and scipy, which the repository's own .venv has.
"""

import json
import pathlib
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
if not sys.argv[1:]:
    sys.exit(__doc__)
LONG = sys.argv[2:] == ["long"]
BPM = 112.5 if LONG else 120
BEAT = 60 / BPM
BAR = 4 * BEAT
HL = 3 if LONG else 2  # bars a highlight
BARS = 5 + 3 * HL  # hook 2, reveal 1, three highlights, outro 2
OUTRO = 3 + 3 * HL  # the outro's first bar
N = int(BARS * BAR * SR)
rng = np.random.default_rng(7)
HERE = pathlib.Path(sys.argv[1])
HERE.mkdir(parents=True, exist_ok=True)


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def lowpass(x, cutoff, order=2):
    return sosfilt(butter(order, cutoff, btype="low", fs=SR, output="sos"), x)


def highpass(x, cutoff, order=2):
    return sosfilt(butter(order, cutoff, btype="high", fs=SR, output="sos"), x)


def bandpass(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype="band", fs=SR, output="sos"), x)


def place(bus, sound, at, gain=1.0, pan=0.0):
    """Add a mono sound to a stereo bus at `at` seconds."""
    start = int(round(at * SR))
    if start >= N:
        return
    sound = sound[: N - start]
    left = np.cos((pan + 1) * np.pi / 4)
    right = np.sin((pan + 1) * np.pi / 4)
    bus[start : start + len(sound), 0] += sound * gain * left
    bus[start : start + len(sound), 1] += sound * gain * right


def env(length, attack, decay):
    """Seconds in, an exponential fall with time constant `decay`."""
    t = np.arange(int(length * SR)) / SR
    return np.minimum(1, t / max(attack, 1e-4)) * np.exp(-t / decay)


# ------------------------------------------------------------------ voices
def kick():
    t = np.arange(int(0.34 * SR)) / SR
    pitch = 46 + 95 * np.exp(-t / 0.028)
    body = np.sin(2 * np.pi * np.cumsum(pitch) / SR) * np.exp(-t / 0.12)
    click = highpass(rng.standard_normal(len(t)), 2500) * np.exp(-t / 0.004) * 0.18
    return np.tanh((body + click) * 1.4) * np.minimum(1, (0.34 - t) / 0.02)


def clap():
    t = np.arange(int(0.22 * SR)) / SR
    noise = bandpass(rng.standard_normal(len(t)), 900, 4200)
    # Three quick strikes, then the tail.
    shape = sum(np.exp(-np.maximum(0, t - d) / 0.006) * (t >= d) for d in (0, 0.011, 0.023)) * 0.5
    shape = shape + np.exp(-t / 0.07) * (t >= 0.023)
    return noise * shape * 0.5


def hat(decay=0.022):
    t = np.arange(int(0.09 * SR)) / SR
    return highpass(rng.standard_normal(len(t)), 7500, 4) * np.exp(-t / decay)


def pluck(midi, length=0.42, bright=2600):
    t = np.arange(int(length * SR)) / SR
    f = hz(midi)
    saw = 2 * ((f * t) % 1) - 1
    saw2 = 2 * ((f * 1.006 * t) % 1) - 1
    tone = lowpass(saw + saw2 * 0.6, bright, 2) * np.exp(-t / 0.11)
    return tone * np.minimum(1, t / 0.002) * 0.35


def bass(midi, length):
    t = np.arange(int(length * SR)) / SR
    f = hz(midi)
    tone = np.sin(2 * np.pi * f * t) + 0.35 * lowpass(2 * ((f * t) % 1) - 1, 420, 2)
    shape = np.minimum(1, t / 0.006) * np.exp(-t / 0.5) * np.minimum(1, (length - t) / 0.02)
    return tone * shape * 0.5


def pad(notes, length, attack=0.5, release=0.6, cutoff=1500):
    t = np.arange(int((length + release) * SR)) / SR
    out = np.zeros((len(t), 2))
    for i, midi in enumerate(notes):
        for detune, pan in ((-0.07, -0.6), (0.06, 0.6), (0, 0)):
            f = hz(midi + detune)
            phase = rng.random()
            saw = 2 * ((f * t + phase) % 1) - 1
            out[:, 0] += saw * np.cos((pan + 1) * np.pi / 4)
            out[:, 1] += saw * np.sin((pan + 1) * np.pi / 4)
    out = np.stack([lowpass(out[:, 0], cutoff, 2), lowpass(out[:, 1], cutoff, 2)], axis=1)
    shape = np.minimum(1, t / attack) * np.minimum(1, np.maximum(0, (length + release - t) / release))
    return out * shape[:, None] * (0.05 / len(notes) ** 0.5)


def tick(midi=86, decay=0.018, noise=0.25):
    """A UI click: a short sine blip on a note of the key, a breath of noise."""
    t = np.arange(int(0.12 * SR)) / SR
    blip = np.sin(2 * np.pi * hz(midi) * t) * np.exp(-t / decay)
    air = highpass(rng.standard_normal(len(t)), 3000) * np.exp(-t / 0.004) * noise
    return (blip + air) * np.minimum(1, t / 0.001)


def seat():
    """A part seating on its slot: a wooden tock on D with a low thump under it."""
    t = np.arange(int(0.5 * SR)) / SR
    tock = np.sin(2 * np.pi * hz(74) * t) * np.exp(-t / 0.035)
    tock += 0.5 * np.sin(2 * np.pi * hz(81) * t) * np.exp(-t / 0.02)
    thump = np.sin(2 * np.pi * (hz(38) + 40 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.09)
    snap = bandpass(rng.standard_normal(len(t)), 1800, 6000) * np.exp(-t / 0.005) * 0.3
    return (tock * 0.6 + thump * 0.8 + snap) * np.minimum(1, t / 0.001)


def chime(notes, gap=0.0625, decay=0.3):
    """A small rising figure: sines with a soft octave above."""
    out = np.zeros(int((gap * len(notes) + 1.2) * SR))
    for i, midi in enumerate(notes):
        t = np.arange(int(1.1 * SR)) / SR
        tone = (np.sin(2 * np.pi * hz(midi) * t) + 0.3 * np.sin(2 * np.pi * hz(midi + 12) * t)) * np.exp(-t / decay)
        start = int(i * gap * SR)
        out[start : start + len(tone)] += tone * np.minimum(1, t / 0.003)
    return out


def sweep(length, lo, hi, rise=True):
    """Filtered noise moving up (or down): a riser, or a whoosh."""
    n = int(length * SR)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    block = 512
    zi = None
    for start in range(0, n, block):
        u = start / n
        u = u if rise else 1 - u
        centre = lo * (hi / lo) ** u
        sos = butter(2, [centre * 0.7, min(centre * 1.4, SR / 2 - 200)], btype="band", fs=SR, output="sos")
        if zi is None:
            zi = np.zeros((sos.shape[0], 2))
        out[start : start + block], zi = sosfilt(sos, noise[start : start + block], zi=zi)
    return out


def impact():
    t = np.arange(int(1.6 * SR)) / SR
    boom = np.sin(2 * np.pi * (hz(26) + 30 * np.exp(-t / 0.05)) * t) * np.exp(-t / 0.45)
    wash = lowpass(rng.standard_normal(len(t)), 1800) * np.exp(-t / 0.35) * 0.25
    return boom * 0.9 + wash


# ------------------------------------------------------------------- score
# One chord a bar. The hook floats on D minor and B flat, the reveal leans
# on C, the drop lands back on D minor, and B flat - C - D minor closes it.
DM = dict(root=38, pad=[50, 57, 60, 64, 65], arp=[62, 65, 69, 72, 76, 72, 69, 65])
BB = dict(root=34, pad=[46, 58, 62, 65, 69], arp=[58, 62, 65, 69, 74, 69, 65, 62])
F = dict(root=41, pad=[53, 60, 64, 69], arp=[60, 65, 69, 72, 77, 72, 69, 65])
C = dict(root=36, pad=[48, 55, 62, 64, 67], arp=[60, 64, 67, 72, 74, 72, 67, 64])
# The slower cut gives each highlight a phrase of its own that ends on C,
# the chord that leans into the next one.
CHORDS = [DM, BB, C, DM, BB, C, DM, F, C, BB, C, C, DM, DM] if LONG else [DM, BB, C, DM, BB, F, C, BB, C, DM, DM]
assert len(CHORDS) == BARS
GROOVE = range(3, OUTRO)  # bars with the full kit: the three highlights
LAST = BARS - 1

drums = np.zeros((N, 2))
low = np.zeros((N, 2))
music = np.zeros((N, 2))
fx = np.zeros((N, 2))
duck = np.ones(N)  # the kick's sidechain on pad and bass

KICK, CLAP, HAT = kick(), clap(), hat()
for bar in range(BARS):
    chord = CHORDS[bar]
    t0 = bar * BAR
    groove = bar in GROOVE

    # Pad: every bar, opening up as the piece goes.
    cutoff = 1100 if bar < 2 else 1300 if bar == 2 else 2000 if groove else 1500
    held = pad(chord["pad"], BAR if bar < LAST else BAR - 0.4, attack=0.5 if bar == 0 else 0.25, cutoff=cutoff)
    start = int(t0 * SR)
    held = held[: N - start]
    music[start : start + len(held)] += held * (1.0 if groove else 1.7 if bar < 2 else 1.25)

    # Arpeggio in 16ths: a quiet pulse of 8ths in the hook, full in the groove.
    for step in range(16):
        at = t0 + step * BEAT / 4
        if bar < 2 and step % 2:
            continue
        if bar == LAST and step % 2:
            continue
        note = chord["arp"][step % 8]
        level = 0.42 if bar < 2 else 0.45 if bar == 2 else 0.6 if groove else 0.42
        if bar == LAST:
            level *= max(0.0, 1 - step / 10)
        bright = 1500 if bar < 2 else 1800 + step * 120 if bar == 2 else 3000
        accent = 1.0 if step % 4 == 0 else 0.72
        place(music, pluck(note, bright=bright), at, level * accent, pan=0.45 * (1 if step % 2 else -1))

    # Bass: a long root in the hook, 8ths in the groove.
    if bar < 2 or bar >= OUTRO:
        place(low, bass(chord["root"], BAR * 0.9), t0, 0.72 if bar < 2 else 0.55)
    elif groove:
        for step in (0, 1.5, 2, 3, 3.5):
            place(low, bass(chord["root"] + (12 if step == 3.5 else 0), BEAT * 0.45), t0 + step * BEAT, 0.62)

    if groove:
        for beat in range(4):
            at = t0 + beat * BEAT
            place(drums, KICK, at, 0.95)
            i = int(at * SR)
            n = int(0.26 * SR)
            duck[i : i + n] = np.minimum(duck[i : i + n], 0.35 + 0.65 * np.linspace(0, 1, n) ** 1.5)
            if beat in (1, 3):
                place(drums, CLAP, at, 0.42)
        for step in range(16):
            at = t0 + step * BEAT / 4
            level = 0.2 if step % 4 == 2 else 0.07 if step % 2 else 0.05
            place(drums, HAT, at, level, pan=0.2)
        # The slower cut's phrases are three bars: two soft claps on the
        # last 16ths hand each one over to the next.
        if LONG and (bar - 3) % HL == HL - 1:
            place(drums, CLAP, t0 + 14 * BEAT / 4, 0.14)
            place(drums, CLAP, t0 + 15 * BEAT / 4, 0.2)

# The reveal's build: a riser, a kick on each beat, 16th hats growing, and
# a bar's last 16th left empty so the drop has room.
riser_s = BAR - 0.14
riser = sweep(riser_s, 300, 6500) * np.linspace(0, 1, int(riser_s * SR)) ** 2
place(fx, riser, 2 * BAR, 0.16)
for beat in range(4):
    place(drums, KICK, 2 * BAR + beat * BEAT, 0.5 + beat * 0.08)
for step in range(8, 15):
    place(drums, CLAP, 2 * BAR + step * BEAT / 4, 0.1 + (step - 8) * 0.03)

# --------------------------------------------------------- sound effects
# Times are the storyboard's: a scene's first bar, plus beats. Each is a
# beat or a 16th of the grid the music is on.
HOOK, LIBRARY, BENCH, HOLES = 0.0, 3 * BAR, (3 + HL) * BAR, (3 + 2 * HL) * BAR
END = OUTRO * BAR
# In beats from the scene's start: the first cut's, or the slower cut's.
E = (
    dict(grab=2, release=6, rendered=6.5, download=10, marker=2, keys=3, enter=5, attached=6, holes=2, clean=6)
    if LONG
    else dict(grab=1, release=4, rendered=4.5, download=6, marker=1, keys=1.5, enter=3, attached=4, holes=1, clean=5)
)
SEAT = seat()
# Parts landing: the hook's two pairs, the Bench attach, the outro's pair.
for at in (HOOK + 2 * BEAT, HOOK + 6 * BEAT, BENCH + E["attached"] * BEAT, END + 2 * BEAT):
    place(fx, SEAT, at, 0.5)
    place(fx, chime([74, 81], gap=0.06, decay=0.22), at, 0.07, pan=0.2)
place(fx, sweep(0.5, 500, 3000, rise=False) * np.hanning(int(0.5 * SR)), BAR - 0.25, 0.07)  # the headline turns over
for cut in (LIBRARY, END):
    place(fx, impact(), cut, 0.6)
for cut in (BENCH, HOLES):  # into a new highlight
    whoosh = sweep(0.25, 600, 4000) * np.linspace(0, 1, int(0.25 * SR)) ** 2
    place(fx, whoosh, cut - 0.25, 0.07)
# Library: grab, let go, the render arriving, the download.
place(fx, tick(86), LIBRARY + E["grab"] * BEAT, 0.2)
place(fx, tick(81), LIBRARY + E["release"] * BEAT, 0.2)
place(fx, chime([74, 77, 81, 86]), LIBRARY + E["rendered"] * BEAT, 0.1, pan=0.25)
place(fx, tick(86), LIBRARY + E["download"] * BEAT, 0.2)
# Bench: the marker, five keys on 16ths, Enter (the seat click above is the attach).
place(fx, tick(86), BENCH + E["marker"] * BEAT, 0.2)
for key in range(5):
    place(fx, tick(93, decay=0.006, noise=0.5), BENCH + (E["keys"] + key / 4) * BEAT, 0.07, pan=-0.2)
place(fx, tick(81), BENCH + E["enter"] * BEAT, 0.18)
# Holes: four holes up the chord, a beat apart, then the clean model.
for i, note in enumerate((74, 77, 81, 86)):
    at = HOLES + (E["holes"] + i) * BEAT
    place(fx, tick(note, decay=0.05, noise=0.4), at, 0.26, pan=0.15)
    place(fx, bandpass(rng.standard_normal(int(0.09 * SR)), 2500, 7000) * env(0.09, 0.002, 0.03), at, 0.05)
place(fx, chime([81, 86, 89]), HOLES + E["clean"] * BEAT, 0.09, pan=0.25)
# The outro's chord, said once more by a bell.
place(fx, chime([62, 69, 74, 77, 81], gap=0.03, decay=0.9), END, 0.1)
place(fx, chime([74, 81, 86], gap=0.125, decay=0.7), END + BAR, 0.07)

# --------------------------------------------------------------------- mix
low *= duck[:, None]
music *= (0.55 + 0.45 * duck)[:, None]
low = np.stack([lowpass(low[:, 0], 900), lowpass(low[:, 1], 900)], axis=1)
music = np.stack([highpass(music[:, 0], 140), highpass(music[:, 1], 140)], axis=1)

# One room for everything: a decaying noise tail, darker as it fades.
tail = int(1.7 * SR)
t = np.arange(tail) / SR
ir = np.stack([lowpass(rng.standard_normal(tail), 5000) * np.exp(-t / 0.42) for _ in range(2)], axis=1)
ir[: int(0.012 * SR)] = 0
ir /= np.sqrt((ir**2).sum(axis=0))
send = music * 0.5 + fx * 0.85 + drums * 0.12
wet = np.stack([fftconvolve(send[:, c], ir[:, c])[:N] for c in range(2)], axis=1)
wet = np.stack([highpass(wet[:, 0], 250), highpass(wet[:, 1], 250)], axis=1)

mix = drums * 0.8 + low * 0.9 + music * 1.0 + fx * 1.0 + wet * 0.3
# In from nothing over the first tenth of a second, out over the last 1.4 s.
fade = np.ones(N)
fade[: int(0.08 * SR)] = np.linspace(0, 1, int(0.08 * SR))
out_n = int(1.4 * SR)
fade[-out_n:] = np.cos(np.linspace(0, np.pi / 2, out_n)) ** 2
mix *= fade[:, None]
# A gentle ceiling rather than a hard clip.
mix = np.tanh(mix * 1.5) / np.tanh(1.5)
mix *= 0.89 / np.abs(mix).max()


def write(name, data):
    with wave.open(str(HERE / name), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((np.clip(data, -1, 1) * 32767).astype("<i2").tobytes())


STEMS = "stems-long" if LONG else "stems"
write("audio-long.wav" if LONG else "audio.wav", mix)
(HERE / STEMS).mkdir(exist_ok=True)
for name, stem in (("drums", drums), ("low", low), ("music", music), ("fx", fx), ("reverb", wet * 0.3)):
    write(f"{STEMS}/{name}.wav", stem / max(1.0, np.abs(stem).max()))
print(json.dumps({"seconds": N / SR, "peak": float(np.abs(mix).max()), "rms": float(np.sqrt((mix**2).mean()))}))
