export async function captureExcluding() {
  return {
    imageBytes: '',
    displayId: 0,
    originX: 0,
    originY: 0,
    width: 0,
    height: 0,
    displayWidth: 0,
    displayHeight: 0,
  }
}

export async function captureRegion() {
  return captureExcluding()
}

export const apps = {
  async listInstalled() {
    return []
  },
}

export async function resolvePrepareCapture() {
  return {
    displayId: 0,
    originX: 0,
    originY: 0,
  }
}
