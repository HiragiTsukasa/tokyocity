# monotone cubic of the height knots, the same formula as in pack.py and in the reader
import numpy as np
def slopes(S, Y):
    n = len(S)
    if n == 1: return np.zeros(1)
    h = np.diff(S); d = np.diff(Y) / h
    if n == 2: return np.array([d[0], d[0]])
    m = np.zeros(n); a, b = d[:-1], d[1:]; w1 = 2 * h[1:] + h[:-1]; w2 = h[1:] + 2 * h[:-1]; k = a * b > 0
    with np.errstate(divide='ignore', invalid='ignore'): m[1:-1] = np.where(k, (w1 + w2) / (w1 / np.where(k, a, 1) + w2 / np.where(k, b, 1)), 0)
    def edge(h0, h1, d0, d1):
        v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
        if v * d0 <= 0: return 0.
        return 3 * d0 if d0 * d1 <= 0 and abs(v) > 3 * abs(d0) else v
    m[0] = edge(h[0], h[1], d[0], d[1]); m[-1] = edge(h[-1], h[-2], d[-1], d[-2]); return m
def cubic(S, Y, m, q):
    if len(S) == 1: return np.full(len(q), Y[0])
    i = np.clip(np.searchsorted(S, q, side='right') - 1, 0, len(S) - 2); h = S[i + 1] - S[i]; t = np.clip((q - S[i]) / h, 0, 1); t2 = t * t; t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * Y[i + 1] + (t3 - t2) * h * m[i + 1]
