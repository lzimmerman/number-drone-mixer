# Seam check for a rendered drone-mixer WAV. Needs numpy. usage: python3 -I analyze.py FILE.wav
import sys, wave, numpy as np
w = wave.open(sys.argv[1]); sr = w.getframerate(); ch = w.getnchannels(); n = w.getnframes()
x = np.frombuffer(w.readframes(n), dtype='<i2').astype(np.float64)
if ch > 1: x = x.reshape(-1, ch).mean(axis=1)
d = np.abs(np.diff(x)); typ = np.percentile(d, 99.9); mx = d.max()
print(f"{n/sr/60:.2f} min, {sr} Hz, {ch} ch, peak {np.abs(x).max():.0f}, rms {x.std():.0f}")
print(f"step: median {np.median(d):.0f}, p99.9 {typ:.0f}, max {mx:.0f}")
wrap = abs(x[0] - x[-1]); print(f"wrap step (last->first): {wrap:.0f}  (p99.9 step {typ:.0f})")
def rms(a, b): return x[int(a*sr):int(b*sr)].std()
tot = x.std()
def win(label, t):
    r = [rms(t+o, t+o+0.5) for o in np.arange(-3, 3, 0.5) if 0 <= t+o and (t+o+0.5)*sr <= n]
    print(f"{label}: 0.5 s window rms / overall: min {min(r)/tot:.2f} max {max(r)/tot:.2f}")
win("start", 3.0); win("end", n/sr-3.0)
for k in range(1, int(n/sr//120) + 1):
    t = 120.0 * k
    if t < n/sr - 5:
        i = int(t*sr); s = d[i-3:i+3].max()
        print(f"chunk edge {t:.0f} s: max step {s:.0f}"); win(f"  around {t:.0f} s", t)
# worst steps anywhere, relative to local activity
big = np.argsort(d)[-3:][::-1]; print("largest steps at s:", [(round(i/sr,2), int(d[i])) for i in big])
