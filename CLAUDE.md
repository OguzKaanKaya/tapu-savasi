# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Türkiye illeri temalı, web üstünden linkle oynanan Monopoly (arkadaşlarla telefon + PC, tek link). Oyun kuralları saf fonksiyonlar olarak `@monopoly/shared` içinde; sunucu otoriter, istemci sadece komut gönderir. Kullanıcıya dönük metinler ve kod yorumları Türkçedir — yeni yazarken aynı dili kullan.

## Çalışma kuralları (önemli)

- Arayüz değişikliklerinde **ekran görüntüsü alma, Playwright çalıştırma, sunucu başlatma**. Sadece kodu düzenle ve değişikliği 2-3 cümleyle özetle. Kontrolü kullanıcı tarayıcıda (localhost:5173) yapar.
- Testleri (`npm test`, `npm run typecheck`) sadece istenirse çalıştır. Kural/motor değişikliklerinde (shared, server) yine çalıştır.
- Bir seferde sadece istenen işi yap, istenmeyen yerleri değiştirme. Kısa ve net cevap ver.

## Komutlar

- `npm install` — tüm workspace'leri kurar
- `npm run dev:server` — http://localhost:3000 (tsx watch)
- `npm run dev:client` — http://localhost:5173 (Vite, `--host` ile LAN'da erişilir)
- `npm run build && npm start` — client'ı derler, sunucu `packages/client/dist`'i aynı porttan servis eder (prod/deploy modu). Başka port için `PORT=3111 npm start`
- `npm test` — tüm vitest testleri (`packages/**/tests/**/*.test.ts`, şu an 102 test)
- Tek test: `npx vitest run packages/server/tests/game.test.ts` ya da filtre için `-t "pattern"`
- `npm run typecheck` — üç paketin ayrı ayrı `tsc` kontrolü
- `npm run sim -- 100` — 100 bot oyunu simüle eder (`packages/shared/scripts/simulate.ts`)

## Mimari

Monorepo, npm workspaces (`packages/*`). Üç paket:

- **`@monopoly/shared`** — kural motoru. **Saf, deterministik, bağımlılıksız TypeScript.** Dışa açılan şey tek bir `applyAction(state, action) => { ok, state } | { ok: false, error }` fonksiyonudur (`rules/engine.ts`). Zar ve rastgelelik parametre olarak girer — bu yüzden testler ve simülasyon deterministiktir. `types.ts` içinde tüm oyun durumu, `cards.ts` kart desteleri, `board.ts` 40 kare, `pawns.ts` piyonlar.
- **`@monopoly/server`** — Express + Socket.IO. Her oda bellekte bir `Room` (`rooms.ts`); oyun değişiklikleri `applyAction` ile uygulanır, sonra `game:state` broadcast edilir. Zar atışı sunucudadır (`crypto.randomInt`, `actions.ts` → `rollFor`). Üç adet sunucu zamanlayıcısı var ve `app.ts` içindeki `syncAuctionTimer` / `syncTurnTimer` / `syncBankruptTimer` fonksiyonlarıyla her değişiklikte yeniden senkronlanır. Odalar `DATA_DIR` klasörüne JSON olarak kaydedilir (`persistence.ts`); açılışta geri yüklenir.
- **`@monopoly/client`** — React + Vite. Üç ekran (`screens/Home`, `Lobby`, `GameScreen`); durum tek bir `useConnection` hook'uyla gelir. `components/` içinde tahta, hamle paneli, takas, günlük vb. parçalar var. Oynanabilir komutlar sadece soket üstünden gönderilir — istemci kural motorunu çalıştırmaz, sadece gelen `GameState`'i çizer.

### Önemli kontratlar

- **Oyuncu kimliği soket değil token'dandır.** Tarayıcıdaki localStorage token'ı sha256'lanıp ilk 16 hex alınır (`idFromToken`). Yenilenince aynı oyuncu olarak dönülür. Yeni özellik eklerken `socket.id` ile oyuncuyu eşlemeye kalkma.
- **Zar istemciden gelmez.** İstemciden gelen `clientActionSchema` (`server/src/actions.ts`) `roll` / `jail-roll` / `start-roll` için zar içermez; sunucu `rollFor(doublesCount)` ile ekler. Ev kuralı: üst üste bir çiftten sonra çift gelme olasılığı %20, ikiden sonra %30 (`DOUBLE_CHANCE`).
- **Kart destesinin sırası gizlidir.** `publicGame` istemciye `decks: { chance: [], chest: [] }` gönderir; motor sırayı sunucuda tutar.
- **Sunucuya özel action türleri** (`skip-turn`, `auto-play`, `auto-bankrupt`, `kick`, `auction-end`) `clientActionSchema`'da yoktur; bunları sadece `app.ts` içindeki zamanlayıcılar üretir. Süre dolunca `auto-play`: zar atılır, piyon ilerler, boş arsa alınmaz, kira ödenir; para yetmezse önce ipotek, sonra ev satışı, olmazsa iflas.
- **`version` ve `rollSeq`.** Her değişiklikte `state.version` artar; her zar atışında `rollSeq`. Client animasyonları ve `useGameEffects` bu artışlara bakar. Elle artırma.
- **Hareket kaydı.** Motor `state.moves` (`walk` / `back` / `jump`) ve `moveSeq` tutar. Client piyonu bu kayıtlara göre kare kare yürütür; piyon asla ışınlanmamalı. Yeni bir yer değiştirme eklersen `recordMove` çağır.
- **Faz adları `GameState.phase`.** Sıralı akış: `start-roll` → `roll` → (`decision` | `auction` | `jail` | `debt` | `choose`) → `end-turn`. İstemcideki hamle paneli ve sunucudaki `syncTurnTimer` bu listeye göre karar verir.
- **Borç modeli.** Kira/vergi anında ödenir; para yetmezse `cash` eksiye düşer, faz `debt` olur. Oyuncu ipotek/satış/takas ile 0'ın üstüne çıkınca borç kapanır; satacak şey kalmazsa `syncBankruptTimer` 2.5 sn sonra `auto-bankrupt` uygular.
- **Takas.** `state.trades[]` içinde aynı anda birden çok teklif durur (kabul / reddet / revize / geri çek). Kira yerine takas yok.

## Arayüz ve tahta (client)

- **Tahta:** `components/Board.tsx` (kareler, piyon katmanı, 3B zar, orta panel), `components/BoardIcons.tsx` (SVG simgeler), `components/Buildings.tsx` (ev/otel SVG), `components/Pawn.tsx` (10 piyon). Stiller `styles.css`; en sondaki "Richup tarzı tahta" bölümü (`.rb` ile başlayanlar) ve "3B zar" bölümü güncel olanlardır, üstteki eski `.sq` kuralları onlarla ezilir.
- **Izgara:** 11×11, köşeler 1.7 birim, kenar kareleri 1 birim (toplam 12.4). Piyonlar `.token-layer` içinde **yüzde koordinatla** konumlanır (`gridPos` / `track` / `centerOf`). Tahta yerleşimini değiştirirsen bu hesabı da güncelle, yoksa piyonlar kaymış görünür.
- **Ölçü birimi `cqw`.** `.board` bir container; yazı/boyutlar tahta genişliğine göre (`cqw`) ölçeklenir. Telefonda (390px) okunur kalması için küçük yazılarda `max(..., 6px)` gibi alt sınır kullan.
- **Yön kuralları:** Üst sıradaki yazılar düz okunur, sol/sağ sıradakiler kenara göre döner, alt sıra düz.
- **Animasyon bağları:** `motion.ts` (`markBusy`) piyon/zar bitene kadar para animasyonunu bekletir. Zar ~1.1 sn (`DICE_MS`), sonra piyon yürür. `AnimatedCash` tüm para değişimlerinde +/- rozetini ~1.8 sn gösterir.
- **Metin kuralı:** Arayüz metinleri çok kısa olmalı, fazla açıklama yapma. İsim eki için `src/tr.ts` yardımcıları var (`fromName` Kaan'dan, `toName` Mert'e, `atName` Kaan'da).
- **Tasarım yönü:** Koyu tema, Richup tarzı yuvarlak kareler. Sonraki aşama glassmorphism (yarı saydam cam kareler, backdrop-filter blur, bulanık arka plan).

## İş akışı notları

- Kural değişikliği → önce `@monopoly/shared` içinde action/engine, sonra testler (`packages/shared/tests/engine.test.ts`), gerekiyorsa client UI. `npm test` + `npm run sim -- 100` ile doğrula.
- Arsa adı/fiyat değiştirmek: tek yer `packages/shared/src/board.ts` içindeki `BOARD`. Fiyat değişimi test değerlerini bozabilir.
- Yeni istemci action'ı: hem `clientActionSchema` (zod, `server/src/actions.ts`) hem `toEngineAction` dönüşümü hem de `types.ts` içindeki `Action` birliği güncellenmeli.
- Yayın: `DEPLOY.md`. GitHub'a push edince Render otomatik deploy eder. Tek süreç olarak çalıştır; Render ücretsiz planında disk geçicidir ve servis uyur, yani yeniden başlatmada odalar kaybolabilir (kalıcı kayıt için ücretli plan + disk, `render-paid.yaml`).