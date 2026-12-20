import { clear, createStore, del, get, set, values } from 'idb-keyval'
import type { ReplayFile } from './files.ts'

export type Save = ReplayFile & { id: string; saved: number }

const worlds = createStore('openreign', 'worlds')

export async function listSaves(): Promise<Save[]> {
  const all = await values<Save>(worlds)
  return all.sort((a, b) => b.saved - a.saved)
}

export function putSave(save: Save): Promise<void> {
  return set(save.id, save, worlds)
}

export function getSave(id: string): Promise<Save | undefined> {
  return get<Save>(id, worlds)
}

export function deleteSave(id: string): Promise<void> {
  return del(id, worlds)
}

export function deleteAllSaves(): Promise<void> {
  return clear(worlds)
}
