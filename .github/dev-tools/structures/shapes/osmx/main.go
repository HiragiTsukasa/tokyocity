// osmx: minimal OSM PBF reader (stdlib only). Extracts railways, motorways, platforms, structures and all highways of a box.
// usage: osmx in.osm.pbf outdir lon0 lat0 lon1 lat1
package main

import (
	"bufio"
	"bytes"
	"compress/zlib"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"sort"
	"strconv"
)

type rd struct {
	b []byte
	p int
}

func (r *rd) uv() uint64 {
	var v uint64
	var s uint
	for {
		c := r.b[r.p]
		r.p++
		v |= uint64(c&127) << s
		if c < 128 {
			return v
		}
		s += 7
	}
}
func (r *rd) sv() int64 { u := r.uv(); return int64(u>>1) ^ -int64(u&1) }
func (r *rd) more() bool { return r.p < len(r.b) }
func (r *rd) tag() (int, int) { t := r.uv(); return int(t >> 3), int(t & 7) }
func (r *rd) bytes() []byte { n := int(r.uv()); s := r.b[r.p : r.p+n]; r.p += n; return s }
func (r *rd) skip(w int) {
	switch w {
	case 0:
		r.uv()
	case 1:
		r.p += 8
	case 2:
		n := int(r.uv())
		r.p += n
	case 5:
		r.p += 4
	}
}

type block struct {
	st            []string
	groups        [][]byte
	gran          int64
	latOff, lonOff int64
}

func must(e error) {
	if e != nil {
		panic(e)
	}
}

func blobs(fn string, f func(b *block)) {
	fh, e := os.Open(fn)
	must(e)
	defer fh.Close()
	br := bufio.NewReaderSize(fh, 1<<22)
	var l4 [4]byte
	for {
		if _, e := io.ReadFull(br, l4[:]); e != nil {
			return
		}
		h := make([]byte, binary.BigEndian.Uint32(l4[:]))
		_, e := io.ReadFull(br, h)
		must(e)
		hr := &rd{b: h}
		typ := ""
		size := 0
		for hr.more() {
			t, w := hr.tag()
			if t == 1 {
				typ = string(hr.bytes())
			} else if t == 3 {
				size = int(hr.uv())
			} else {
				hr.skip(w)
			}
		}
		bb := make([]byte, size)
		_, e = io.ReadFull(br, bb)
		must(e)
		if typ != "OSMData" {
			continue
		}
		r := &rd{b: bb}
		var raw []byte
		for r.more() {
			t, w := r.tag()
			if t == 1 {
				raw = r.bytes()
			} else if t == 3 {
				z, e := zlib.NewReader(bytes.NewReader(r.bytes()))
				must(e)
				raw, e = io.ReadAll(z)
				must(e)
			} else {
				r.skip(w)
			}
		}
		b := &block{gran: 100}
		q := &rd{b: raw}
		for q.more() {
			t, w := q.tag()
			switch t {
			case 1:
				s := &rd{b: q.bytes()}
				for s.more() {
					s.tag()
					b.st = append(b.st, string(s.bytes()))
				}
			case 2:
				b.groups = append(b.groups, q.bytes())
			case 17:
				b.gran = int64(q.uv())
			case 19:
				b.latOff = int64(q.uv())
			case 20:
				b.lonOff = int64(q.uv())
			default:
				q.skip(w)
			}
		}
		f(b)
	}
}

type way struct {
	id   int64
	tags map[string]string
	refs []int64
	kind string
}
type mem struct {
	T    string `json:"t"`
	Ref  int64  `json:"ref"`
	Role string `json:"role,omitempty"`
}
type rel struct {
	Id   int64             `json:"id"`
	Tags map[string]string `json:"tags"`
	Mem  []mem             `json:"mem"`
}

func packed(b []byte, sv bool) []int64 {
	r := &rd{b: b}
	var o []int64
	for r.more() {
		if sv {
			o = append(o, r.sv())
		} else {
			o = append(o, int64(r.uv()))
		}
	}
	return o
}

func kindOf(t map[string]string) string {
	for k := range t {
		if len(k) >= 14 && k[:14] == "bridge:support" {
			return "support"
		}
	}
	if t["highway"] == "elevator" || t["building:part"] == "elevator" || t["building"] == "elevator" || t["building:part"] == "column" || t["building"] == "pillar" || t["building:part"] == "pillar" || t["man_made"] == "column" {
		return "support"
	}
	if t["conveying"] != "" {
		return "conveying"
	}
	if t["man_made"] == "bridge" {
		return "bridgearea"
	}
	if h, ok := t["highway"]; ok {
		if h == "proposed" || h == "construction" || h == "steps" {
			return ""
		}
		if t["bridge"] != "" || t["bridge:name"] != "" || t["tunnel"] != "" || h == "motorway" || h == "motorway_link" {
			return "hwy"
		}
		return ""
	}
	if r := t["railway"]; (r == "rail" || r == "light_rail" || r == "monorail" || r == "subway" || r == "tram") && (t["bridge"] != "" || t["bridge:name"] != "" || t["tunnel"] != "") {
		return "rwy"
	}
	return ""
}

func main() {
	in, out := os.Args[1], os.Args[2]
	fl := func(i int) float64 { v, e := strconv.ParseFloat(os.Args[i], 64); must(e); return v }
	lon0, lat0, lon1, lat1 := fl(3), fl(4), fl(5), fl(6)
	var ways []way
	need := map[int64]struct{}{}
	var rels []rel
	nb := 0
	blobs(in, func(b *block) {
		nb++
		for _, g := range b.groups {
			r := &rd{b: g}
			for r.more() {
				t, w := r.tag()
				if t == 3 {
					q := &rd{b: r.bytes()}
					var id int64
					var ks, vs []int64
					var rb []byte
					for q.more() {
						t, w := q.tag()
						switch t {
						case 1:
							id = int64(q.uv())
						case 2:
							ks = packed(q.bytes(), false)
						case 3:
							vs = packed(q.bytes(), false)
						case 8:
							rb = q.bytes()
						default:
							q.skip(w)
						}
					}
					if len(ks) == 0 {
						continue
					}
					tags := make(map[string]string, len(ks))
					for i := range ks {
						tags[b.st[ks[i]]] = b.st[vs[i]]
					}
					k := kindOf(tags)
					if k == "" {
						continue
					}
					refs := packed(rb, true)
					for i := 1; i < len(refs); i++ {
						refs[i] += refs[i-1]
					}
					ways = append(ways, way{id, tags, refs, k})
					for _, x := range refs {
						need[x] = struct{}{}
					}
				} else if t == 4 {
					q := &rd{b: r.bytes()}
					var id int64
					var ks, vs, ro, mi, ty []int64
					for q.more() {
						t, w := q.tag()
						switch t {
						case 1:
							id = int64(q.uv())
						case 2:
							ks = packed(q.bytes(), false)
						case 3:
							vs = packed(q.bytes(), false)
						case 8:
							ro = packed(q.bytes(), false)
						case 9:
							mi = packed(q.bytes(), true)
						case 10:
							ty = packed(q.bytes(), false)
						default:
							q.skip(w)
						}
					}
					tags := map[string]string{}
					for i := range ks {
						tags[b.st[ks[i]]] = b.st[vs[i]]
					}
					ok := tags["type"] == "multipolygon" && (tags["highway"] != "" || tags["man_made"] == "bridge" || tags["area:highway"] != "") || tags["type"] == "bridge" || tags["man_made"] == "bridge"
					if !ok {
						continue
					}
					rl := rel{Id: id, Tags: tags}
					var a int64
					for i := range mi {
						a += mi[i]
						rl.Mem = append(rl.Mem, mem{[]string{"n", "w", "r"}[ty[i]], a, b.st[ro[i]]})
						if ty[i] == 0 {
							need[a] = struct{}{}
						}
					}
					rels = append(rels, rl)
				} else {
					r.skip(w)
				}
			}
		}
	})
	fmt.Fprintln(os.Stderr, "blobs", nb, "ways", len(ways), "nodes needed", len(need), "rels", len(rels))
	pos := make(map[int64][2]int32, len(need))
	nf, e := os.Create(out + "/nodes.ndjson")
	must(e)
	nw := bufio.NewWriterSize(nf, 1<<20)
	nen := json.NewEncoder(nw)
	nen.SetEscapeHTML(false)
	put := func(id, la, lo int64, b *block) (float64, float64) {
		lat := float64(b.latOff+b.gran*la) * 1e-9
		lon := float64(b.lonOff+b.gran*lo) * 1e-9
		if _, ok := need[id]; ok {
			pos[id] = [2]int32{int32(lon*1e7 + 0.5), int32(lat*1e7 + 0.5)}
		}
		return lon, lat
	}
	tn := 0
	blobs(in, func(b *block) {
		for _, g := range b.groups {
			r := &rd{b: g}
			for r.more() {
				t, w := r.tag()
				if t != 2 {
					r.skip(w)
					continue
				}
				q := &rd{b: r.bytes()}
				var ids, la, lo, kv []int64
				for q.more() {
					t, w := q.tag()
					switch t {
					case 1:
						ids = packed(q.bytes(), true)
					case 8:
						la = packed(q.bytes(), true)
					case 9:
						lo = packed(q.bytes(), true)
					case 10:
						kv = packed(q.bytes(), false)
					default:
						q.skip(w)
					}
				}
				var a, y, x int64
				j := 0
				for i := range ids {
					a += ids[i]
					y += la[i]
					x += lo[i]
					lon, lat := put(a, y, x, b)
					var tags map[string]string
					for j < len(kv) && kv[j] != 0 {
						if tags == nil {
							tags = map[string]string{}
						}
						tags[b.st[kv[j]]] = b.st[kv[j+1]]
						j += 2
					}
					j++
					if tags != nil && lon >= lon0 && lon <= lon1 && lat >= lat0 && lat <= lat1 {
						sup := false
						for k := range tags {
							if len(k) >= 14 && k[:14] == "bridge:support" {
								sup = true
							}
						}
						if sup || tags["highway"] == "elevator" || tags["highway"] == "motorway_junction" || tags["highway"] == "toll_gantry" || tags["entrance"] != "" || tags["man_made"] == "column" || (tags["name"] != "" && (tags["highway"] == "traffic_signals" || tags["highway"] == "crossing" || tags["junction"] != "")) {
							tn++
							nen.Encode(map[string]any{"id": a, "lon": lon, "lat": lat, "tags": tags})
						}
					}
				}
			}
		}
	})
	must(nw.Flush())
	nf.Close()
	files := map[string]*bufio.Writer{}
	fhs := []*os.File{}
	wr := func(k string) *bufio.Writer {
		if files[k] == nil {
			f, e := os.Create(out + "/" + k + ".ndjson")
			must(e)
			fhs = append(fhs, f)
			files[k] = bufio.NewWriterSize(f, 1<<20)
		}
		return files[k]
	}
	cnt := map[string]int{}
	inbox := map[int64]bool{}
	for _, w := range ways {
		ll := make([][2]float64, 0, len(w.refs))
		hit := false
		miss := 0
		for _, x := range w.refs {
			p, ok := pos[x]
			if !ok {
				miss++
				continue
			}
			lo, la := float64(p[0])/1e7, float64(p[1])/1e7
			ll = append(ll, [2]float64{lo, la})
			if lo >= lon0 && lo <= lon1 && la >= lat0 && la <= lat1 {
				hit = true
			}
		}
		if !hit || len(ll) < 2 {
			continue
		}
		inbox[w.id] = true
		cnt[w.kind]++
		o := wr(w.kind)
		var tg map[string]string
		if false {
			tg = map[string]string{}
			for _, k := range []string{"highway", "bridge", "tunnel", "layer", "name", "ref", "lanes", "width", "oneway", "level", "covered", "maxheight", "embankment", "cutting", "service", "footway", "indoor", "area", "incline", "surface", "conveying", "crossing", "wheelchair", "access", "maxheight:physical", "bicycle", "foot"} {
				if v, ok := w.tags[k]; ok {
					tg[k] = v
				}
			}
		} else {
			tg = w.tags
		}
		m := map[string]any{"id": w.id, "tags": tg, "ll": ll}
		if w.kind != "struct" {
			m["nd"] = w.refs
		}
		if miss > 0 {
			m["miss"] = miss
		}
		j, e := json.Marshal(m)
		must(e)
		o.Write(j)
		o.WriteByte('\n')
	}
	rw := wr("relations")
	nr := 0
	for _, r := range rels {
		hit := false
		for _, m := range r.Mem {
			if m.T == "w" && inbox[m.Ref] {
				hit = true
				break
			}
		}
		if !hit && r.Tags["type"] != "route_master" {
			continue
		}
		nr++
		j, _ := json.Marshal(r)
		rw.Write(j)
		rw.WriteByte('\n')
	}
	for _, f := range files {
		must(f.Flush())
	}
	for _, f := range fhs {
		f.Close()
	}
	ks := []string{}
	for k := range cnt {
		ks = append(ks, k)
	}
	sort.Strings(ks)
	for _, k := range ks {
		fmt.Fprintln(os.Stderr, k, cnt[k])
	}
	fmt.Fprintln(os.Stderr, "relations", nr, "tagged nodes", tn)
}
