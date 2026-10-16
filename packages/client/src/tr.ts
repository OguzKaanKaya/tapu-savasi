/** Türkçe ek yardımcıları: isimlere kesme işaretiyle hal eki. */
const BACK = 'aıouAIOU';
const VOWELS = 'aeıioöuüAEIİOÖUÜ';
const HARD = 'fstkçşhpFSTKÇŞHP';

function lastVowelBack(word: string): boolean {
  for (let i = word.length - 1; i >= 0; i--) {
    const c = word[i]!;
    if (VOWELS.includes(c)) return BACK.includes(c);
  }
  return false;
}

/** Kaan → Kaan'dan, Mert → Mert'ten, Ayşe → Ayşe'den */
export function fromName(name: string): string {
  const last = name.trim().slice(-1);
  const d = HARD.includes(last) ? 't' : 'd';
  return `${name}'${d}${lastVowelBack(name) ? 'an' : 'en'}`;
}

/** Mert → Mert'e, Kaan → Kaan'a, Ayşe → Ayşe'ye */
export function toName(name: string): string {
  const last = name.trim().slice(-1);
  const y = VOWELS.includes(last) ? 'y' : '';
  return `${name}'${y}${lastVowelBack(name) ? 'a' : 'e'}`;
}

/** Kaan → Kaan'da, Mert → Mert'te, Ayşe → Ayşe'de */
export function atName(name: string): string {
  const last = name.trim().slice(-1);
  const d = HARD.includes(last) ? 't' : 'd';
  return `${name}'${d}${lastVowelBack(name) ? 'a' : 'e'}`;
}
