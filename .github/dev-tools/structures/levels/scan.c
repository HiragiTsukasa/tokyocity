// points around places: gcc -O2 -shared -fPIC -o work/libscan.so out/dev-tools/scan.c -lm
#include <stdint.h>
#include <stdlib.h>
#include <math.h>
// p: points of one sheet (x, y metres from its south-west corner, z metres), sorted here by square metre; q: places. For every place at most mx points within r:
// oz = z - g (cm), od = distance (cm / 2), oc = class; on = number kept, ot = number found. Returns the number of values written (places without points: on 0)
int64_t gather(int np, const float*px, const float*py, const float*pz, const uint8_t*pc, int nq, const float*qx, const float*qy, const float*qg, float r, int mx, int16_t*oz, uint8_t*od, uint8_t*oc, int32_t*on, int32_t*ot, uint32_t seed) {
  const int W = 404, H = 304; int32_t *st = calloc(W * H + 1, 4), *ix = malloc(sizeof(int32_t) * (np > 0 ? np : 1)), *cur;
  for (int i = 0; i < np; i++) { int a = (int)floorf(px[i]) + 2, b = (int)floorf(py[i]) + 2; if (a < 0 || b < 0 || a >= W || b >= H) continue; st[b * W + a + 1]++; }
  for (int i = 0; i < W * H; i++) st[i + 1] += st[i];
  cur = malloc(sizeof(int32_t) * W * H); for (int i = 0; i < W * H; i++) cur[i] = st[i];
  for (int i = 0; i < np; i++) { int a = (int)floorf(px[i]) + 2, b = (int)floorf(py[i]) + 2; if (a < 0 || b < 0 || a >= W || b >= H) continue; ix[cur[b * W + a]++] = i; }
  int64_t o = 0; uint32_t s = seed | 1; float r2 = r * r;
  for (int k = 0; k < nq; k++) {
    int64_t o0 = o; int n = 0, a0 = (int)floorf(qx[k] - r) + 2, a1 = (int)floorf(qx[k] + r) + 2, b0 = (int)floorf(qy[k] - r) + 2, b1 = (int)floorf(qy[k] + r) + 2; if (a0 < 0) a0 = 0; if (b0 < 0) b0 = 0; if (a1 >= W) a1 = W - 1; if (b1 >= H) b1 = H - 1;
    for (int b = b0; b <= b1; b++) for (int a = a0; a <= a1; a++) for (int j = st[b * W + a]; j < st[b * W + a + 1]; j++) {
      int i = ix[j]; float dx = px[i] - qx[k], dy = py[i] - qy[k], d2 = dx * dx + dy * dy; if (d2 > r2) continue; float dz = (pz[i] - qg[k]) * 100; if (dz < -6000 || dz > 12000) continue;
      int64_t w; n++; if (o - o0 < mx) w = o++; else { s ^= s << 13; s ^= s >> 17; s ^= s << 5; uint32_t u = s % (uint32_t)n; if (u >= (uint32_t)mx) continue; w = o0 + u; }
      oz[w] = (int16_t)lrintf(dz); od[w] = (uint8_t)fminf(255, sqrtf(d2) * 50); oc[w] = pc[i];
    }
    on[k] = (int32_t)(o - o0); ot[k] = n;
  }
  free(st); free(ix); free(cur); return o;
}
