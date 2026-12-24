export async function validateScreenshot(f: File) {
  const png = f.type === 'image/png'
  if ((!png && f.type !== 'image/jpeg') || !f.size || f.size > 4194304) {
    throw Error()
  }
  const bytes = new Uint8Array(await f.slice(0, 32).arrayBuffer())
  const header = png ? [137, 80, 78, 71, 13, 10, 26, 10] : [255, 216, 255]
  if (!header.every((v, i) => bytes[i] === v)) throw Error()
  if (png && bytes.length >= 24) {
    const data = new DataView(bytes.buffer)
    if (data.getUint32(16) * data.getUint32(20) > 8_000_000) throw Error()
  }
  const image = new Image()
  const url = URL.createObjectURL(f)
  try {
    image.src = url
    await image.decode()
    if (!image.naturalWidth || image.naturalWidth * image.naturalHeight > 8_000_000) throw Error()
  } finally {
    URL.revokeObjectURL(url)
  }
}
