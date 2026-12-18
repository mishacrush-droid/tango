#!/usr/bin/env python3
"""
Generates a subtle, warm, editorial ambient bed + synchronized tactile UI cues
as a 48 kHz 16-bit stereo WAV file (no third-party dependencies required).

Usage:
  python3 generate-audio.py <preset: sequestre|client|copilot> <duration_sec> <out_wav>
"""

import array
import math
import sys
import wave

SAMPLE_RATE = 48000
TWO_PI = 2.0 * math.pi


def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def add_felt_note(
    left: array.array,
    right: array.array,
    start_s: float,
    dur_s: float,
    midi: float,
    amp: float,
    pan: float = 0.0,
    attack_s: float = 0.045,
) -> None:
    """Warm felt-piano / muted Rhodes harmonic voice with smooth stereo drift."""
    i0 = max(0, int(start_s * SAMPLE_RATE))
    i1 = min(len(left), int((start_s + dur_s) * SAMPLE_RATE))
    if i1 <= i0:
        return

    f = midi_to_hz(midi)
    gl = amp * math.sqrt(0.5 * (1.0 - pan))
    gr = amp * math.sqrt(0.5 * (1.0 + pan))
    inv_sr = 1.0 / SAMPLE_RATE
    w1 = TWO_PI * f
    w2 = TWO_PI * f * 2.0007
    w3 = TWO_PI * f * 3.0
    decay_k = 1.85 / max(dur_s, 0.4)
    h2_decay_k = 5.2 / max(dur_s, 0.4)
    h3_decay_k = 9.0 / max(dur_s, 0.4)
    release_s = min(0.8, dur_s * 0.35)
    sin = math.sin
    exp = math.exp

    for i in range(i0, i1):
        t = (i - i0) * inv_sr
        if t < attack_s:
            u = t / attack_s
            env = u * u * (3.0 - 2.0 * u)
        else:
            env = exp(-decay_k * (t - attack_s))
        rem = dur_s - t
        if rem < release_s:
            r = rem / release_s
            env *= r * r * (3.0 - 2.0 * r)
        h2 = 0.22 * exp(-h2_decay_k * t)
        h3 = 0.055 * exp(-h3_decay_k * t)
        val = (sin(w1 * t) + h2 * sin(w2 * t + 0.4) + h3 * sin(w3 * t)) * env
        left[i] += val * gl
        right[i] += val * gr


def add_pad_chord(
    left: array.array,
    right: array.array,
    start_s: float,
    dur_s: float,
    midis: list[float],
    amp: float,
) -> None:
    """Airy warm pad swell underneath the felt notes."""
    i0 = max(0, int(start_s * SAMPLE_RATE))
    i1 = min(len(left), int((start_s + dur_s) * SAMPLE_RATE))
    if i1 <= i0:
        return
    inv_sr = 1.0 / SAMPLE_RATE
    atk = min(1.4, dur_s * 0.32)
    rel = min(1.8, dur_s * 0.38)
    sin = math.sin
    per = amp / max(len(midis), 1)
    freqs = [(TWO_PI * midi_to_hz(m), TWO_PI * midi_to_hz(m) * 1.0022) for m in midis]
    for i in range(i0, i1):
        t = (i - i0) * inv_sr
        env = 1.0
        if t < atk:
            u = t / atk
            env = 0.5 - 0.5 * math.cos(math.pi * u)
        rem = dur_s - t
        if rem < rel:
            r = rem / rel
            env *= 0.5 - 0.5 * math.cos(math.pi * r)
        sl = 0.0
        sr = 0.0
        for wa, wb in freqs:
            sl += sin(wa * t)
            sr += sin(wb * t + 0.7)
        left[i] += sl * per * env
        right[i] += sr * per * env


def add_click(
    left: array.array,
    right: array.array,
    start_s: float,
    amp: float = 0.11,
    pitch_hz: float = 1150.0,
) -> None:
    """Soft tactile wooden/glass UI click (never harsh)."""
    dur_s = 0.055
    i0 = max(0, int(start_s * SAMPLE_RATE))
    i1 = min(len(left), int((start_s + dur_s) * SAMPLE_RATE))
    inv_sr = 1.0 / SAMPLE_RATE
    sin = math.sin
    exp = math.exp
    for i in range(i0, i1):
        t = (i - i0) * inv_sr
        env = (1.0 - exp(-t * 900.0)) * exp(-t * 95.0)
        freq = pitch_hz * (0.72 + 0.28 * exp(-t * 140.0))
        v = sin(TWO_PI * freq * t) * env * amp
        left[i] += v
        right[i] += v


def add_chime(
    left: array.array,
    right: array.array,
    start_s: float,
    midis: list[float],
    amp: float = 0.065,
    spread_s: float = 0.065,
) -> None:
    """Delicate confirming two- or three-note harmonic chime."""
    for idx, m in enumerate(midis):
        pan = -0.22 + 0.22 * idx
        add_felt_note(
            left,
            right,
            start_s + idx * spread_s,
            dur_s=1.45,
            midi=m,
            amp=amp * (0.9 ** idx),
            pan=max(-0.5, min(0.5, pan)),
            attack_s=0.012,
        )


def build_preset(preset: str, duration_s: float) -> tuple[array.array, array.array]:
    n = int(duration_s * SAMPLE_RATE)
    left = array.array("f", [0.0]) * n
    right = array.array("f", [0.0]) * n

    if preset == "sequestre":
        # Fmaj9 -> Dm9 -> Bbmaj9 -> C6/9 -> Fmaj9 (warm, grounded, confident)
        chords = [
            (0.0, 6.2, [41, 53, 57, 60, 64, 67]),
            (5.4, 6.4, [38, 50, 53, 57, 60, 64]),
            (11.0, 6.6, [46, 53, 58, 62, 65, 69]),
            (16.8, 6.4, [48, 55, 60, 64, 67, 74]),
            (22.4, 8.2, [41, 53, 57, 60, 64, 69]),
        ]
        arps = [
            (0.6, 69, -0.25), (2.0, 72, 0.2), (3.4, 76, -0.1),
            (5.0, 67, 0.25), (6.5, 69, -0.2), (8.2, 72, 0.15),
            (11.4, 74, -0.25), (13.0, 72, 0.25), (14.8, 69, -0.15),
            (17.4, 72, 0.2), (19.0, 74, -0.2), (20.8, 76, 0.15),
            (23.4, 77, -0.15), (25.0, 81, 0.2), (27.0, 72, 0.0),
        ]
        clicks = [4.2, 8.1, 10.2, 13.4, 17.2, 19.2, 20.0, 20.8, 22.8, 24.3, 26.8]
        chimes = [
            (8.2, [69, 76]),
            (14.5, [65, 72, 77]),
            (21.4, [72, 79]),
            (24.5, [69, 72, 76, 81]),
        ]
    elif preset == "client":
        # Ebmaj9 -> Cm9 -> Abmaj9 -> Bb6/9 (calm, reassuring, balanced)
        chords = [
            (0.0, 6.6, [39, 51, 55, 58, 62, 65]),
            (5.8, 6.6, [36, 48, 51, 55, 58, 62]),
            (11.6, 6.6, [44, 51, 56, 60, 63, 67]),
            (17.4, 9.2, [46, 53, 58, 62, 65, 70]),
        ]
        arps = [
            (0.8, 67, -0.2), (2.4, 70, 0.2), (4.2, 74, -0.15),
            (6.4, 70, 0.25), (8.0, 67, -0.2), (9.8, 72, 0.15),
            (12.2, 75, -0.2), (14.0, 72, 0.2), (16.0, 70, -0.1),
            (18.2, 74, 0.2), (20.2, 77, -0.15), (22.6, 70, 0.0),
        ]
        clicks = [3.5, 6.8, 8.1, 10.0, 12.2, 15.5, 18.0, 21.5, 22.3, 22.9, 23.5]
        chimes = [
            (8.2, [70, 75]),
            (12.6, [67, 72]),
            (18.5, [65, 70]),
            (23.7, [70, 74, 79]),
        ]
    else:
        # copilot: Gmaj9 -> Em9 -> Cmaj9 -> D6/9 (crisp, intelligent, optimistic)
        chords = [
            (0.0, 6.6, [43, 55, 59, 62, 66, 69]),
            (5.8, 6.6, [40, 52, 55, 59, 62, 66]),
            (11.6, 6.6, [48, 55, 60, 64, 67, 71]),
            (17.4, 9.2, [50, 57, 62, 66, 69, 74]),
        ]
        arps = [
            (0.7, 71, -0.25), (2.2, 74, 0.2), (4.0, 78, -0.1),
            (6.2, 74, 0.25), (7.9, 71, -0.2), (9.6, 76, 0.15),
            (12.1, 79, -0.2), (13.8, 76, 0.2), (15.8, 74, -0.15),
            (18.0, 78, 0.2), (20.4, 81, -0.15), (22.8, 74, 0.0),
        ]
        clicks = [3.5, 5.2, 6.5, 7.8, 10.5, 12.3, 14.0, 15.5, 17.8, 19.8]
        chimes = [
            (8.2, [71, 76]),
            (14.1, [72, 76, 79]),
            (18.1, [74, 78]),
            (21.6, [71, 74, 78, 83]),
        ]

    for start_s, dur_s, midis in chords:
        add_pad_chord(left, right, start_s, dur_s, midis[:5], amp=0.145)
        # Soft root + top voicing touch
        add_felt_note(left, right, start_s + 0.04, min(4.8, dur_s), midis[1], 0.055, pan=-0.12, attack_s=0.06)
        add_felt_note(left, right, start_s + 0.14, min(4.6, dur_s), midis[-1], 0.048, pan=0.18, attack_s=0.05)

    for start_s, midi, pan in arps:
        if start_s < duration_s - 0.8:
            add_felt_note(left, right, start_s, 3.2, midi, 0.042, pan=pan, attack_s=0.04)

    for t in clicks:
        if t < duration_s - 0.2:
            add_click(left, right, t, amp=0.065, pitch_hz=1240.0)

    for t, notes in chimes:
        if t < duration_s - 0.5:
            add_chime(left, right, t, notes, amp=0.048, spread_s=0.07)

    # Gentle master fade-in / fade-out + soft saturation ceiling (-12 dBFS feel, pleasant & never jarring)
    fade_in = int(0.6 * SAMPLE_RATE)
    fade_out = int(1.6 * SAMPLE_RATE)
    tanh = math.tanh
    for i in range(n):
        g = 1.0
        if i < fade_in:
            u = i / fade_in
            g *= 0.5 - 0.5 * math.cos(math.pi * u)
        rem = n - 1 - i
        if rem < fade_out:
            r = rem / fade_out
            g *= 0.5 - 0.5 * math.cos(math.pi * r)
        left[i] = tanh(left[i] * 0.92) * 0.62 * g
        right[i] = tanh(right[i] * 0.92) * 0.62 * g

    return left, right


def write_wav(path: str, left: array.array, right: array.array) -> None:
    n = len(left)
    pcm = array.array("h", [0]) * (n * 2)
    for i in range(n):
        lv = max(-1.0, min(1.0, left[i]))
        rv = max(-1.0, min(1.0, right[i]))
        pcm[2 * i] = int(lv * 32767.0)
        pcm[2 * i + 1] = int(rv * 32767.0)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit("Usage: generate-audio.py <sequestre|client|copilot> <duration_sec> <out_wav>")
    preset = sys.argv[1]
    duration = float(sys.argv[2])
    out_wav = sys.argv[3]
    l_ch, r_ch = build_preset(preset, duration)
    write_wav(out_wav, l_ch, r_ch)
    print(f"audio {out_wav} ({preset}, {duration:.1f}s)")
