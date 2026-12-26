// osmx: what OpenStreetMap has around a list of places that says what a roof is: buildings (roof, train_station, …),
// platforms, covered and bridged ways, railway lines with their level. One pass (nodes come first in the file).
// usage: go run . in.osm.pbf places.json out.ndjson [radius m]      places: [{ "lat":…, "lon":… }, …]
// (the reader of the file format is the one of the earlier tool fm/tools/osmb)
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
type place struct {
	Lat float64 `json:"lat"`
	Lon float64 `json:"lon"`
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
	if t["building"] != "" || t["building:part"] != "" {
		return "b"
	}
	if t["railway"] == "platform" || t["public_transport"] == "platform" {
		return "p"
	}
	if t["railway"] != "" {
		return "r"
	}
	if t["highway"] != "" && (t["covered"] != "" || t["bridge"] != "" || t["tunnel"] != "" || t["highway"] == "pedestrian" || t["arcade"] != "") {
		return "h"
	}
	if t["man_made"] == "bridge" || t["amenity"] == "shelter" || t["covered"] != "" {
		return "c"
	}
	return ""
}

var keep = map[string]bool{"building": true, "building:part": true, "building:levels": true, "building:min_level": true, "layer": true, "level": true, "name": true, "railway": true,
	"public_transport": true, "highway": true, "covered": true, "bridge": true, "tunnel": true, "man_made": true, "amenity": true, "shop": true, "height": true, "min_height": true,
	"roof:shape": true, "location": true, "area": true, "indoor": true, "shelter_type": true, "arcade": true, "service": true, "embankment": true, "cutting": true, "type": true, "station": true, "bridge:structure": true}

func slim(t map[string]string) map[string]string {
	o := map[string]string{}
	for k, v := range t {
		if keep[k] {
			o[k] = v
		}
	}
	return o
}

func main() {
	in, out := os.Args[1], os.Args[3]
	pb, e := os.ReadFile(os.Args[2])
	must(e)
	var places []place
	must(json.Unmarshal(pb, &places))
	rad := 420.0
	if len(os.Args) > 4 {
		v, e := strconv.ParseFloat(os.Args[4], 64)
		must(e)
		rad = v
	}
	dla, dlo := rad/110946, rad/90425
	grid := map[[2]int][]int{}
	const G = 0.01
	for i, p := range places {
		for y := int((p.Lat - dla) / G); y <= int((p.Lat+dla)/G); y++ {
			for x := int((p.Lon - dlo) / G); x <= int((p.Lon+dlo)/G); x++ {
				grid[[2]int{x, y}] = append(grid[[2]int{x, y}], i)
			}
		}
	}
	inside := func(lon, lat float64) bool {
		for _, i := range grid[[2]int{int(lon / G), int(lat / G)}] {
			p := places[i]
			if lon >= p.Lon-dlo && lon <= p.Lon+dlo && lat >= p.Lat-dla && lat <= p.Lat+dla {
				return true
			}
		}
		return false
	}
	posd := map[int64][2]float64{}
	of, e := os.Create(out)
	must(e)
	w0 := bufio.NewWriterSize(of, 1<<20)
	en := json.NewEncoder(w0)
	en.SetEscapeHTML(false)
	geo := map[int64][][2]float64{}
	nw, nr := 0, 0
	blobs(in, func(b *block) {
		for _, g := range b.groups {
			r := &rd{b: g}
			for r.more() {
				t, w := r.tag()
				switch t {
				case 2:
					q := &rd{b: r.bytes()}
					var ids, la, lo []int64
					for q.more() {
						t, w := q.tag()
						switch t {
						case 1:
							ids = packed(q.bytes(), true)
						case 8:
							la = packed(q.bytes(), true)
						case 9:
							lo = packed(q.bytes(), true)
						default:
							q.skip(w)
						}
					}
					var a, y, x int64
					for i := range ids {
						a += ids[i]
						y += la[i]
						x += lo[i]
						lat := float64(b.latOff+b.gran*y) * 1e-9
						lon := float64(b.lonOff+b.gran*x) * 1e-9
						if lon > 138.9 && lon < 140.0 && lat > 35.4 && lat < 36.0 && inside(lon, lat) {
							posd[a] = [2]float64{lon, lat}
						}
					}
				case 3:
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
					refs := packed(rb, true)
					for i := 1; i < len(refs); i++ {
						refs[i] += refs[i-1]
					}
					hit := false
					for _, x := range refs {
						if _, ok := posd[x]; ok {
							hit = true
							break
						}
					}
					if !hit {
						continue
					}
					ll := make([][2]float64, 0, len(refs))
					for _, x := range refs {
						if p, ok := posd[x]; ok {
							ll = append(ll, p)
						}
					}
					tags := make(map[string]string, len(ks))
					for i := range ks {
						tags[b.st[ks[i]]] = b.st[vs[i]]
					}
					k := kindOf(tags)
					if k == "" && len(ks) > 0 {
						continue
					}
					geo[id] = ll
					if k != "" {
						nw++
						en.Encode(map[string]any{"k": k, "t": "w", "id": id, "tags": slim(tags), "ll": ll, "closed": len(refs) > 2 && refs[0] == refs[len(refs)-1]})
					}
				case 4:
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
					k := kindOf(tags)
					if k != "b" && k != "p" {
						continue
					}
					var a int64
					var rings []map[string]any
					for i := range mi {
						a += mi[i]
						if ty[i] == 1 {
							if l, ok := geo[a]; ok {
								rings = append(rings, map[string]any{"role": b.st[ro[i]], "ll": l})
							}
						}
					}
					if len(rings) > 0 {
						nr++
						en.Encode(map[string]any{"k": k, "t": "r", "id": id, "tags": slim(tags), "rings": rings})
					}
				default:
					r.skip(w)
				}
			}
		}
	})
	must(w0.Flush())
	of.Close()
	fmt.Fprintln(os.Stderr, "nodes", len(posd), "ways", nw, "rels", nr)
}
