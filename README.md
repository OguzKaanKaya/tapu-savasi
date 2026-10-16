# Monopoly (web)

Arkadaşlarınla telefon ve bilgisayardan linkle oynayacağın Türkiye illeri temalı Monopoly. Plan dokümanındaki mimariyi izler: sunucu otoriterdir, kural motoru `shared` paketindeki saf fonksiyonlardır.

## Durum

- Aşama 0 (iskelet): tamam. Oda kur, linkle katıl, sohbet, yenileyince aynı oyuncu olarak geri dönme.
- Oyun komutları sunucuya bağlı: oda sahibi oyunu başlatır, zarı sunucu atar, açık artırma geri sayımı sunucuda işler.
- Tahta arayüzü: 11x11 tahta, piyonlar, ev/otel, ipotek durumu, arsa detayı ve yönetimi, telefon ve bilgisayar düzeni.
- Aşama 1 (kural çekirdeği): tamam, testli. Sıra belirleme, zar, hareket, çift ve üçüncü çift, hapis, satın alma, açık artırma (ayar), kira, istasyon ve şirket, vergi, ev/otel (dengeli, arsa başına tur başına 1 ev), ipotek, borç ve iflas.
- Şans/Kasa kartları: tamam (klasik 16+16, bizim tahtaya uyarlı, desteler sunucuda gizli).
- Takas ve kapitülasyon: tamam (para, arsa, Hapisten Çık kartı, kapitülasyon; kira her zaman borç olarak açılır, parası yetse bile kira yerine takas teklif edilebilir).
- Kendi arsanı açık artırmaya çıkarma: tamam (arsa detayından, kendi turunda).
- İflas: oyuncu isteyince çalışır (ödenebiliyorsa borç ödenir + arsalar sahipsiz, ödenemiyorsa her şey alacaklıya). Doğum günü kartı çoklu borç açar.
- Gönüllü iflas: borç yokken de her an (açık artırma hariç), uyarılı, her şey bankaya.
- Kalıcı kayıt: tamam (odalar `DATA_DIR` klasörüne kaydedilir). Yayına alma: `DEPLOY.md`.
- Ana menüye dön (geri tuşu dahil), davet linki, son odaya dön.
- Arayüz: koyu tema, masaüstünde üç sütun (solda paylaşım + sohbet/günlük sekmeleri, ortada tahta ve hamle paneli, sağda oyuncular, takaslar, mülklerim), telefonda alt alta.
- Ev kuralı zar: bir çiftten sonra çift gelme olasılığı %20, iki çiftten sonra %30 (sunucu atar, `rollFor`).
- Günlük: borçlarda kime ödendiği yazar; takas satırları tıklanınca takasın ayrıntısı açılır.
- Takas penceresi: renkli arsa kartları, kapitülasyon seçicisi, özet. Evler/otel tahtada simgeyle gösterilir.
- Lobi: 10 piyon (şapka, uçak, araba, gemi, roket, taç, kedi, şemsiye, kupa, elmas), herkes farklı seçer; ayarları oda sahibi belirler; herkes "Hazırım" deyince oyun kendiliğinden başlar. Oyun bitince oda sahibi herkesi lobiye döndürür.
- Grup kartları (lobide açılıp kapanır, varsayılan açık): Şans'a 7, Kasa'ya 6 ek kart; yeni mekanikler: yüzde ödeme, ileri git, en zengine git, tur bekle, yer değiştir (seçim), en zenginden al, en fakire öde, bedava ev (seçim), arsa başına para. Kartlar `packages/shared/src/cards.ts` içinde.
- Sıra süresi: her tur 2.5 dk (`TURN_SECONDS`), açık artırmada durur; süre dolunca sıra geçer (borçta parası yetiyorsa otomatik öder).
- Oyun sonu özeti: varlık grafiği (üzerine gelince değerler), ödüller, oyuncu istatistikleri; odanın skor tablosu (lobide ve özette).
- Borç: kira/vergi anında ödenir; para yetmezse eksiye düşer, ev sat/ipotek/takasla 0'ın üstüne çıkınca borç kendiliğinden kapanır; satacak bir şey kalmazsa 2.5 sn sonra otomatik iflas (iflas ekranıyla). Kira yerine takas kaldırıldı.
- Takas: aynı anda birden çok teklif, turlar boyunca durur; gelen teklif açılır (kabul / reddet / revize et / kapat).
- Animasyon: piyonlar tahta üstünde serbest katmanda; yürüyerek ya da (hapis, yer değiştirme) uçarak gider; para değişimleri +/- rozetle akarak değişir.
- Cila: piyonlar kare kare yürür, zar animasyonu, sesler (kapatılabilir), sıra sana gelince titreşim, kazanan ekranı ve sıralama, lobide oyun ayarları (başlangıç parası, maaş, hapis cezası, açık artırma süresi). Üst sıradaki arsa adları düz okunur.
- Tahta: Richup tarzı yuvarlak kareler, grup rengi rozet, fiyat hapı, özel kareler ve köşeler için SVG simgeler.
- Zar: iki 3B zar takla atarak düşer (sıra belirlemede de); piyon zar durunca yürür.
- Süre dolunca otomatik oynama: zar atılır, piyon ilerler, boş arsa alınmaz, kira ödenir; para yetmezse önce ipotek, sonra ev satışı, olmazsa iflas.
- Kopan oyuncu: sırası gelince 60 sn geri sayım (DISCONNECT_SECONDS), süre bitince sıra geçer. Oda sahibi oyuncu atabilir (oyunda iflas kuralıyla elenir).

## Çalıştırma

```bash
npm install
npm run dev:server   # http://localhost:3000
npm run dev:client   # http://localhost:5173 (telefondan aynı Wi-Fi'da bilgisayarın IP'siyle aç)
```

Tek servis olarak çalıştırmak için:

```bash
npm run build && npm start   # sunucu, derlenmiş istemciyi de sunar
```

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm test` | Kural motoru testleri, rastgele simülasyon, sunucu entegrasyon testi |
| `npm run typecheck` | Üç paketin tip kontrolü |
| `npm run sim -- 100` | 100 bot oyunu simüle eder |

## Yapı

```text
packages/shared   kural motoru (types, board, rules/engine, rules/rent) + testler + simülasyon
packages/server   Express + Socket.IO (oda, sohbet, oyun komutları, açık artırma zamanlayıcısı)
packages/client   React + Vite (ana ekran, lobi, tahta, hamle paneli)
```

## Arsa adlarını değiştirmek

Tüm kare adları ve fiyatlar `packages/shared/src/board.ts` içindeki `BOARD` listesindedir. Sadece `name` alanlarını değiştirmen yeterli; arayüz ve kural motoru otomatik güncellenir. Fiyat ve kira değerlerini değiştirirsen `npm test` ile kontrol et.

## Notlar

- Motor zarı parametre olarak alır, bu yüzden testler deterministiktir. Gerçek oyunda zarı sunucu atar (`crypto.randomInt`); istemci zar gönderemez.
- Oyuncu kimliği tarayıcıdaki token'dan türetilir, soket kimliğinden değil.
- İflas eden oyuncunun ev/otelleri iade edilmeden bankaya döner (kural dokümanında belirtilmemişti, değiştirmek kolay: `declareBankruptcy`).
- Arsa adları Türkiye illeridir, fiyat yapısı klasik Monopoly'dir.
