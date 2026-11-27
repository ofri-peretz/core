import { Readable, Writable } from 'node:stream'

import { afterEach, describe, expect, it, vi } from 'vitest'

const getHeapSnapshot = vi.hoisted(() => vi.fn())
const createWriteStream = vi.hoisted(() => vi.fn())

vi.mock('node:v8', () => ({
  default: { getHeapSnapshot },
  getHeapSnapshot,
}))
vi.mock('node:fs', () => ({
  default: { createWriteStream },
  createWriteStream,
}))
vi.mock('~/constants/path.constant', () => ({ TEMP_DIR: '/tmp/mx-test' }))

import { createHeapSnapshot, registerForMemoryDump } from '~/dump'

function failingSnapshot(error: Error) {
  return new Readable({
    read() {
      this.destroy(error)
    },
  })
}

function sink() {
  return new Writable({
    write(_chunk, _encoding, callback) {
      callback()
    },
  })
}

describe('heap snapshot dump', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    getHeapSnapshot.mockReset()
    createWriteStream.mockReset()
    process.removeAllListeners('SIGUSR2')
  })

  it('resolves once the snapshot is written', async () => {
    getHeapSnapshot.mockReturnValue(Readable.from(['{}']))
    createWriteStream.mockReturnValue(sink())
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})

    await expect(createHeapSnapshot()).resolves.toBeUndefined()
    expect(info).toHaveBeenCalledWith(
      'Heap snapshot saved to',
      expect.stringContaining('/tmp/mx-test/HeapSnapshot-'),
    )
  })

  it('rejects when the snapshot stream fails', async () => {
    getHeapSnapshot.mockReturnValue(failingSnapshot(new Error('snapshot boom')))
    createWriteStream.mockReturnValue(sink())

    await expect(createHeapSnapshot()).rejects.toThrow('snapshot boom')
  })

  it('logs a failed snapshot on SIGUSR2 instead of losing the error', async () => {
    const error = new Error('disk full')
    getHeapSnapshot.mockReturnValue(failingSnapshot(error))
    createWriteStream.mockReturnValue(sink())
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const logged = new Promise<unknown[]>((resolve) => {
      vi.spyOn(console, 'error').mockImplementation((...args) => resolve(args))
    })

    registerForMemoryDump()
    process.emit('SIGUSR2')

    expect(await logged).toEqual(['Failed to create heap snapshot', error])
  })
})
