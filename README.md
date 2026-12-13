# Reklamsız

Telefon reklamlarındaki koşu-ateş oyunu; bu sefer gerçekten oynanıyor. Reklam yok, sunucu yok, takip yok. Bir kez açtıktan sonra internetsiz çalışır.

- **Oyna:** birlik kendiliğinden ateş eder, sen sağa-sola sürüklersin. Kapılardan geç (`+12`, `×2`, `−5`, `÷2`), sandıkları kır, dalgaları ve boss'ları geç.
- **İki mod:** *Saldırı*'da birlik yolda ilerler; *Savunma*'da barikatın arkasında durur, dalgalar ve kapılar ona gelir. İlerlemeleri ayrıdır; altın, madalya ve yükseltmeler ortaktır.
- **Sonsuz bölüm:** her bölüm bir "dünya tohumu", mod ve bölüm numarasından üretilir. Aynı tohum her cihazda aynı bölümleri verir.
- **Temalar:** Asker (zombi sürüsü) ve Fantastik (goblin ordusu). Tema düşmanları, arayüzü, yazı tiplerini ve sesi değiştirir; bölümler aynı kalır.

### Kurallar

- Silahların menzil sınırı yoktur: görünen her düşman vurulabilir.
- Düşmandan kaçılmaz. Öldürülmeyen düşman yaklaşınca birliğe yönelir ve mutlaka hasar verir.
- Hareketli kapılar tek parça kayar; iki seçenek her zaman yan yanadır.
- Sayı kapılarının hepsi mavidir: hangisinin iyi olduğunu renk değil, üstündeki sayı söyler.
- **Gizli kapı** (`?`, 7. bölümden itibaren): içinden ne çıkacağı geçince belli olur. Yarıdan biraz fazla ihtimalle yandaki kapının 1,6–2,1 katı kazandırır, yoksa ordunun %10–25'ini götürür.
- **Boss'lar** (her 5. bölüm) üç evrelidir. Yere kırmızı şerit düşünce o şeritten çıkmak gerekir; evre değişiminde korumalar gelir ve onlar ölene kadar boss kalkanlıdır.
- **Muhafız:** süreli bir ağır birim. Yanındayken hasarı önce o alır (birliğin %35'i kadar) ve birliğin dörtte biri kadar ateş gücü ekler; süresi dolunca gider.
  - *Kafesten çıkan* kendiliğinden gelir ve bölüm süresinin dörtte biri kadar kalır.
  - *Madalyayla alınan* bölümde bir kez, sağ alttaki butonla (ya da boşluk tuşuyla) çağrılır; yükseltme seviyesine göre bölümün 1/5'i, 1/4'ü ya da 1/3'ü kadar kalır.
- **Madalya** yalnızca boss'lardan gelir (ilk yeniş +1, üç yıldız +1). Madalyayla alınan yükseltmeler: çağrılabilir muhafız ve bir üst silahla başlamak.
- **Tehdit seviyesi** (mod başına): bölümü kayıpsız geçmek +2, en fazla %8 kayıpla geçmek +1, yenilgi −1. Her kademe düşman canını %4, altını %5, skoru %10 değiştirir; yani bilerek kötü oynamak yalnızca ödülü düşürür. Düşmanlar ayrıca hasar ve atış hızı yükseltmelerinin yarısı kadar güçlenir.
- **Skor:** geçilen her bölüm için, kalan askerin bölümün beklenen ordusuna oranı × bölüm × tehdit; temiz geçiş %25 fazlası. Bölüm başına en iyi skor saklanır.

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
npm run balance -- ALFA-1234 1 30 defense   # bir tohumun bölümlerini bota oynatıp döker
npm run career -- ALFA-1234 30              # tehdit kurallarıyla baştan sona oynatır (dört oyuncu tipi)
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
| `src/themes` | Tema paketleri (düşman türleri, renkler, yazı tipleri, isimler) |
| `src/audio` | Web Audio ile sentezlenen ses ve müzik |

### Bölüm üretimi

`bölüm = f(tohum, mod, bölüm no)`. Rastgelelik sadece bütçenin *nasıl* harcanacağını seçer; bütçenin kendisi bir eğriyi izler:

- Her bölümün bir ordu büyüme planı vardır; kapı değerleri bu plana göre seçilir.
- Her dalga, iyi oynayan birinin o noktadaki ordusuna göre boyutlanır.
- Her 5. bölüm boss'tur, boss'tan sonraki bölüm daha yumuşaktır.
- Savunmada her şey birliğin bant üzerindeki konumuna göre dizilir: bir sıra = bir kapı, bir dalga, bazen bir sandık ya da kafes. Son düşman ölünce bölüm biter.
- Yeni mekanikler kademeli açılır: eksi kapılar ve sandıklar (2), koşucular (3), çarpanlar (4), variller ve güç kapıları (6), gizli kapı (7), iri düşmanlar (8), kafesteki muhafız (9), büyüyen kapılar (11), hareketli kapılar (14), bombacılar (16).

### Adalet ayarı

Üretilen bölüm önce bir bota oynatılır (`src/gen/tune.ts`). Düşman canı şu iki koşul sağlanana kadar ölçeklenir:

1. İyi kapıları seçen bot tam ateş gücüyle bölümü geçer, ama yolda ordusunun belli bir payını kaybeder (1. bölümde en fazla %6, 17. bölümden sonra %22). Kayıpsız geçiş varsayılan değil, başarıdır.
2. Kötü kapıları seçen bot geçemez (4. bölümden itibaren).

Boss bölümlerinde yol ve boss ayrı ayrı ayarlanır: önce yol, sonra şeritlerden kaçan botun en fazla %12 daha kayıpla yenebildiği en yüksek boss canı. Bot kafesleri ve gizli kapıları görmezden gelir, ayar yükseltmesiz yapılır.

Kayıplar kademeli değil diktir: düşman %10 güçlenince az kayıplı bir bölüm kaybedilen bir bölüme dönebilir (asker hem can hem ateş gücü olduğu için). Bu yüzden oyuncuya göre ayar küçük adımlarla, tehdit seviyesiyle yapılır (`src/core/threat.ts`).

Kısma oranı bölüm ilerledikçe azalır; zorluk buradan gelir. Simülasyon sabit adımlıdır ve cihazdan cihaza değişebilen matematik fonksiyonlarını kullanmaz, bu yüzden sonuç her yerde aynıdır.

### Yeni tema eklemek

`src/themes/soldier.ts` dosyasını kopyala, renkleri, isimleri ve seçenekleri değiştir, `src/themes/index.ts` içindeki listeye ekle. Oyun mantığı soyut rolleri bilir (birlik, düşman türü, silah kademesi, sandık, varil, biyom); tema bunlara görünüş ve ses verir. Görseller dosya değil, `src/render/sprites.ts` içinde koddan çizilir; düşman gövdeleri (`goblin`, `zombie`, `hound`, `hulk`, `lord`) temadan seçilir. Yazı tipleri `@fontsource` paketlerinden gelir ve çevrimdışı kullanım için önbelleğe alınır.

### Üretimi değiştirirken

Üreticiye dokunan her değişiklik mevcut tohumların bölümlerini değiştirir. `tests/level.test.ts` içindeki parmak izi testi bunu yakalar; değişiklik bilinçliyse `GEN_VERSION` değerini artır ve parmak izini güncelle.
