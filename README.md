# Reklamsız

Telefon reklamlarındaki koşu-ateş oyunu; bu sefer gerçekten oynanıyor. Reklam yok, sunucu yok, takip yok. Bir kez açtıktan sonra internetsiz çalışır.

- **Oyna:** birlik kendiliğinden ilerler ve ateş eder, sen sağa-sola sürüklersin. Kapılardan geç (`+12`, `×2`, `−5`, `÷2`), sandıkları kır, dalgaları ve boss'ları geç.
- **Sonsuz bölüm:** her bölüm bir "dünya tohumu" ile bölüm numarasından üretilir. Aynı tohum her cihazda aynı bölümleri verir.
- **Temalar:** Asker ve Fantastik. Tema sadece görünüşü ve sesi değiştirir.

## Telefona kurmak

1. iPhone'da oyunun adresini **Safari** ile aç (Mac'te Ayarlar → *QR kodu göster* ile adresi telefona okutabilirsin).
2. Paylaş → **Ana Ekrana Ekle**.
3. Ana ekrandaki simgeden aç. Tam ekran çalışır ve artık internet gerekmez.

Mac'te aynı adresi tarayıcıda aç; fare, ok tuşları ya da `A`/`D` ile oynanır.

İlerleme cihazda saklanır. Başka cihaza taşımak için Ayarlar → *Kodu kopyala*, diğer cihazda *Koddan yükle*.

## Geliştirme

```bash
npm install
npm run dev      # geliştirme sunucusu
npm test         # üretici, adalet ve kayıt testleri
npm run build    # dist/ klasörüne üretim derlemesi
```

`main` dalına gelen her değişiklik GitHub Actions ile GitHub Pages'e yayınlanır (`.github/workflows/deploy.yml`). Depo ayarlarında Pages kaynağı **GitHub Actions** olmalı.

## Nasıl çalışıyor

| Klasör | İş |
|---|---|
| `src/core` | Tohumlu rastgelelik, kayıt ve aktarım kodu |
| `src/gen` | Bölüm üretici ve adalet ayarlayıcı |
| `src/sim` | Oyun simülasyonu ve bot (çizimden bağımsız) |
| `src/render` | Sahte perspektifli çizim, kodla çizilen sprite'lar, efektler |
| `src/themes` | Tema paketleri |
| `src/audio` | Web Audio ile sentezlenen ses ve müzik |

### Bölüm üretimi

`bölüm = f(tohum, bölüm no)`. Rastgelelik sadece bütçenin *nasıl* harcanacağını seçer; bütçenin kendisi bir eğriyi izler:

- Her bölümün bir ordu büyüme planı vardır; kapı değerleri bu plana göre seçilir.
- Her dalga, iyi oynayan birinin o noktadaki ordusuna göre boyutlanır.
- Her 5. bölüm boss'tur, boss'tan sonraki bölüm daha yumuşaktır.
- Yeni mekanikler kademeli açılır: eksi kapılar ve sandıklar (2), koşucular (3), çarpanlar (4), variller ve güç kapıları (6), savunma bölgeleri (7), iri düşmanlar (8), büyüyen kapılar (11), hareketli kapılar (14), bombacılar (16).

### Adalet ayarı

Üretilen bölüm önce bir bota oynatılır (`src/gen/tune.ts`). Düşman canı şu iki koşul sağlanana kadar ölçeklenir:

1. İyi kapıları seçen bot, kısılmış ateş gücüyle bile bölümü geçer.
2. Kötü kapıları seçen bot geçemez (4. bölümden itibaren).

Kısma oranı bölüm ilerledikçe azalır; zorluk buradan gelir. Simülasyon sabit adımlıdır ve cihazdan cihaza değişebilen matematik fonksiyonlarını kullanmaz, bu yüzden sonuç her yerde aynıdır.

### Yeni tema eklemek

`src/themes/soldier.ts` dosyasını kopyala, renkleri, isimleri ve seçenekleri değiştir, `src/themes/index.ts` içindeki listeye ekle. Oyun mantığı soyut rolleri bilir (birlik, düşman türü, silah kademesi, sandık, varil, biyom); tema bunlara görünüş ve ses verir. Görseller dosya değil, `src/render/sprites.ts` içinde koddan çizilir.

### Üretimi değiştirirken

Üreticiye dokunan her değişiklik mevcut tohumların bölümlerini değiştirir. `tests/level.test.ts` içindeki parmak izi testi bunu yakalar; değişiklik bilinçliyse `GEN_VERSION` değerini artır ve parmak izini güncelle.
