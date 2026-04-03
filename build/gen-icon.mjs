/**
 * gen-icon.mjs — generates resources/icon.ico
 * Writes a 256px PNG then uses png-to-ico default export to produce the ICO.
 */
import { deflateSync } from 'zlib'
import { writeFileSync, unlinkSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dir = dirname(fileURLToPath(import.meta.url))
const root  = join(__dir, '..')

// ─── CRC32 ───────────────────────────────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    t[i] = c
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const lenBuf  = Buffer.alloc(4);  lenBuf.writeUInt32BE(data.length)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf  = Buffer.alloc(4);  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])))
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

// ─── Build 256×256 RGBA PNG buffer ───────────────────────────────────────────
function makePNG256() {
  const w = 256, h = 256
  const raw = Buffer.alloc(h * (1 + w * 4), 0)

  const cx = w / 2, cy = h / 2
  const outerR = w * 0.46
  const ringW  = w * 0.055
  const boxM   = w * 0.24
  const boxBW  = w * 0.04
  const dotR   = w * 0.08
  const pinW   = Math.ceil(w * 0.018)
  const pinLen = w * 0.07

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const base = y * (1 + w * 4) + 1 + x * 4
      const dx = x - cx, dy = y - cy
      const dist = Math.sqrt(dx * dx + dy * dy)

      let [r, g, b, a] = [0, 0, 0, 0]

      if (dist > outerR) {
        ;[r, g, b, a] = [0, 0, 0, 0]
      } else if (dist >= outerR - ringW) {
        ;[r, g, b, a] = [0, 184, 118, 255]
      } else {
        ;[r, g, b, a] = [13, 13, 13, 255]

        // CPU box outline
        if (x >= boxM && x <= w - boxM && y >= boxM && y <= h - boxM) {
          const onEdge = x < boxM + boxBW || x > w - boxM - boxBW ||
                         y < boxM + boxBW || y > h - boxM - boxBW
          if (onEdge) ;[r, g, b, a] = [0, 184, 118, 255]
        }

        // Pins at 33%, 50%, 67%
        for (const frac of [0.33, 0.5, 0.67]) {
          const px = Math.round(w * frac)
          if (Math.abs(x - px) <= pinW) {
            if (y >= boxM - pinLen && y < boxM) ;[r, g, b, a] = [0, 184, 118, 220]
            if (y > h - boxM && y <= h - boxM + pinLen) ;[r, g, b, a] = [0, 184, 118, 220]
          }
          const py = Math.round(h * frac)
          if (Math.abs(y - py) <= pinW) {
            if (x >= boxM - pinLen && x < boxM) ;[r, g, b, a] = [0, 184, 118, 220]
            if (x > w - boxM && x <= w - boxM + pinLen) ;[r, g, b, a] = [0, 184, 118, 220]
          }
        }

        // Center glow dot
        if (dist <= dotR) {
          const t = 1 - dist / dotR
          r = Math.round(0 * t + 13 * (1 - t))
          g = Math.round(224 * t + 13 * (1 - t))
          b = Math.round(112 * t + 13 * (1 - t))
          a = 255
        }
      }

      raw[base] = r; raw[base+1] = g; raw[base+2] = b; raw[base+3] = a
    }
  }

  const sig  = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8; ihdr[9] = 6  // 8-bit RGBA

  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))])
}

// ─── Main ─────────────────────────────────────────────────────────────────────
import pngToIco from 'png-to-ico'
const tmpPng = join(root, 'resources', '_icon_tmp.png')

try {
  const png = makePNG256()
  writeFileSync(tmpPng, png)
  console.log('✓ 256px PNG rendered')

  const ico = await pngToIco(tmpPng)
  writeFileSync(join(root, 'resources', 'icon.ico'), ico)
  console.log('✓ resources/icon.ico written (16, 32, 48, 256px)')
} finally {
  try { unlinkSync(tmpPng) } catch { /* ok */ }
}
