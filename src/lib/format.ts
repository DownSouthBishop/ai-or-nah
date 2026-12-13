const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

export const numberWord = (n: number) => WORDS[n] ?? String(n)

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${s}`
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const TYPE_NAME = { photo: 'Photo', voice: 'Voice', text: 'Text' } as const
