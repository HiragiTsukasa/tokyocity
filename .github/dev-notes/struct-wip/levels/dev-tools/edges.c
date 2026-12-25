// deck edges and side walls of roads and footways, from the scan points across the way.  gcc -O3 -march=native -shared -fPIC -o work/libedges.so out/dev-tools/edges.c -lm
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define DB 0.25f
#define NB 120
static int cmpf(const void *a, const void *b) { float x = *(const float *)a, y = *(const float *)b; return x < y ? -1 : x > y; }
/* points in metres of the sheet frame (with a margin), stations sx sy, unit direction tx ty (E, N), height yy, slope gr along the direction, half length of the strip al, reach across rc (per station)
   out per station (8): edge left, edge right (NaN unknown), wall top left, right above the deck (0 none seen, NaN unknown), level beyond the edge left, right relative to the deck (NaN none), points on the deck per 0.25 m bin, width of the seen part */
int edges(int64_t np, const float *px, const float *py, const float *pz, int ns, const float *sx, const float *sy, const float *tx, const float *ty, const float *yy, const float *gr, const float *al, const float *rc, float *out) {
  const float CS = 4; float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f; for (int64_t i = 0; i < np; i++) { if (px[i] < x0) x0 = px[i]; if (px[i] > x1) x1 = px[i]; if (py[i] < y0) y0 = py[i]; if (py[i] > y1) y1 = py[i]; }
  int nx = (int)((x1 - x0) / CS) + 1, ny = (int)((y1 - y0) / CS) + 1; int64_t *st = calloc((size_t)nx * ny + 1, 8), *cu; int32_t *ix = malloc(np * 4 + 4);
  for (int64_t i = 0; i < np; i++) st[(int)((py[i] - y0) / CS) * (int64_t)nx + (int)((px[i] - x0) / CS) + 1]++; for (int64_t i = 0; i < (int64_t)nx * ny; i++) st[i + 1] += st[i];
  cu = malloc((size_t)nx * ny * 8); memcpy(cu, st, (size_t)nx * ny * 8); for (int64_t i = 0; i < np; i++) ix[cu[(int)((py[i] - y0) / CS) * (int64_t)nx + (int)((px[i] - x0) / CS)]++] = (int32_t)i; free(cu);
  size_t cap = 1 << 16; float *D = malloc(cap * 4), *H = malloc(cap * 4), *T = malloc(cap * 4);
  for (int s = 0; s < ns; s++) {
    float *o = out + s * 8; for (int k = 0; k < 8; k++) o[k] = NAN; if (isnan(yy[s])) continue;
    float R = rc[s] + al[s]; int cx0 = (int)floorf((sx[s] - R - x0) / CS), cx1 = (int)floorf((sx[s] + R - x0) / CS), cy0 = (int)floorf((sy[s] - R - y0) / CS), cy1 = (int)floorf((sy[s] + R - y0) / CS); if (cx0 < 0) cx0 = 0; if (cy0 < 0) cy0 = 0; if (cx1 >= nx) cx1 = nx - 1; if (cy1 >= ny) cy1 = ny - 1;
    size_t n = 0; int dk[2][NB] = {{0}}, wl[2][NB] = {{0}}, lo[2][NB] = {{0}};
    for (int cy = cy0; cy <= cy1; cy++) for (int cx = cx0; cx <= cx1; cx++) {
      float mx = x0 + (cx + .5f) * CS - sx[s], my = y0 + (cy + .5f) * CS - sy[s], a = mx * tx[s] + my * ty[s], l = -mx * ty[s] + my * tx[s]; if (fabsf(a) > al[s] + CS * .71f || fabsf(l) > rc[s] + CS * .71f) continue;
      for (int64_t k = st[(int64_t)cy * nx + cx]; k < st[(int64_t)cy * nx + cx + 1]; k++) { int i = ix[k]; float dx = px[i] - sx[s], dy = py[i] - sy[s]; a = dx * tx[s] + dy * ty[s]; if (fabsf(a) > al[s]) continue; l = -dx * ty[s] + dy * tx[s]; if (fabsf(l) >= rc[s]) continue;
        float h = pz[i] - yy[s] - gr[s] * a; if (n == cap) { cap *= 2; D = realloc(D, cap * 4); H = realloc(H, cap * 4); T = realloc(T, cap * 4); } D[n] = l; H[n++] = h; int sd = l < 0, b = (int)(fabsf(l) / DB); if (b >= NB) continue;
        float w = .35f + .04f * fabsf(l); if (fabsf(h) <= w) dk[sd][b]++; else if (h > w && h < 3.5f) wl[sd][b]++; else if (h < -1.f) lo[sd][b]++; } }
    int c = 0, nb = 0; for (int b = 0; b < 4; b++) for (int sd = 0; sd < 2; sd++) { c += dk[sd][b]; nb += dk[sd][b] > 0; } if (c < 8 || nb < 4) continue; float rf = c / 8.f; o[6] = rf;   // the deck must be seen where the line runs
    for (int sd = 0; sd < 2; sd++) {
      float th = fmaxf(.9f, rf * .1f); int last = -1, emp = 0, b, lim = (int)(rc[s] / DB); if (lim > NB) lim = NB; int wall = 0;
      for (b = 0; b < lim; b++) {
        int occ = dk[sd][b] >= th; if (occ) { last = b; emp = 0; } else if (++emp >= 5) break;      // 1.25 m without deck: over
        if (wl[sd][b] >= 3 && b > 1) { // a wall? then nothing of the deck level goes on right behind it (0.5 - 1.5 m)
          int on = 0, k; for (k = b + 2; k < b + 6 && k < lim; k++) on += dk[sd][k] >= th; int before = 0; for (k = b - 1; k >= 0 && k >= b - 3; k--) before += dk[sd][k] >= th; if (!on && before) { wall = b; if (b > last) last = b; int k2 = b; while (k2 + 1 < lim && k2 < b + 2 && wl[sd][k2 + 1] >= 3) k2++; if (k2 > last) last = k2; break; } }
      }
      if (last < 0) continue; if (b >= lim && !wall && emp < 5) continue;   // goes on beyond the reach
      float e = (last + 1) * DB; size_t m = 0; for (size_t i = 0; i < n; i++) { float l = sd ? -D[i] : D[i]; if (l > e - 1.f && l < e + .3f && H[i] > -.4f && H[i] < 3.5f) T[m++] = l; } if (m > 6) { qsort(T, m, 4, cmpf); e = T[(size_t)((m - 1) * .96f)]; } o[sd] = e;
      m = 0; for (size_t i = 0; i < n; i++) { float l = sd ? -D[i] : D[i]; if (l > e - .8f && l < e + .35f && H[i] > .45f && H[i] < 6.f) T[m++] = H[i]; }
      if (m >= 5) { qsort(T, m, 4, cmpf); size_t q = 0; while (q < m && T[q] < 3.3f) q++; o[2 + sd] = q >= 4 ? T[(size_t)((q - 1) * .9f)] : T[(size_t)((m - 1) * .5f)]; } else o[2 + sd] = 0;
      m = 0; for (size_t i = 0; i < n; i++) { float l = sd ? -D[i] : D[i]; if (l > e + .8f && l < e + 5.f && H[i] < 2.f) T[m++] = H[i]; } if (m >= 6) { qsort(T, m, 4, cmpf); o[4 + sd] = T[(size_t)(m * .3f)]; }
    }
    o[7] = (isnan(o[0]) ? 0 : o[0]) + (isnan(o[1]) ? 0 : o[1]);
  }
  free(st); free(ix); free(D); free(H); free(T); return 0;
}
