const INNER_EXT_TO_SYSTEM = {
  nes: 'nes',
  sfc: 'snes',
  smc: 'snes',
  gba: 'gba',
  gb: 'gb',
  gbc: 'gb',
  md: 'segaMD',
  gen: 'segaMD',
  smd: 'segaMD',
  z64: 'n64',
  n64: 'n64',
  v64: 'n64',
  iso: 'psx',
  chd: 'psx',
  pbp: 'psx',
}

export async function inspectRomFile(file) {
  const ext = file.name.split('.').pop()?.toLowerCase() || ''

  if (ext !== 'zip') {
    return {
      system: INNER_EXT_TO_SYSTEM[ext] || 'arcade',
      warning:
        ext === '7z' || ext === 'rar'
          ? 'Usa formato .zip estándar (7z/rar no están soportados en núcleos arcade web).'
          : '',
      entries: [file.name],
    }
  }

  try {
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
    const isZip = head[0] === 0x50 && head[1] === 0x4b
    const is7z = head[0] === 0x37 && head[1] === 0x7a
    const isRar = head[0] === 0x52 && head[1] === 0x61

    if (!isZip) {
      return {
        system: 'arcade',
        warning: is7z
          ? 'Este archivo es un .7z renombrado a .zip (FBNeo no soporta 7z).'
          : isRar
            ? 'Este archivo es un .rar renombrado a .zip.'
            : 'El archivo .zip parece inválido o corrupto.',
        entries: [],
      }
    }

    const tailSize = Math.min(file.size, 65557)
    const tailBuf = await file.slice(file.size - tailSize, file.size).arrayBuffer()
    const tailView = new DataView(tailBuf)

    let eocdPos = -1
    for (let i = tailSize - 22; i >= 0; i--) {
      if (tailView.getUint32(i, true) === 0x06054b50) {
        eocdPos = i
        break
      }
    }

    if (eocdPos === -1) {
      return { system: 'arcade', warning: '', entries: [] }
    }

    const cdSize = tailView.getUint32(eocdPos + 12, true)
    const cdOffset = tailView.getUint32(eocdPos + 16, true)
    if (cdOffset === 0xffffffff || cdOffset + cdSize > file.size) {
      return { system: 'arcade', warning: '', entries: [] }
    }

    const cdBuf = await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer()
    const cdView = new DataView(cdBuf)
    const decoder = new TextDecoder()
    const entries = []

    let pos = 0
    while (pos + 46 <= cdBuf.byteLength) {
      if (cdView.getUint32(pos, true) !== 0x02014b50) break
      const nameLen = cdView.getUint16(pos + 28, true)
      const extraLen = cdView.getUint16(pos + 30, true)
      const commentLen = cdView.getUint16(pos + 32, true)
      const name = decoder.decode(new Uint8Array(cdBuf, pos + 46, nameLen))
      if (!name.endsWith('/') && !name.startsWith('__MACOSX/')) {
        entries.push(name)
      }
      pos += 46 + nameLen + extraLen + commentLen
    }

    for (const entry of entries) {
      const innerExt = entry.split('.').pop()?.toLowerCase() || ''
      if (INNER_EXT_TO_SYSTEM[innerExt]) {
        return {
          system: INNER_EXT_TO_SYSTEM[innerExt],
          warning: '',
          entries,
        }
      }
    }

    const hasSubfolder = entries.length > 0 && entries.every((e) => e.includes('/'))
    return {
      system: 'arcade',
      warning: hasSubfolder
        ? 'El .zip arcade contiene una carpeta interna: los archivos deben estar en la raíz del .zip.'
        : '',
      entries,
    }
  } catch {
    return { system: 'arcade', warning: '', entries: [] }
  }
}
