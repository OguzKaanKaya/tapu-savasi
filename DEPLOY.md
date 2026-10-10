# Yayına alma rehberi

Amaç: arkadaşlarınla her an telefondan açabileceğin tek bir link. Oyun tek bir sunucu süreci olarak çalışır (Node), tahtayı da aynı adresten sunar. Odalar `DATA_DIR` klasörüne JSON olarak kaydedilir, sunucu yeniden başlarsa oyun kaldığı yerden devam eder.

Önemli kurallar:

- Sunucuyu **tek kopya** çalıştır (ölçekleme yapma). Oyun durumu o sürecin belleğinde tutulur.
- Kalıcı disk bağlamazsan (ücretsiz planlar) yeniden başlatmada oyunlar silinir.
- Odaya giren herkes linki bilen biridir; hesap sistemi yok.

## Ortak ilk adım: kodu GitHub'a koy

1. github.com'da hesap aç, **Private** (gizli) yeni bir repo oluştur, adı `monopoly` olsun.
2. Zip'i bir klasöre aç, o klasörde:

```bash
git init
git add .
git commit -m "ilk sürüm"
git branch -M main
git remote add origin https://github.com/KULLANICI_ADIN/monopoly.git
git push -u origin main
```

## Yol A: Render (en kolay, ücretsiz plan ile başla)

1. render.com'da GitHub ile kayıt ol.
2. **New → Blueprint** seç, `monopoly` reposunu bağla. Repo içindeki `render.yaml` her şeyi ayarlar (Docker, ücretsiz plan, sağlık kontrolü).
3. Yayınlanınca `https://monopoly-xxxx.onrender.com` gibi bir link verir. Bu linki arkadaşlarına at.

Ücretsiz planın davranışı:

- 15 dakika hiç trafik gelmezse sunucu uyur. Oyun sürerken hamleler trafik sayılır, uyumaz.
- Uyuyan sunucuyu **linke girmek uyandırır**, ilk açılış yaklaşık 1 dakika sürer (yükleniyor sayfası görürsün, bekle).
- Sunucu uyuyunca ya da yeniden başlayınca açık oyunlar silinir (kalıcı disk yok). Yani oyunu yarıda bırakıp ertesi güne devam etmek için uygun değil.
- İleride bunu istersen `render-paid.yaml` içeriğini `render.yaml` yap, push et: Starter plan (ayda ~7$), uyumaz ve diski kalıcıdır.

## Yol B: Fly.io (ucuz, ayda ~2-4$, biraz teknik)

1. fly.io'da hesap aç, `flyctl` programını kur (fly.io/docs/flyctl/install), `fly auth login`.
2. `fly.toml` içindeki `app` adını benzersiz bir şeyle değiştir.
3. Proje klasöründe:

```bash
fly launch --no-deploy --copy-config
fly volumes create monopoly_data --size 1 --region fra
fly deploy
```

4. Link: `https://uygulama-adin.fly.dev`

## Yol C: Kendi bilgisayarın (ücretsiz, sadece deneme için)

Bilgisayar açık ve internete bağlı olmalı.

```bash
npm install
npm run build
npm start                          # http://localhost:3000
cloudflared tunnel --url http://localhost:3000   # internete açan geçici link verir
```

(Cloudflare'in `cloudflared` programı kurulu olmalı.) Bilgisayar kapanınca link ölür.

## Oyun linki nasıl kullanılır

Linki aç, adını yaz, **Oda kur**. Oda kodunu ya da `?oda=KOD` linkini arkadaşlarına gönder. Telefondan ana ekrana ekleyebilirsin. Sayfayı yenilersen ya da telefon kilitlenirse aynı oyuncu olarak geri döner.

## Yedekleme ve güncelleme

- Güncelleme: kodu değiştirip `git push` yap, Render/Fly yeni sürümü kendisi yayınlar. Disk korunur, oyunlar devam eder (sadece kısa bir kesinti olur).
- 14 gün hareketsiz kalan odalar otomatik silinir.

## Sonra yapılacaklar (unutma)

- Oyuncu bağlantıyı koparıp dönmezse ne olacağı: bir süre sonra otomatik iflas mı, oda sahibi mi atsın? (Şu an oyun o oyuncuyu bekler.)
