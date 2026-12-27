export function krText(text: string, language: string): string
export function romanWord(s: string): string
export function placeText(place: string, lang: string): string
export function placeShort(place: string, lang: string): string
export const KIND_NAMES: Record<string, readonly [string, string]>
export const ROOM_NAMES: Record<string, [string, string]>
export function kindName(kind: string, lang: string): string
export function needsTranslation(text: string, lang: string): boolean
export function cardWords(row: { title?: unknown; kind?: string; attrs?: Record<string, unknown> }): string[]
