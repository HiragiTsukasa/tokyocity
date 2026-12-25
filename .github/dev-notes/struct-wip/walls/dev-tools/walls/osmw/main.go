// osmw: one-pass OSM PBF reader (stdlib only) for the wall and station data of sd-walls: ways, rails, footprints, areas, barriers, water, platforms.
// usage: osmw in.osm.pbf outdir lon0 lat0 lon1 lat1      output: NDJSON per kind {id, k (tags kept), p: [lon,lat,...] or r: [[role, [lon,lat,...]],...]}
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


var wayTags = []string{"highway", "bridge", "tunnel", "layer", "area", "width", "covered", "indoor", "name", "foot", "access", "level", "service", "footway", "embankment", "cutting", "surface", "incline", "conveying"}
var bldTags = []string{"building", "building:levels", "start_date", "name", "amenity", "religion", "height", "layer", "min_height", "location", "building:part", "shop", "railway", "public_transport", "roof:shape", "roof:colour", "roof:material", "building:colour", "building:material"}

// kinds of a tag set: a feature can be written to several files
func kinds(t map[string]string, isRel bool) []string {
	var o []string
	if v, ok := t["highway"]; ok {
		switch v {
		case "proposed", "construction", "razed", "abandoned", "platform":
		default:
			o = append(o, "way")
		}
	}
	switch t["railway"] {
	case "rail", "light_rail", "subway", "tram", "monorail", "narrow_gauge", "funicular", "preserved":
		o = append(o, "rail")
	}
	if t["railway"] == "platform" || t["railway"] == "platform_edge" || t["public_transport"] == "platform" && (t["train"] == "yes" || t["subway"] == "yes" || t["monorail"] == "yes" || t["light_rail"] == "yes" || t["tram"] == "yes" || t["highway"] == "") && t["bus"] != "yes" {
		o = append(o, "platform")
	}
	if t["building"] == "train_station" || t["railway"] == "station" || t["railway"] == "halt" || t["public_transport"] == "station" || t["building"] == "roof" || t["building"] == "canopy" || t["man_made"] == "canopy" || t["building:part"] == "roof" {
		o = append(o, "station")
	}
	if t["building"] != "" && t["building"] != "no" {
		o = append(o, "bldg")
	}
	if t["natural"] == "water" || t["waterway"] == "riverbank" || t["landuse"] == "basin" || t["landuse"] == "reservoir" || t["leisure"] == "swimming_pool" || t["waterway"] != "" {
		o = append(o, "water")
	}
	if b := t["barrier"]; b == "wall" || b == "fence" || b == "hedge" || b == "retaining_wall" || b == "guard_rail" || b == "handrail" || b == "city_wall" || b == "jersey_barrier" || t["natural"] == "cliff" || t["man_made"] == "embankment" || t["man_made"] == "cutting" || t["historic"] == "citywalls" || t["wall"] != "" || t["man_made"] == "dyke" || t["natural"] == "earth_bank" {
		o = append(o, "bar")
	}
	if t["leisure"] != "" && t["leisure"] != "swimming_pool" || t["landuse"] != "" || t["amenity"] == "place_of_worship" || t["amenity"] == "grave_yard" || t["amenity"] == "school" || t["amenity"] == "university" || t["amenity"] == "college" || t["amenity"] == "kindergarten" || t["amenity"] == "hospital" || t["amenity"] == "parking" || t["historic"] != "" || t["natural"] == "wood" || t["natural"] == "scrub" || t["natural"] == "bare_rock" || t["natural"] == "cliff" || t["natural"] == "grassland" || t["place"] == "square" || t["tourism"] != "" || t["highway"] == "pedestrian" && t["area"] == "yes" || t["man_made"] == "bridge" || t["boundary"] == "protected_area" {
		o = append(o, "area")
	}
	if t["natural"] == "coastline" {
		o = append(o, "coast")
	}
	if only != "" { // ONLY=coast: one kind alone
		for _, k := range o {
			if k == only {
				return []string{only}
			}
		}
		return nil
	}
	return o
}

var only = os.Getenv("ONLY")

func pick(t map[string]string, k string) map[string]string {
	var l []string
	if k == "way" {
		l = wayTags
	} else if k == "bldg" {
		l = bldTags
	} else {
		r := map[string]string{}
		for a, b := range t {
			if len(a) > 5 && a[:5] == "name:" || a == "source" || a == "note" || a == "note:ja" || a == "KSJ2:ADS" {
				continue
			}
			r[a] = b
		}
		return r
	}
	r := map[string]string{}
	for _, a := range l {
		if v, ok := t[a]; ok {
			r[a] = v
		}
	}
	return r
}

type feat struct {
	Id int64             `json:"id"`
	T  string            `json:"t,omitempty"`
	K  map[string]string `json:"k"`
	P  []float64         `json:"p,omitempty"`
	R  []part            `json:"r,omitempty"`
	N  []int64           `json:"n,omitempty"`
}
type part struct {
	Role string    `json:"o"`
	P    []float64 `json:"p"`
}
type relw struct {
	id    int64
	tags  map[string]string
	kinds []string
	mem   []int64
	role  []string
}

func main() {
	in, out := os.Args[1], os.Args[2]
	fl := func(i int) float64 { v, e := strconv.ParseFloat(os.Args[i], 64); must(e); return v }
	lon0, lat0, lon1, lat1 := fl(3), fl(4), fl(5), fl(6)
	// pass 1: relations
	var rels []relw
	member := map[int64][]float64{}
	blobs(in, func(b *block) {
		for _, g := range b.groups {
			r := &rd{b: g}
			for r.more() {
				t, w := r.tag()
				if t != 4 {
					r.skip(w)
					continue
				}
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
				if tags["type"] != "multipolygon" {
					continue
				}
				k := kinds(tags, true)
				if len(k) == 0 {
					continue
				}
				rl := relw{id: id, tags: tags, kinds: k}
				var a int64
				for i := range mi {
					a += mi[i]
					if ty[i] == 1 {
						rl.mem = append(rl.mem, a)
						rl.role = append(rl.role, b.st[ro[i]])
						member[a] = nil
					}
				}
				rels = append(rels, rl)
			}
		}
	})
	fmt.Fprintln(os.Stderr, "relations", len(rels), "member ways", len(member))
	// pass 2: nodes of the box, then ways
	ids := make([]int64, 0, 40000000)
	pos := make([][2]int32, 0, 40000000)
	files := map[string]*bufio.Writer{}
	var fhs []*os.File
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
	put := func(k string, f feat) {
		j, e := json.Marshal(f)
		must(e)
		o := wr(k)
		o.Write(j)
		o.WriteByte('\n')
		cnt[k]++
	}
	sorted := false
	find := func(id int64) int {
		i := sort.Search(len(ids), func(i int) bool { return ids[i] >= id })
		if i < len(ids) && ids[i] == id {
			return i
		}
		return -1
	}
	blobs(in, func(b *block) {
		for _, g := range b.groups {
			r := &rd{b: g}
			for r.more() {
				t, w := r.tag()
				if t == 2 {
					q := &rd{b: r.bytes()}
					var di, la, lo, kv []int64
					for q.more() {
						t, w := q.tag()
						switch t {
						case 1:
							di = packed(q.bytes(), true)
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
					for i := range di {
						a += di[i]
						y += la[i]
						x += lo[i]
						lat := float64(b.latOff+b.gran*y) * 1e-9
						lon := float64(b.lonOff+b.gran*x) * 1e-9
						in := lon >= lon0 && lon <= lon1 && lat >= lat0 && lat <= lat1
						if in {
							ids = append(ids, a)
							pos = append(pos, [2]int32{int32(lon*1e7 + 0.5), int32(lat*1e7 + 0.5)})
						}
						var tags map[string]string
						for j < len(kv) && kv[j] != 0 {
							if in {
								if tags == nil {
									tags = map[string]string{}
								}
								tags[b.st[kv[j]]] = b.st[kv[j+1]]
							}
							j += 2
						}
						j++
						if tags != nil {
							v := tags["railway"]
							if v == "station" || v == "halt" || v == "stop" || v == "tram_stop" || v == "subway_entrance" || v == "buffer_stop" || tags["public_transport"] == "station" || tags["public_transport"] == "stop_position" && tags["bus"] != "yes" {
								put("node", feat{Id: a, K: pick(tags, ""), P: []float64{lon, lat}})
							} else if tags["historic"] != "" || tags["amenity"] == "place_of_worship" || tags["entrance"] != "" && tags["entrance"] != "yes" {
								put("poi", feat{Id: a, K: pick(tags, ""), P: []float64{lon, lat}})
							}
						}
					}
				} else if t == 3 {
					if !sorted {
						sorted = true
						if !sort.SliceIsSorted(ids, func(i, j int) bool { return ids[i] < ids[j] }) {
							panic("nodes not sorted")
						}
						fmt.Fprintln(os.Stderr, "nodes in the box", len(ids))
					}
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
					_, isM := member[id]
					if len(ks) == 0 && !isM {
						continue
					}
					tags := make(map[string]string, len(ks))
					for i := range ks {
						tags[b.st[ks[i]]] = b.st[vs[i]]
					}
					k := kinds(tags, false)
					if len(k) == 0 && !isM {
						continue
					}
					refs := packed(rb, true)
					for i := 1; i < len(refs); i++ {
						refs[i] += refs[i-1]
					}
					if len(refs) == 0 || find(refs[0]) < 0 && find(refs[len(refs)/2]) < 0 && find(refs[len(refs)-1]) < 0 {
						continue
					}
					p := make([]float64, 0, len(refs)*2)
					for _, x := range refs {
						i := find(x)
						if i >= 0 {
							p = append(p, float64(pos[i][0])/1e7, float64(pos[i][1])/1e7)
						}
					}
					if isM {
						member[id] = p
					}
					for _, kk := range k {
						f := feat{Id: id, K: pick(tags, kk), P: p}
						if kk == "platform" || kk == "rail" {
							f.N = refs
						}
						put(kk, f)
					}
				} else {
					r.skip(w)
				}
			}
		}
	})
	for _, r := range rels {
		f := feat{Id: r.id, T: "r"}
		n := 0
		for i, m := range r.mem {
			if p := member[m]; len(p) >= 4 {
				f.R = append(f.R, part{r.role[i], p})
				n++
			}
		}
		if n == 0 {
			continue
		}
		for _, k := range r.kinds {
			f.K = pick(r.tags, k)
			put(k, f)
		}
	}
	for _, w := range files {
		must(w.Flush())
	}
	for _, f := range fhs {
		f.Close()
	}
	fmt.Fprintln(os.Stderr, cnt)
}
