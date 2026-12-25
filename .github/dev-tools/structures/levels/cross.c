// crossings of line pieces: gcc -O2 -shared -fPIC -o work/libcross.so out/dev-tools/cross.c -lm
#include <stdint.h>
#include <stdlib.h>
#include <math.h>
// pieces x0 z0 x1 z1 ; q[i] 1 = look for crossings of this piece ; n0 n1 = end vertices (pieces that share one do not cross) ; way = pieces of the same way do not cross. cell size c. Returns the number of pairs written (at most cap).
int64_t cross(int64_t n, const double*x0, const double*z0, const double*x1, const double*z1, const uint8_t*q, const int32_t*n0, const int32_t*n1, const int32_t*way, double c, int64_t cap, int32_t*oa, int32_t*ob, float*ta, float*tb) {
  double X0 = 1e18, Z0 = 1e18, X1 = -1e18, Z1 = -1e18; for (int64_t i = 0; i < n; i++) { X0 = fmin(X0, fmin(x0[i], x1[i])); X1 = fmax(X1, fmax(x0[i], x1[i])); Z0 = fmin(Z0, fmin(z0[i], z1[i])); Z1 = fmax(Z1, fmax(z0[i], z1[i])); }
  int64_t W = (int64_t)((X1 - X0) / c) + 1, H = 1 << 24, no = 0; int32_t *head = malloc(sizeof(int32_t) * H); for (int64_t i = 0; i < H; i++) head[i] = -1;
  int64_t cp = 0, m = n * 3 + 1000; int32_t *nx = malloc(4 * m), *it = malloc(4 * m); int64_t *ky = malloc(8 * m);
  #define CELLS(i, ...) { double ax=x0[i]-X0, az=z0[i]-Z0, bx=x1[i]-X0, bz=z1[i]-Z0; int64_t a0=(int64_t)(fmin(ax,bx)/c), a1=(int64_t)(fmax(ax,bx)/c), b0=(int64_t)(fmin(az,bz)/c), b1=(int64_t)(fmax(az,bz)/c); \
    for (int64_t b=b0;b<=b1;b++) for (int64_t a=a0;a<=a1;a++) { if ((a1>a0)&&(b1>b0)) { /* does the piece pass the cell */ double cx=(a+.5)*c, cz=(b+.5)*c, dx=bx-ax, dz=bz-az, l=hypot(dx,dz), d=fabs((cx-ax)*dz-(cz-az)*dx)/(l>1e-9?l:1); if (d>c*.7072) continue; } int64_t k=b*W+a; uint32_t h=(uint32_t)((uint64_t)k*11400714819323198485ull>>40)&(H-1); __VA_ARGS__ } }
  for (int64_t i = 0; i < n; i++) CELLS(i, { if (cp >= m) { m = m * 3 / 2; nx = realloc(nx, 4 * m); it = realloc(it, 4 * m); ky = realloc(ky, 8 * m); } ky[cp] = k; it[cp] = (int32_t)i; nx[cp] = head[h]; head[h] = (int32_t)cp++; })
  for (int64_t i = 0; i < n; i++) if (q[i]) CELLS(i, { for (int32_t p = head[h]; p >= 0; p = nx[p]) if (ky[p] == k) { int32_t j = it[p]; if (j == i || (q[j] && j < i)) continue; if (way[i] >= 0 && way[i] == way[j]) continue; if (n0[i] >= 0 && (n0[i] == n0[j] || n0[i] == n1[j])) continue; if (n1[i] >= 0 && (n1[i] == n0[j] || n1[i] == n1[j])) continue;
      double rx = x1[i] - x0[i], rz = z1[i] - z0[i], sx = x1[j] - x0[j], sz = z1[j] - z0[j], dd = rx * sz - rz * sx; if (fabs(dd) < 1e-9) continue; double qx = x0[j] - x0[i], qz = z0[j] - z0[i], t = (qx * sz - qz * sx) / dd, u = (qx * rz - qz * rx) / dd; if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      double px = x0[i] + rx * t - X0, pz = z0[i] + rz * t - Z0; if ((int64_t)(px / c) != a || (int64_t)(pz / c) != b) continue; /* report a pair once: in the cell that holds the crossing */
      if (no < cap) { oa[no] = (int32_t)i; ob[no] = j; ta[no] = (float)t; tb[no] = (float)u; } no++; } })
  free(head); free(nx); free(it); free(ky); return no;
}
