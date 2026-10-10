import { io } from 'socket.io-client';

/** Sunucuyla aynı adresten bağlanır (geliştirmede Vite proxy'si yönlendirir). */
export const socket = io({ autoConnect: false });

const TOKEN_KEY = 'monopoly:token';
const NAME_KEY = 'monopoly:name';

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Oyuncu kimliğini kanıtlayan token: yeniden bağlanmada aynı oyuncu olmanı sağlar. */
export function getToken(): string {
  try {
    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      token = randomToken();
      localStorage.setItem(TOKEN_KEY, token);
    }
    return token;
  } catch {
    return randomToken(); // depolama kapalıysa bu oturum için geçici token
  }
}

export function getSavedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* önemli değil */
  }
}
