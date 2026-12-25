# Tokyo (the 53 municipalities the game lets you walk in) as polygons in world metres
from common import *
from shapely.geometry import Polygon
from shapely.ops import unary_union
import shapely
def load():
    P = []
    for w in json.load(open(REPO + 'data/wards.json')):
        for p in w['polys']:
            r = p if isinstance(p[0][0], (int, float)) else p[0]; q = np.array(r, float); X, Z = ll2w(q[:, 0], q[:, 1]); g = Polygon(np.column_stack([X, Z])); P.append(g if g.is_valid else g.buffer(0))
    return unary_union(P)
def inside(x, z, g=None): g = g if g is not None else load(); shapely.prepare(g); return shapely.contains_xy(g, x, z)
