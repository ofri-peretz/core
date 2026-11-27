import fs from 'node:fs'
import { pipeline } from 'node:stream/promises'
import v8 from 'node:v8'

import { TEMP_DIR } from './constants/path.constant'

export async function createHeapSnapshot() {
  const snapshotStream = v8.getHeapSnapshot()
  const localeDate = new Date().toLocaleString()
  const fileName = `${TEMP_DIR}/HeapSnapshot-${localeDate}.heapsnapshot`
  const fileStream = fs.createWriteStream(fileName)
  await pipeline(snapshotStream, fileStream)
  console.info('Heap snapshot saved to', fileName)
}
export function registerForMemoryDump() {
  process.on('SIGUSR2', () => {
    console.info('SIGUSR2 received, creating heap snapshot...')
    createHeapSnapshot().catch((error) => {
      console.error('Failed to create heap snapshot', error)
    })
  })
}
