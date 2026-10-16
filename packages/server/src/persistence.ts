import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Room } from './rooms';

/** Diske yazılan oda: zamanlayıcılar ve bağlantı durumu hariç. */
export interface SavedRoom {
  code: string;
  players: Room['players'];
  chat: Room['chat'];
  game: Room['game'];
  settings?: Room['settings'];
  scores?: Room['scores'];
  gameNo?: number;
  recordedGameNo?: number;
  savedAt: number;
}

const MAX_AGE_MS = 14 * 24 * 3600 * 1000;
const DEBOUNCE_MS = 300;

/** Odaları JSON dosyası olarak saklar (oda başına bir dosya, atomik yazım). */
export class Persistence {
  private pending = new Map<string, Room>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true });
  }

  private file(code: string) {
    return path.join(this.dir, `${code}.json`);
  }

  /** Değişikliği kısa bir gecikmeyle diske yazar. */
  save(room: Room) {
    this.pending.set(room.code, room);
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), DEBOUNCE_MS);
    this.timer.unref?.();
  }

  /** Bekleyen her şeyi hemen yazar (kapanırken de çağrılır). */
  flush() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    mkdirSync(this.dir, { recursive: true });
    for (const room of this.pending.values()) {
      const data: SavedRoom = {
        code: room.code,
        players: room.players,
        chat: room.chat,
        game: room.game,
        settings: room.settings,
        scores: room.scores,
        gameNo: room.gameNo,
        recordedGameNo: room.recordedGameNo,
        savedAt: Date.now(),
      };
      const tmp = `${this.file(room.code)}.tmp`;
      try {
        writeFileSync(tmp, JSON.stringify(data));
        renameSync(tmp, this.file(room.code));
      } catch (e) {
        console.error('Oda kaydedilemedi', room.code, e);
      }
    }
    this.pending.clear();
  }

  remove(code: string) {
    this.pending.delete(code);
    rmSync(this.file(code), { force: true });
  }

  /** Kayıtlı odaları okur; 14 günden eski ya da bozuk olanları siler. */
  loadAll(): SavedRoom[] {
    const out: SavedRoom[] = [];
    if (!existsSync(this.dir)) return out;
    for (const f of readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      const full = path.join(this.dir, f);
      try {
        const data = JSON.parse(readFileSync(full, 'utf8')) as SavedRoom;
        if (Date.now() - data.savedAt > MAX_AGE_MS) rmSync(full, { force: true });
        else out.push(data);
      } catch {
        console.error('Bozuk oda dosyası atlandı', f);
      }
    }
    return out;
  }

  /** Eski odaları temizler. */
  prune(activeCodes: Set<string>, lastActivity: (code: string) => number) {
    for (const code of activeCodes) {
      if (Date.now() - lastActivity(code) > MAX_AGE_MS) this.remove(code);
    }
  }
}
