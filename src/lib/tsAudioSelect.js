/**
 * MPEG-2 Transport Stream (TS) PMT audio/video selector & multi-packet compactor.
 *
 * Hls.js's built-in tsdemuxer parses PMT sections inside a single 188-byte packet
 * without reassembling PSI sections spanning multiple packets (>183 bytes, e.g.
 * multi-language titles with 15-35 audio tracks). Reassembling those PMTs and
 * compacting them into a single PMT packet (keeping the primary video PID + the
 * selected audio PID, null-padding continuation packets to PID 0x1fff) allows
 * both Hls.js and native Safari players to decode them cleanly while honoring
 * the user's selected audio language.
 */

export const ISO639_LANG_MAP = {
  en: 'eng', ost: 'eng', original: 'eng',
  hi: 'hin', ta: 'tam', te: 'tel', ml: 'mal', kn: 'kan',
  bn: 'ben', mr: 'mar', pa: 'pan', gu: 'guj',
  ja: 'jpn', ko: 'kor', es: 'spa', fr: 'fra', de: 'deu',
  it: 'ita', pt: 'por', ru: 'rus', zh: 'zho', ar: 'ara', tr: 'tur',
  th: 'tha', vi: 'vie', id: 'ind', ms: 'may', uk: 'ukr', pl: 'pol',
  nl: 'dut', sv: 'swe', no: 'nor', da: 'dan', fi: 'fin', cs: 'cze',
  ro: 'rum', hu: 'hun', el: 'gre', he: 'heb', iw: 'heb',
}

const VIDEO_STREAM_TYPES = new Set([0x01, 0x02, 0x1b, 0x24])
const AUDIO_STREAM_TYPES = new Set([0x03, 0x04, 0x0f, 0x11, 0x81, 0x87])

// PNG IEND chunk signature: 4-byte length (0) + "IEND" + CRC (AE 42 60 82)
const PNG_IEND_SEQ = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]

function matchesBytesAt(u8, idx, seq) {
  if (idx < 0 || idx + seq.length > u8.length) return false
  for (let i = 0; i < seq.length; i++) {
    if (u8[idx + i] !== seq[i]) return false
  }
  return true
}

/**
 * Strips leading/trailing fake image wrappers (e.g. 1x1 PNG header + IDAT CRC / IEND footer)
 * used by CDNs like planetaryodyssey so Hls.js receives 188-byte aligned MPEG-TS packets.
 *
 * @param {Uint8Array} u8
 * @returns {{ data: Uint8Array, unwrapped: boolean }}
 */
export function unwrapFakeImageTs(u8) {
  if (!u8 || u8.length < 188 * 3) return { data: u8, unwrapped: false }

  let start = 0
  if (u8[0] !== 0x47) {
    const scanLimit = Math.min(u8.length - 188 * 3, 512)
    let found = -1
    for (let i = 1; i <= scanLimit; i++) {
      if (u8[i] === 0x47 && u8[i + 188] === 0x47 && u8[i + 376] === 0x47) {
        found = i
        break
      }
    }
    if (found < 0) return { data: u8, unwrapped: false }
    start = found
  }

  let end = u8.length
  // Strip PNG 4-byte IDAT CRC + 12-byte IEND chunk when present at tail
  if (matchesBytesAt(u8, end - 12, PNG_IEND_SEQ)) {
    end -= 16
  }

  const tsLen = Math.floor((end - start) / 188) * 188
  if (tsLen < 188) return { data: u8, unwrapped: false }

  const alignedEnd = start + tsLen
  if (start === 0 && alignedEnd === u8.length) {
    return { data: u8, unwrapped: false }
  }
  return { data: u8.subarray(start, alignedEnd), unwrapped: true }
}

const CRC32_TABLE = new Int32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i << 24
  for (let j = 0; j < 8; j++) {
    c = (c & 0x80000000) !== 0 ? ((c << 1) ^ 0x04c11db7) : (c << 1)
  }
  CRC32_TABLE[i] = c
}

export function mpegTsCrc32(data, start, len) {
  let crc = -1
  const end = start + len
  for (let i = start; i < end; i++) {
    const index = ((crc >>> 24) ^ data[i]) & 0xff
    crc = (crc << 8) ^ CRC32_TABLE[index]
  }
  return crc >>> 0
}

function getPayloadOffset(u8, pktStart, isPusi) {
  const afc = (u8[pktStart + 3] >> 4) & 3
  if (afc === 0 || afc === 2) return -1 // no payload
  let off = pktStart + 4
  if (afc === 3) {
    if (off >= pktStart + 188) return -1
    off += 1 + u8[off]
  }
  if (off >= pktStart + 188) return -1
  if (isPusi) {
    off += 1 + u8[off] // skip PSI pointer_field + pointer bytes
    if (off >= pktStart + 188) return -1
  }
  return off
}

function findPmtPid(u8) {
  const limit = Math.min(u8.length - 188, 188 * 80)
  for (let i = 0; i <= limit; i += 188) {
    if (u8[i] !== 0x47) continue
    const pid = ((u8[i + 1] & 0x1f) << 8) | u8[i + 2]
    if (pid !== 0 || (u8[i + 1] & 0x40) === 0) continue
    const off = getPayloadOffset(u8, i, true)
    if (off < 0 || off + 12 > i + 188 || u8[off] !== 0x00) continue
    const secLen = ((u8[off + 1] & 0x0f) << 8) | u8[off + 2]
    let pOff = off + 8
    const pEnd = Math.min(off + 3 + secLen - 4, i + 188)
    while (pOff + 4 <= pEnd) {
      const progNum = (u8[pOff] << 8) | u8[pOff + 1]
      const progPid = ((u8[pOff + 2] & 0x1f) << 8) | u8[pOff + 3]
      if (progNum !== 0) return progPid
      pOff += 4
    }
  }
  return 4096
}

function parseElementaryStreams(sec, esStart, esEnd) {
  const streams = []
  let pos = esStart
  let audioIdx = 0
  while (pos + 5 <= esEnd) {
    const type = sec[pos]
    const pid = ((sec[pos + 1] & 0x1f) << 8) | sec[pos + 2]
    const esInfoLen = ((sec[pos + 3] & 0x0f) << 8) | sec[pos + 4]
    const totalLen = 5 + esInfoLen
    if (pos + totalLen > esEnd) break

    let lang = ''
    let d = pos + 5
    const dEnd = pos + totalLen
    while (d + 2 <= dEnd) {
      const tag = sec[d]
      const len = sec[d + 1]
      if (tag === 0x0a && len >= 3 && d + 5 <= dEnd) {
        lang = String.fromCharCode(sec[d + 2], sec[d + 3], sec[d + 4]).toLowerCase()
        break
      }
      d += 2 + len
    }
    const isAudio = AUDIO_STREAM_TYPES.has(type)
    const isVideo = VIDEO_STREAM_TYPES.has(type)
    streams.push({
      offset: pos,
      type,
      pid,
      lang,
      isAudio,
      isVideo,
      audioIdx: isAudio ? audioIdx++ : -1,
      bytes: sec.slice(pos, pos + totalLen),
    })
    pos += totalLen
  }
  return streams
}

function pickAudioStream(audioStreams, tLang, t3, numIndex) {
  if (audioStreams.length === 0) return null
  let target = null
  if (tLang) {
    target = audioStreams.find(
      (a) => a.lang === tLang || a.lang === t3 || (tLang === 'en' && a.lang.startsWith('en')) || (t3 && a.lang.startsWith(t3.slice(0, 2)))
    )
  }
  if (!target && typeof numIndex === 'number' && !Number.isNaN(numIndex) && numIndex >= 0 && numIndex < audioStreams.length) {
    target = audioStreams[numIndex]
  }
  if (!target && tLang && tLang !== 'en') {
    target = audioStreams.find((a) => a.lang === 'eng' || a.lang.startsWith('en'))
  }
  return target || audioStreams[0]
}

/**
 * Selects a target audio track in-place inside an MPEG-2 TS buffer and compacts
 * multi-packet PMTs into a single 188-byte TS packet so Hls.js can demux them.
 *
 * @param {Uint8Array} u8
 * @param {string} targetLang
 * @param {number|string|null} targetIndex
 * @param {{ selectAudio?: boolean, compactMultiPacket?: boolean }} [opts]
 * @returns {boolean} true if any PMT was rewritten
 */
export function selectAudioTrackInTs(u8, targetLang = '', targetIndex = null, opts = {}) {
  if (!u8 || u8.length < 188 * 2 || u8[0] !== 0x47) return false
  const { selectAudio = true, compactMultiPacket = true } = opts
  const tLang = String(targetLang || '').toLowerCase().trim()
  const t3 = tLang ? (ISO639_LANG_MAP[tLang] || tLang).slice(0, 3) : ''
  const numIndex = targetIndex != null && targetIndex !== '' && !Number.isNaN(Number(targetIndex)) ? Number(targetIndex) : null

  const pmtPid = findPmtPid(u8)
  let modified = false
  let i = 0

  while (i <= u8.length - 188) {
    if (u8[i] !== 0x47) {
      i += 1
      continue
    }
    const pid = ((u8[i + 1] & 0x1f) << 8) | u8[i + 2]
    const isPusi = (u8[i + 1] & 0x40) !== 0
    if (pid !== pmtPid || !isPusi) {
      i += 188
      continue
    }

    const secStartInPkt = getPayloadOffset(u8, i, true)
    if (secStartInPkt < 0 || secStartInPkt + 12 > i + 188 || u8[secStartInPkt] !== 0x02) {
      i += 188
      continue
    }

    const secLen = ((u8[secStartInPkt + 1] & 0x0f) << 8) | u8[secStartInPkt + 2]
    const totalNeeded = 3 + secLen
    const fitsSinglePacket = secStartInPkt + totalNeeded <= i + 188

    if (fitsSinglePacket) {
      if (!selectAudio) {
        i += 188
        continue
      }
      const progInfoLen = ((u8[secStartInPkt + 10] & 0x0f) << 8) | u8[secStartInPkt + 11]
      const esStart = secStartInPkt + 12 + progInfoLen
      const esEnd = secStartInPkt + 3 + secLen - 4
      if (esStart < esEnd && esEnd <= i + 188) {
        const streams = parseElementaryStreams(u8, esStart, esEnd)
        const audioStreams = streams.filter((s) => s.isAudio)
        const videoStreams = streams.filter((s) => s.isVideo)
        const pcrPid = ((u8[secStartInPkt + 8] & 0x1f) << 8) | u8[secStartInPkt + 9]

        let changed = false
        if (audioStreams.length > 1) {
          const targetAudio = pickAudioStream(audioStreams, tLang, t3, numIndex)
          if (targetAudio) {
            for (const a of audioStreams) {
              if (a !== targetAudio) {
                u8[a.offset] = 0x06 // mask non-target audio as private data
                changed = true
              }
            }
          }
        }
        if (videoStreams.length > 1) {
          const primaryVideo = videoStreams.find((v) => v.pid === pcrPid) || videoStreams[0]
          for (const v of videoStreams) {
            if (v !== primaryVideo) {
              u8[v.offset] = 0x06
              changed = true
            }
          }
        }
        if (changed) {
          const crc = mpegTsCrc32(u8, secStartInPkt, 3 + secLen - 4)
          const crcPos = secStartInPkt + 3 + secLen - 4
          u8[crcPos] = (crc >>> 24) & 0xff
          u8[crcPos + 1] = (crc >>> 16) & 0xff
          u8[crcPos + 2] = (crc >>> 8) & 0xff
          u8[crcPos + 3] = crc & 0xff
          modified = true
        }
      }
      i += 188
      continue
    }

    // Multi-packet PMT: reassemble across continuation packets for this pmtPid
    if (!compactMultiPacket) {
      i += 188
      continue
    }

    const pktIndices = [i]
    const rawSec = new Uint8Array(totalNeeded)
    const take0 = Math.min(totalNeeded, i + 188 - secStartInPkt)
    rawSec.set(u8.subarray(secStartInPkt, secStartInPkt + take0), 0)
    let copied = take0
    let j = i + 188

    while (copied < totalNeeded && j <= u8.length - 188) {
      if (u8[j] !== 0x47) break
      const pidJ = ((u8[j + 1] & 0x1f) << 8) | u8[j + 2]
      if (pidJ === pmtPid) {
        if ((u8[j + 1] & 0x40) !== 0) break // hit next PMT before finishing this one
        pktIndices.push(j)
        const offJ = getPayloadOffset(u8, j, false)
        if (offJ >= 0) {
          const takeJ = Math.min(totalNeeded - copied, j + 188 - offJ)
          rawSec.set(u8.subarray(offJ, offJ + takeJ), copied)
          copied += takeJ
        }
      }
      j += 188
    }

    if (copied === totalNeeded && pktIndices.length > 1) {
      const pcrPid = ((rawSec[8] & 0x1f) << 8) | rawSec[9]
      const progInfoLen = ((rawSec[10] & 0x0f) << 8) | rawSec[11]
      const esStart = 12 + progInfoLen
      const esEnd = 3 + secLen - 4
      if (esStart < esEnd) {
        const streams = parseElementaryStreams(rawSec, esStart, esEnd)
        const videoStreams = streams.filter((s) => s.isVideo)
        const audioStreams = streams.filter((s) => s.isAudio)
        const metaStreams = streams.filter((s) => !s.isVideo && !s.isAudio && s.type === 0x15) // keep ID3 if any

        const primaryVideo = videoStreams.find((v) => v.pid === pcrPid) || videoStreams[0] || null
        const targetAudio = pickAudioStream(audioStreams, tLang, t3, numIndex)

        const kept = [primaryVideo, targetAudio].filter(Boolean)
        const maxSectionBytes = i + 188 - secStartInPkt
        let esBytesLen = kept.reduce((sum, s) => sum + s.bytes.length, 0)
        for (const m of metaStreams) {
          if (12 + progInfoLen + esBytesLen + m.bytes.length + 4 <= maxSectionBytes) {
            kept.push(m)
            esBytesLen += m.bytes.length
          }
        }

        const compactLen = 12 + progInfoLen + esBytesLen + 4
        if (kept.length > 0 && compactLen <= maxSectionBytes) {
          const newSecLen = compactLen - 3
          const compact = new Uint8Array(compactLen)
          compact.set(rawSec.subarray(0, 12 + progInfoLen), 0)
          compact[1] = (rawSec[1] & 0xf0) | ((newSecLen >> 8) & 0x0f)
          compact[2] = newSecLen & 0xff

          let wp = 12 + progInfoLen
          for (const k of kept) {
            compact.set(k.bytes, wp)
            wp += k.bytes.length
          }
          const crc = mpegTsCrc32(compact, 0, wp)
          compact[wp] = (crc >>> 24) & 0xff
          compact[wp + 1] = (crc >>> 16) & 0xff
          compact[wp + 2] = (crc >>> 8) & 0xff
          compact[wp + 3] = crc & 0xff

          u8.set(compact, secStartInPkt)
          u8.fill(0xff, secStartInPkt + compact.length, i + 188)

          // Turn continuation PMT packets into MPEG-TS NULL packets (PID 0x1fff)
          for (let p = 1; p < pktIndices.length; p++) {
            const kp = pktIndices[p]
            u8[kp] = 0x47
            u8[kp + 1] = 0x1f
            u8[kp + 2] = 0xff
            u8[kp + 3] = 0x10
            u8.fill(0xff, kp + 4, kp + 188)
          }
          modified = true
        }
      }
      i = pktIndices[pktIndices.length - 1] + 188
      continue
    }

    i += 188
  }

  return modified
}
