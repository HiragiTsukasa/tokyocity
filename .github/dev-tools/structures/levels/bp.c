// level search on the graph of the ways: gcc -O3 -march=native -shared -fPIC -o work/libbp.so out/dev-tools/bp.c -lm
// Every vertex has a cost per height (steps of Q = 0.25 m, absolute heights); neighbours along a way may differ freely by the slope of the class; crossing ways keep their order.
// Messages run along the chains between special vertices (joints, crossings) until nothing changes; then the best path per chain.
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <math.h>
#define Q 0.25f
static inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
// K: 0 plain way, 1 above (points decide), 2 below but open (ground decides), 3 covered tunnel, 4 stairs without a flag, 5 inside a building or known by its floor number only, 6 tunnel that lies on the ground, 7 above, no use of points, 9 joint of two kinds
// endv bits: 1 open end on the ground, 2 tunnel close to its end, 4 more than 12 m from the next plain way ; oy om: known railway and expressway decks over or under the place
void unary(int64_t nv, const int64_t*off, const int32_t*h0, const int32_t*nb, const float*g, const uint8_t*gq, const uint8_t*K, const uint8_t*steps, const uint8_t*foot, const uint8_t*endv, const float*E, const float*top, const float*oy, const uint8_t*om, const int8_t*ol, const int64_t*ps, const int32_t*pn, const int16_t*pz, const uint8_t*pd, const uint8_t*pc, float*U, float*SV) {
  enum { NH = 3600 }; static float hist[NH + 1], cum[NH + 2]; // 5 cm bins from -60 m to 120 m above g
  float *s0 = malloc(sizeof(float) * 4000), *rf = malloc(sizeof(float) * 4000), *vi = malloc(sizeof(float) * 4000);
  #define BIN(r) ({ int b_ = (int)floorf(((r) + 60) / .05f + .5f); b_ < 0 ? 0 : b_ > NH ? NH : b_; })
  #define SUM(a, b) (cum[BIN(b)] - cum[BIN(a)])
  for (int64_t v = 0; v < nv; v++) {
    float *u = U + off[v]; int n = nb[v]; float gg = g[v]; int k = K[v]; int np = pn[v]; int have = isfinite(gg); float G = have ? gg : 0; float tot = 0; int use = np > 0 && (k == 1 || k == 4 || k == 0 || k == 2);
    for (int i = 0; i < n; i++) s0[i] = rf[i] = 0, vi[i] = 1;
    if (use) {
      memset(hist, 0, sizeof hist);
      for (int j = 0; j < np; j++) { int64_t p = ps[v] + j; float d = pd[p] / 50.f, w = d < .8f ? 1 : d < 1.5f ? 1 - (d - .8f) * .857f : .4f - (d - 1.5f) * .357f; if (w < .15f) w = .15f; if (k == 1 && pc[p] == 2) w *= .4f; int b = (pz[p] + 6000) / 5; if (b < 0 || b >= NH) continue; hist[b] += w; tot += w; }
      cum[0] = 0; for (int b = 0; b < NH; b++) cum[b + 1] = cum[b] + hist[b];
      float hw = steps[v] ? .4f : .2f; // window +-0.4 m on stairs, +-0.2 m elsewhere
      if (tot > 0) for (int i = 0; i < n; i++) { float r = (h0[v] + i) * Q - G, S = SUM(r - hw, r + hw), s = fminf(1, S / tot / (steps[v] ? .16f : .2f)); vi[i] = 1;
          if (r > 2.5f && (k == 1 || k == 4)) { float bl = SUM(-60, r + 2.2f), s2 = fminf(1, S / fmaxf(bl, .1f) / .25f) * fminf(1, S / 2.5f); if (s2 > s) s = s2; } // seen between the edges of something above it
          for (int q = 0; q < 3; q++) { float y = oy[3 * v + q]; if (!(y == y)) continue; float d = (h0[v] + i) * Q - y; int in = ol[3 * v + q] > 0 ? d > -.6f : om[3 * v + q] ? (d > -.6f && d < 1.7f) : ((d > -.6f && d < .6f) || (d > 1.7f && d < 4.5f)); if (in) s *= ol[3 * v + q] ? .15f : .8f; } // that is the other deck, its walls or its trains
          { float a = r + 1.9f, ex = 0, t = top[v] - G + .5f; if (foot[v] || steps[v]) ex = SUM(fmaxf(a, t), 120); // what hides this height: something too high to be the way itself, or a known other deck
            for (int q = 0; q < 3; q++) { float y = oy[3 * v + q] - G; if (y == y && ol[3 * v + q] > 0 && y > a && y < t) ex += SUM(fmaxf(a, y - .6f), fminf(t, y + (om[3 * v + q] ? 1.7f : 4.5f))); } vi[i] = 1 - (foot[v] || steps[v] ? .75f : .55f) * fminf(1, ex / tot / .6f); }
          s0[i] = s; if (foot[v] && r > 5.4f) { float lo = r - 4.8f; if (lo < 3.2f) lo = 3.2f; float hi = r - 2.2f; if (hi > lo) rf[i] = fminf(1, SUM(lo, hi) / tot / .05f); } } // a roof: something to stand on 2.2 to 4.8 m below it, but clear of the street
    }
    float um = 0, ur = 0; if (use && k == 1 && foot[v] && !steps[v]) for (int i = 0; i < n; i++) { float r = (h0[v] + i) * Q - G; if (r > 3 && (h0[v] + i) * Q < top[v] + .5f && s0[i] > um + .02f) { um = s0[i]; ur = r; } } if (um < .6f) um = 0; // a clear surface that is neither the way nor its roof has to be explained
    float rel = fminf(1, tot / 8), sg = 0, sm = 0; if (k == 0 && use && tot > 0) { sg = fminf(1, SUM(-.35f, .35f) / tot / .2f); for (int i = 0; i < n; i++) { float r = (h0[v] + i) * Q - G; if (r > .7f && r < 20 && s0[i] > sm) sm = s0[i]; } }
    for (int i = 0; i < n; i++) {
      float h = (h0[v] + i) * Q, r = have ? h - G : 0, dz = clampf((fabsf(r) - .15f) / .4f, 0, 1), s = s0[i];
      if (use && !steps[v]) { float m = 0; for (int j = i - 7; j <= i - 3; j++) if (j >= 0 && s0[j] > m) m = s0[j]; s *= 1 - .75f * m; } // railing or roof of a car above a surface
      float c = 0;
      if (k == 0) { c = (.4f + 1.6f * (foot[v] || steps[v] ? fmaxf(sg * rel, 1 - sm) : sg * rel)) * dz; if (r > .45f && s > .3f) { float a = rel * (.15f + 1.3f * (1 - s) + .55f * rf[i]) + (1 - rel) * c; if (a < c) c = a; } c += .5f * rel * (1 - sg) * sm * (1 - dz); } // a plain way may stay up on a ramp that the scan shows; ground that is not seen holds it less
      else if (k == 1) { c = rel * (1 - s) * vi[i] + .55f * rf[i] * rel + .6f * clampf((h - top[v]) / 4.5f, 0, 1); if ((endv[v] & 4) && r < 2.f && have) c += .6f * rel * clampf(2.f - r, 0, 1); if (have) c += .6f * clampf(-r - .8f, 0, 1); }
      else if (k == 2) c = (gq[v] == 2 ? 1.f : .5f) * dz;
      else if (k == 3) c = endv[v] & 2 ? .1f * dz : .4f * clampf((r + 2.5f) / 1.f, 0, 1);
      else if (k == 4) c = .3f * dz + .6f * rel * (1 - s) * vi[i] + .3f * rf[i] * rel;
      else if (k == 5) c = .3f * clampf(fabsf(r - E[v]) / 3.f, 0, 1);
      else if (k == 6) c = 1.5f * dz;
      if (um > 0 && r < ur - 5) c += .35f * um * rel;
      if (!have) c = k == 1 ? rel * (1 - s) * vi[i] + .55f * rf[i] * rel : 0;
      else if ((k == 1 || k == 7) && E[v] == E[v]) c += .15f * clampf(fabsf(r - E[v]) / 3.f, 0, 1);
      else if (k == 3 && E[v] == E[v]) c += .15f * clampf(fabsf(r - E[v]) / 4.f, 0, 1);
      if ((endv[v] & 1) && have) c += (k == 0 && r > .45f ? 6 * (1 - .8f * s * rel * (1 - sg)) : 6) * dz;
      u[i] = c; SV[off[v] + i] = s * rel;
    }
  }
  free(s0); free(rf); free(vi);
}
static void conv(const float*in, int ha, int na, float*out, int hb, int nb, int kf, float c1, float cs, float T, float*tmp) {
  int lo = ha < hb ? ha : hb, hi = (ha + na > hb + nb ? ha + na : hb + nb); int n = hi - lo; float m = 1e30f; for (int i = 0; i < na; i++) if (in[i] < m) m = in[i];
  for (int i = 0; i < n; i++) tmp[i] = 1e30f;
  int o = ha - lo; for (int i = 0; i < na; i++) { float v = in[i]; for (int d = -kf; d <= kf; d++) { int j = o + i + d; if (j < 0 || j >= n) continue; float w = v + c1 * (d < 0 ? -d : d); if (w < tmp[j]) tmp[j] = w; } }
  for (int i = 1; i < n; i++) if (tmp[i - 1] + cs < tmp[i]) tmp[i] = tmp[i - 1] + cs;
  for (int i = n - 2; i >= 0; i--) if (tmp[i + 1] + cs < tmp[i]) tmp[i] = tmp[i + 1] + cs;
  float M = m + T; o = hb - lo; for (int j = 0; j < nb; j++) out[j] = tmp[o + j] < M ? tmp[o + j] : M;
}
// order factor: h[a] - h[b] >= H1 free, c at H0 and below, linear between (3 steps). msg to b from in (over a): out(hb) = min_ha in(ha) + F(ha - hb)
static void ordb(const float*in, int ha, int na, float*out, int hb, int nb, float H1, float H0, float c, int up, float*suf) {
  // up = 1: message from the upper vertex to the lower one (ha - hb must be large); up = 0: from the lower to the upper (hb - ha must be large)
  float m = 1e30f; if (up) { for (int i = na - 1; i >= 0; i--) { if (in[i] < m) m = in[i]; suf[i] = m; } } else { for (int i = 0; i < na; i++) { if (in[i] < m) m = in[i]; suf[i] = m; } }
  for (int j = 0; j < nb; j++) { float best = m + c; for (int t = 0; t <= 3; t++) { float H = H1 + (H0 - H1) * t / 3.f, co = c * t / 3.f; if (t == 3) break; int need = (int)ceilf(H / Q - .5f); if (up) { int i = hb + j + need - ha; if (i < 0) i = 0; if (i < na && suf[i] + co < best) best = suf[i] + co; } else { int i = hb + j - need - ha; if (i >= na) i = na - 1; if (i >= 0 && suf[i] + co < best) best = suf[i] + co; } } out[j] = best; }
}
// nx crossing factors xa above xb. sp = special (output). Results: H (height index), MG (cost of the best state that is at least 1 m away, minus the best)
int run(int64_t nv, const int64_t*off, const int32_t*h0, const int32_t*nb, const float*U, int64_t ne, const int32_t*ea, const int32_t*eb, const uint8_t*kf, const float*c1, const float*cs, const float*T, int64_t nx, const int32_t*xa, const int32_t*xb, const float*x1, const float*x0, const float*xc, int sweeps, float damp, int32_t*H, float*MG, double*trace) {
  int32_t *deg = calloc(nv + 1, 4); int64_t *st = calloc(nv + 2, 8); for (int64_t e = 0; e < ne; e++) { deg[ea[e]]++; deg[eb[e]]++; } for (int64_t v = 0; v < nv; v++) st[v + 1] = st[v] + deg[v]; int64_t *cu = malloc(8 * (nv + 1)); memcpy(cu, st, 8 * nv); int32_t *ad = malloc(4 * 2 * ne + 4); for (int64_t e = 0; e < ne; e++) { ad[cu[ea[e]]++] = (int32_t)e; ad[cu[eb[e]]++] = (int32_t)e; } free(cu);
  uint8_t *sp = calloc(nv, 1); for (int64_t v = 0; v < nv; v++) if (deg[v] != 2) sp[v] = 1; for (int64_t i = 0; i < nx; i++) sp[xa[i]] = sp[xb[i]] = 1;
  uint8_t *seen = calloc(ne, 1); int32_t *cv = malloc(4 * (nv + 2 * ne + 2)), *ce = malloc(4 * (ne + 1)); int64_t nc = 0, cvp = 0, cep = 0; int64_t *cs0 = malloc(8 * (ne + 2)), *ces = malloc(8 * (ne + 2)); int32_t maxb = 0; for (int64_t v = 0; v < nv; v++) if (nb[v] > maxb) maxb = nb[v];
  for (int pass = 0; pass < 2; pass++) for (int64_t v = 0; v < nv; v++) { if (pass == 1 && !sp[v]) { int open = 0; for (int64_t i = st[v]; i < st[v + 1]; i++) if (!seen[ad[i]]) open = 1; if (!open) continue; sp[v] = 1; } if (!sp[v]) continue;
      for (int64_t i = st[v]; i < st[v + 1]; i++) { int32_t e = ad[i]; if (seen[e]) continue; cs0[nc] = cvp; ces[nc] = cep; cv[cvp++] = (int32_t)v; int32_t u = (int32_t)v; for (;;) { seen[e] = 1; int32_t w = ea[e] == u ? eb[e] : ea[e]; ce[cep++] = e; cv[cvp++] = w; u = w; if (sp[w]) break; int32_t f = ad[st[w]] == e ? ad[st[w] + 1] : ad[st[w]]; if (seen[f]) break; e = f; } nc++; } }
  cs0[nc] = cvp; ces[nc] = cep;
  // beliefs of the special vertices, messages per chain end and per factor side
  int64_t *bo = malloc(8 * (nv + 1)), tb = 0; for (int64_t v = 0; v < nv; v++) { bo[v] = tb; if (sp[v]) tb += nb[v]; } float *B = malloc(4 * (tb + 1)); for (int64_t v = 0; v < nv; v++) if (sp[v]) memcpy(B + bo[v], U + off[v], 4 * nb[v]);
  int64_t *mo = malloc(8 * (2 * nc + 1)), mt = 0; for (int64_t c = 0; c < nc; c++) { int32_t a = cv[cs0[c]], b = cv[cs0[c + 1] - 1]; mo[2 * c] = mt; mt += nb[a]; mo[2 * c + 1] = mt; mt += nb[b]; } float *M = calloc(mt + 1, 4);
  int64_t *xo = malloc(8 * (2 * nx + 1)), xt = 0; for (int64_t i = 0; i < nx; i++) { xo[2 * i] = xt; xt += nb[xa[i]]; xo[2 * i + 1] = xt; xt += nb[xb[i]]; } float *XM = calloc(xt + 1, 4);
  float *f = malloc(4 * (maxb + 8)), *f2 = malloc(4 * (maxb + 8)), *tmp = malloc(4 * 400000); 
  float *acc = calloc(nv, 4), *seenA = malloc(4 * (2 * nc + 1)); for (int64_t i = 0; i < 2 * nc; i++) seenA[i] = -1; // chains whose start has not changed are not walked again
  for (int s = 0; s < sweeps; s++) { double chg = 0; int64_t cnt = 0;
    for (int64_t q = 0; q < nc; q++) { int64_t c = s & 1 ? nc - 1 - q : q; int64_t p0 = cs0[c], p1 = cs0[c + 1] - 1, e0 = ces[c];
      for (int dir = 0; dir < 2; dir++) { int32_t a = dir ? cv[p1] : cv[p0], b = dir ? cv[p0] : cv[p1]; float *ma = M + mo[2 * c + (dir ? 1 : 0)], *mb = M + mo[2 * c + (dir ? 0 : 1)]; int n = nb[a]; if (s > 1 && acc[a] - seenA[2 * c + dir] < 1e-3f) continue; seenA[2 * c + dir] = acc[a]; for (int i = 0; i < n; i++) f[i] = B[bo[a] + i] - ma[i]; int32_t u = a; int64_t len = p1 - p0;
        for (int64_t k = 0; k < len; k++) { int32_t e = ce[dir ? e0 + len - 1 - k : e0 + k]; int32_t w = dir ? cv[p1 - 1 - k] : cv[p0 + 1 + k]; conv(f, h0[u], nb[u], f2, h0[w], nb[w], kf[e], c1[e], cs[e], T[e], tmp); if (k < len - 1) { const float *uu = U + off[w]; for (int i = 0; i < nb[w]; i++) f2[i] += uu[i]; } float *t = f; f = f2; f2 = t; u = w; }
        float m = 1e30f; n = nb[b]; for (int i = 0; i < n; i++) if (f[i] < m) m = f[i]; float d = s < 2 ? 1 : 1 - damp, ch = 0; for (int i = 0; i < n; i++) { float nw = f[i] - m, od = mb[i], v = od + d * (nw - od); float z = fabsf(nw - od); if (z > ch) ch = z; mb[i] = v; B[bo[b] + i] += v - od; } acc[b] += ch; if (ch > 2e-3f) seenA[2 * c + dir] = -1; chg += ch; cnt++; } }
    for (int64_t q = 0; q < nx; q++) { int32_t a = xa[q], b = xb[q]; for (int dir = 0; dir < 2; dir++) { int32_t s1 = dir ? b : a, t1 = dir ? a : b; float *ms = XM + xo[2 * q + (dir ? 1 : 0)], *mt1 = XM + xo[2 * q + (dir ? 0 : 1)]; for (int i = 0; i < nb[s1]; i++) f[i] = B[bo[s1] + i] - ms[i]; ordb(f, h0[s1], nb[s1], f2, h0[t1], nb[t1], x1[q], x0[q], xc[q], dir == 0, tmp); float m = 1e30f, ch = 0; for (int i = 0; i < nb[t1]; i++) if (f2[i] < m) m = f2[i]; for (int i = 0; i < nb[t1]; i++) { float nw = f2[i] - m, od = mt1[i], v = od + (1 - damp) * (nw - od), zz = fabsf(nw - od); if (zz > ch) ch = zz; mt1[i] = v; B[bo[t1] + i] += v - od; } acc[t1] += ch; } }
    if (trace) trace[s] = chg / (cnt ? cnt : 1);
  }
  // decode: special vertices by their belief, the vertices between them by the best path
  for (int64_t v = 0; v < nv; v++) if (sp[v]) { float *b = B + bo[v], m = 1e30f, m2 = 1e30f; int k = 0; for (int i = 0; i < nb[v]; i++) if (b[i] < m) { m = b[i]; k = i; } for (int i = 0; i < nb[v]; i++) if (abs(i - k) >= 4 && b[i] < m2) m2 = b[i]; H[v] = h0[v] + k; MG[v] = m2 > 1e29f ? 99 : m2 - m; }
  int64_t cap = 1 << 22; float *F = malloc(4 * cap);
  for (int64_t c = 0; c < nc; c++) { int64_t p0 = cs0[c], len = cs0[c + 1] - 1 - p0, e0 = ces[c]; if (len < 2) continue; int64_t need = 0; for (int64_t k = 0; k <= len; k++) need += nb[cv[p0 + k]]; if (need > cap) { cap = need * 2; F = realloc(F, 4 * cap); }
    // backward costs from the far end, then walk forward
    int64_t *o = malloc(8 * (len + 1)), t = 0; for (int64_t k = 0; k <= len; k++) { o[k] = t; t += nb[cv[p0 + k]]; } int32_t z = cv[p0 + len]; for (int i = 0; i < nb[z]; i++) F[o[len] + i] = h0[z] + i == H[z] ? 0 : 1e6f;
    for (int64_t k = len - 1; k >= 1; k--) { int32_t w = cv[p0 + k + 1], u = cv[p0 + k], e = ce[e0 + k]; conv(F + o[k + 1], h0[w], nb[w], F + o[k], h0[u], nb[u], kf[e], c1[e], cs[e], T[e], tmp); for (int i = 0; i < nb[u]; i++) F[o[k] + i] += U[off[u] + i]; }
    int hp = H[cv[p0]]; for (int64_t k = 1; k < len; k++) { int32_t u = cv[p0 + k], e = ce[e0 + k - 1]; float m = 1e30f; int bi = 0; float *b = F + o[k]; for (int i = 0; i < nb[u]; i++) { int d = abs(h0[u] + i - hp); float v = d <= kf[e] ? c1[e] * d : c1[e] * kf[e] + cs[e] * (d - kf[e]); if (v > T[e]) v = T[e]; v += b[i]; if (v < m) { m = v; bi = i; } } H[u] = h0[u] + bi; hp = H[u]; MG[u] = -1; } free(o); }
  // margin inside the chains: forward and backward messages
  for (int64_t c = 0; c < nc; c++) { int64_t p0 = cs0[c], len = cs0[c + 1] - 1 - p0, e0 = ces[c]; if (len < 2) continue; int64_t need = 0; for (int64_t k = 0; k <= len; k++) need += nb[cv[p0 + k]]; if (need > cap) { cap = need * 2; F = realloc(F, 4 * cap); } int64_t *o = malloc(8 * (len + 1)), t = 0; for (int64_t k = 0; k <= len; k++) { o[k] = t; t += nb[cv[p0 + k]]; }
    int32_t z = cv[p0 + len], y = cv[p0]; for (int i = 0; i < nb[z]; i++) F[o[len] + i] = B[bo[z] + i] - M[mo[2 * c + 1] + i];
    for (int64_t k = len - 1; k >= 1; k--) { int32_t w = cv[p0 + k + 1], u = cv[p0 + k], e = ce[e0 + k]; conv(F + o[k + 1], h0[w], nb[w], F + o[k], h0[u], nb[u], kf[e], c1[e], cs[e], T[e], tmp); for (int i = 0; i < nb[u]; i++) F[o[k] + i] += U[off[u] + i]; }
    int n = nb[y]; for (int i = 0; i < n; i++) f[i] = B[bo[y] + i] - M[mo[2 * c] + i]; int32_t u = y;
    for (int64_t k = 1; k < len; k++) { int32_t w = cv[p0 + k], e = ce[e0 + k - 1]; conv(f, h0[u], nb[u], f2, h0[w], nb[w], kf[e], c1[e], cs[e], T[e], tmp); float b0 = 1e30f, b1 = 1e30f; for (int i = 0; i < nb[w]; i++) { float v = f2[i] + F[o[k] + i]; int d = abs(h0[w] + i - H[w]); if (d < 4) { if (v < b0) b0 = v; } else if (v < b1) b1 = v; } MG[w] = b1 > 1e29f ? 99 : b1 - b0; for (int i = 0; i < nb[w]; i++) f2[i] += U[off[w] + i]; float *t2 = f; f = f2; f2 = t2; u = w; } free(o); }
  free(acc); free(seenA); free(F); free(deg); free(st); free(ad); free(sp); free(seen); free(cv); free(ce); free(cs0); free(ces); free(bo); free(B); free(mo); free(M); free(xo); free(XM); free(f); free(f2); free(tmp); return (int)nc;
}
// the strongest surface of every column: median, share of the points within hw of it, count, spread (points within R * 2 cm of the line; all points when these are fewer than 16)
static int cmpd(const void*a, const void*b) { float x = *(const float*)a, y = *(const float*)b; return (x > y) - (x < y); }
void domi(int64_t nv, const int64_t*ps, const int32_t*pn, const int16_t*pz, const uint8_t*pd, int R, float hw, float*dom, float*share, int32_t*cnt, float*sd) {
  float *t = malloc(4 * 1000);
  for (int64_t v = 0; v < nv; v++) { dom[v] = NAN; share[v] = 0; cnt[v] = 0; sd[v] = 0; int n = pn[v], k = 0; if (n < 1) continue; if (n > 1000) n = 1000;
    for (int j = 0; j < n; j++) if (pd[ps[v] + j] <= R) t[k++] = pz[ps[v] + j] / 100.f;
    if (k < 16) { k = 0; for (int j = 0; j < n; j++) t[k++] = pz[ps[v] + j] / 100.f; }
    qsort(t, k, 4, cmpd); int a = 0, b = 0, ba = 0, bb = 0; for (int i = 0; i < k; i++) { while (t[i] - t[a] > hw) a++; while (b < k && t[b] - t[i] <= hw) b++; if (b - a > bb - ba) { ba = a; bb = b; } }
    int m = bb - ba; dom[v] = t[ba + m / 2]; share[v] = (float)m / k; cnt[v] = m; float s1 = 0, s2 = 0; for (int i = ba; i < bb; i++) s1 += t[i]; s1 /= m; for (int i = ba; i < bb; i++) s2 += (t[i] - s1) * (t[i] - s1); sd[v] = sqrtf(s2 / m); }
  free(t);
}
static int cmpf(const void*a, const void*b) { float x = *(const float*)a, y = *(const float*)b; return (x > y) - (x < y); }
// height of the surface next to the chosen level: median of the points within hw of it; two rounds
void refine(int64_t nv, const float*g, const float*h, const uint8_t*steps, const int64_t*ps, const int32_t*pn, const int16_t*pz, const uint8_t*pd, float*m, int32_t*cnt, float*sd) {
  float *t = malloc(4 * 1000);
  for (int64_t v = 0; v < nv; v++) { m[v] = NAN; cnt[v] = 0; sd[v] = NAN; if (!isfinite(g[v]) && !pn[v]) continue; float G = isfinite(g[v]) ? g[v] : 0, c = h[v] - G; float R = steps[v] ? 45 : 60; int wide = 0;
    for (int it = 0; it < 3; it++) { float hw = it == 0 ? (steps[v] ? .45f : .38f) : (steps[v] ? .35f : .25f); int k = 0; for (int j = 0; j < pn[v]; j++) { int64_t p = ps[v] + j; if (pd[p] > R) continue; float z = pz[p] / 100.f; if (fabsf(z - c) <= hw) t[k++] = z; } if (k < 3 && !wide) { wide = 1; R = steps[v] ? 60 : 110; it = -1; continue; } if (k < 3) break; qsort(t, k, 4, cmpf); c = t[k / 2]; m[v] = c + G; cnt[v] = k; sd[v] = (t[(int)(k * .84f)] - t[(int)(k * .16f)]) / 2; }
  }
  free(t);
}
