#!/usr/bin/env node
/**
 * Builds the globe's country map from a Natural Earth admin-0 GeoJSON file
 * (public domain, https://www.naturalearthdata.com):
 *
 *   public/globe/countries.png   equirectangular, 1024×512. Water is black.
 *                                Land pixels encode a country id:
 *                                id = R * 256 + G, with B = 255 as a land marker.
 *   public/globe/countries.json  [{ id, iso, name }], id = index + 1
 *
 * The globe reads the PNG with getImageData to tag every land dot with its
 * country, the technique described in https://stripe.com/blog/globe.
 *
 * Polygons are filled with an exact point-in-polygon test, not a canvas, so
 * borders never blend two ids into a third one.
 *
 * Usage:
 *   curl -sLO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
 *   node scripts/build-globe-map.mjs ne_110m_admin_0_countries.geojson
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const WIDTH = 1024;
const HEIGHT = 512;

const input = process.argv[2];
if (!input) {
  console.error('Usage: node scripts/build-globe-map.mjs <ne_110m_admin_0_countries.geojson>');
  process.exit(1);
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'globe');
const geo = JSON.parse(readFileSync(input, 'utf8'));

// ---------------------------------------------------------------- countries

const countries = [];
const shapes = []; // { id, rings: [[x, y], ...][], bbox }

for (const feature of geo.features) {
  const p = feature.properties;
  const iso = [p.ISO_A2_EH, p.ISO_A2].find((code) => code && code !== '-99') ?? null;
  const id = countries.length + 1;
  countries.push({ id, iso, name: p.NAME });

  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  for (const polygon of polygons) {
    // Project to pixel space; keep holes as extra rings (even-odd fill).
    const rings = polygon.map((ring) => ring.map(([lon, lat]) => [((lon + 180) / 360) * WIDTH, ((90 - lat) / 180) * HEIGHT]));
    const xs = rings[0].map((pt) => pt[0]);
    const ys = rings[0].map((pt) => pt[1]);
    shapes.push({ id, rings, bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
  }
}

if (countries.length > 65_535) throw new Error('Too many countries for 16-bit ids');

// ---------------------------------------------------------------- rasterize

function inside(x, y, rings) {
  let hit = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}

const pixels = new Uint8Array(WIDTH * HEIGHT * 3); // RGB, black = water
for (const shape of shapes) {
  const [minX, minY, maxX, maxY] = shape.bbox;
  for (let py = Math.max(0, Math.floor(minY)); py <= Math.min(HEIGHT - 1, Math.ceil(maxY)); py++) {
    for (let px = Math.max(0, Math.floor(minX)); px <= Math.min(WIDTH - 1, Math.ceil(maxX)); px++) {
      if (!inside(px + 0.5, py + 0.5, shape.rings)) continue;
      const o = (py * WIDTH + px) * 3;
      pixels[o] = shape.id >> 8;
      pixels[o + 1] = shape.id & 255;
      pixels[o + 2] = 255;
    }
  }
}

// ---------------------------------------------------------------- PNG encode

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const header = Buffer.alloc(13);
header.writeUInt32BE(WIDTH, 0);
header.writeUInt32BE(HEIGHT, 4);
header[8] = 8; // bit depth
header[9] = 2; // truecolor RGB
const raw = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT);
for (let y = 0; y < HEIGHT; y++) {
  raw[y * (WIDTH * 3 + 1)] = 0; // filter: none
  Buffer.from(pixels.buffer, y * WIDTH * 3, WIDTH * 3).copy(raw, y * (WIDTH * 3 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'countries.png'), png);
writeFileSync(join(outDir, 'countries.json'), JSON.stringify(countries));
console.log(`Wrote ${countries.length} countries, ${(png.length / 1024).toFixed(1)} KB PNG to ${outDir}`);
