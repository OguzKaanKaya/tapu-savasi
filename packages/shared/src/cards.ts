// Klasik Monopoly Şans ve Kasa kartları, bizim tahtaya uyarlanmış hâliyle.
// Klasik karşılıklar: Illinois → Bursa, St. Charles → Çorum, Reading Garı → Haydarpaşa Garı,
// Boardwalk → İstanbul.

export type CardEffect =
  | { k: 'collect'; amount: number }
  | { k: 'pay'; amount: number }
  /** İleri git (Başlangıç'tan geçersen maaş alırsın). */
  | { k: 'advance'; to: number }
  | { k: 'back'; steps: number }
  | { k: 'jail' }
  | { k: 'jailcard' }
  | { k: 'nearest'; what: 'station' | 'utility' }
  | { k: 'repairs'; house: number; hotel: number }
  /** Her oyuncuya öde. */
  | { k: 'payEach'; amount: number }
  /** Her oyuncudan al. */
  | { k: 'collectEach'; amount: number }
  // ---- grup kartları ----
  /** Paranın yüzdesini bankaya öde. */
  | { k: 'payPct'; pct: number }
  /** İleri git (adım). */
  | { k: 'forward'; steps: number }
  /** En zengin (diğer) oyuncunun bulunduğu kareye ilerle. */
  | { k: 'gotoRichest' }
  /** Bir tur bekle. */
  | { k: 'skipTurn' }
  /** Seçtiğin bir oyuncuyla yer değiştir. */
  | { k: 'swap' }
  /** En zengin (diğer) oyuncudan al. */
  | { k: 'takeFromRichest'; amount: number }
  /** En fakir (diğer) oyuncuya öde. */
  | { k: 'payPoorest'; amount: number }
  /** Seçtiğin bir arsaya bedava ev. */
  | { k: 'freeHouse' }
  /** Sahip olunan arsa başına para al. */
  | { k: 'perProperty'; amount: number };

export interface Card {
  text: string;
  effect: CardEffect;
  /** Grup kartı (lobide "Grup kartları" açıksa desteye girer). */
  group?: boolean;
}

export type DeckName = 'chance' | 'chest';

export const CHANCE_CARDS: Card[] = [
  { text: 'Başlangıç’a ilerle. 200 al.', effect: { k: 'advance', to: 0 } },
  { text: 'Bursa’ya ilerle. Başlangıç’tan geçersen 200 al.', effect: { k: 'advance', to: 24 } },
  { text: 'Çorum’a ilerle. Başlangıç’tan geçersen 200 al.', effect: { k: 'advance', to: 11 } },
  { text: 'En yakın şirkete ilerle. Sahipsizse alabilirsin. Sahibi varsa attığın zarın 10 katını öde.', effect: { k: 'nearest', what: 'utility' } },
  { text: 'En yakın istasyona ilerle. Sahipsizse alabilirsin. Sahibi varsa normal kiranın 2 katını öde.', effect: { k: 'nearest', what: 'station' } },
  { text: 'En yakın istasyona ilerle. Sahipsizse alabilirsin. Sahibi varsa normal kiranın 2 katını öde.', effect: { k: 'nearest', what: 'station' } },
  { text: 'Banka sana 50 temettü ödüyor.', effect: { k: 'collect', amount: 50 } },
  { text: 'Hapisten Çık kartı. İstediğin zaman kullan ya da sakla.', effect: { k: 'jailcard' } },
  { text: '3 kare geri git.', effect: { k: 'back', steps: 3 } },
  { text: 'Doğrudan hapse git. Başlangıç’tan geçme, 200 alma.', effect: { k: 'jail' } },
  { text: 'Binalarını onar: her ev için 25, her otel için 100 öde.', effect: { k: 'repairs', house: 25, hotel: 100 } },
  { text: 'Hız cezası: 15 öde.', effect: { k: 'pay', amount: 15 } },
  { text: 'Haydarpaşa Garı’na yolculuk yap. Başlangıç’tan geçersen 200 al.', effect: { k: 'advance', to: 5 } },
  { text: 'İstanbul’a ilerle.', effect: { k: 'advance', to: 39 } },
  { text: 'Başkan seçildin. Her oyuncuya 50 öde.', effect: { k: 'payEach', amount: 50 } },
  { text: 'Bulmaca yarışmasını kazandın. 100 al.', effect: { k: 'collect', amount: 100 } },
  // grup kartları
  { group: true, text: 'Otobüsü kaçırdın, yürüyorsun. 5 kare geri git.', effect: { k: 'back', steps: 5 } },
  { group: true, text: 'Taksiye bindin, trafik yok. 7 kare ileri git.', effect: { k: 'forward', steps: 7 } },
  { group: true, text: 'Arkadaşın arabasıyla gezmeye çıktınız. En zengin oyuncunun bulunduğu kareye git.', effect: { k: 'gotoRichest' } },
  { group: true, text: 'Sınav haftası, eve kapandın. Bir tur bekle.', effect: { k: 'skipTurn' } },
  { group: true, text: 'Kopya çekerken yakalandın, öğretmen ayırdı. Seçtiğin bir oyuncuyla yer değiştir.', effect: { k: 'swap' } },
  { group: true, text: 'Ortak hesaptan para çektin. En zengin oyuncudan 100 al.', effect: { k: 'takeFromRichest', amount: 100 } },
  { group: true, text: 'Gruba yeni üye katıldı, yemeği sen ısmarlıyorsun. En fakir oyuncuya 100 öde.', effect: { k: 'payPoorest', amount: 100 } },
];

export const CHEST_CARDS: Card[] = [
  { text: 'Başlangıç’a ilerle. 200 al.', effect: { k: 'advance', to: 0 } },
  { text: 'Banka hatası senin lehine. 200 al.', effect: { k: 'collect', amount: 200 } },
  { text: 'Doktor ücreti: 50 öde.', effect: { k: 'pay', amount: 50 } },
  { text: 'Hisse senedi sattın. 50 al.', effect: { k: 'collect', amount: 50 } },
  { text: 'Hapisten Çık kartı. İstediğin zaman kullan ya da sakla.', effect: { k: 'jailcard' } },
  { text: 'Doğrudan hapse git. Başlangıç’tan geçme, 200 alma.', effect: { k: 'jail' } },
  { text: 'Tatil fonu vadesi doldu. 100 al.', effect: { k: 'collect', amount: 100 } },
  { text: 'Gelir vergisi iadesi. 20 al.', effect: { k: 'collect', amount: 20 } },
  { text: 'Doğum günün! Her oyuncudan 10 al.', effect: { k: 'collectEach', amount: 10 } },
  { text: 'Hayat sigortası vadesi doldu. 100 al.', effect: { k: 'collect', amount: 100 } },
  { text: 'Hastane masrafı: 100 öde.', effect: { k: 'pay', amount: 100 } },
  { text: 'Okul harcı: 50 öde.', effect: { k: 'pay', amount: 50 } },
  { text: 'Danışmanlık ücreti aldın. 25 al.', effect: { k: 'collect', amount: 25 } },
  { text: 'Sokak onarımı: her ev için 40, her otel için 115 öde.', effect: { k: 'repairs', house: 40, hotel: 115 } },
  { text: 'Güzellik yarışmasında ikinci oldun. 10 al.', effect: { k: 'collect', amount: 10 } },
  { text: 'Miras kaldı. 100 al.', effect: { k: 'collect', amount: 100 } },
  // grup kartları
  { group: true, text: 'Kantinde borcunu unutan arkadaşın sonunda ödedi. 50 al.', effect: { k: 'collect', amount: 50 } },
  { group: true, text: 'Yemek siparişinde hesabı sen ödedin, kimse geri vermedi. 100 öde.', effect: { k: 'pay', amount: 100 } },
  { group: true, text: 'Kripto aldın, düştü. Paranın %10’unu kaybet.', effect: { k: 'payPct', pct: 10 } },
  { group: true, text: 'Eski telefonunu sattın. 90 al.', effect: { k: 'collect', amount: 90 } },
  { group: true, text: 'Belediye yolunu yaptı, arsanın değeri arttı. Seçtiğin bir arsaya bedava ev yap.', effect: { k: 'freeHouse' } },
  { group: true, text: 'Deprem sigortası çıktı. Sahip olduğun her arsa için 15 al.', effect: { k: 'perProperty', amount: 15 } },
];

export const CARDS: Record<DeckName, Card[]> = { chance: CHANCE_CARDS, chest: CHEST_CARDS };

/** Fisher–Yates ile karışık sıra. */
export function shuffledDeck(name: DeckName, rng: () => number, groupCards = false): number[] {
  const order = CARDS[name].map((c, i) => (c.group && !groupCards ? -1 : i)).filter((i) => i >= 0);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}
