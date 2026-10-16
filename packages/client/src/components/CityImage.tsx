import { useState } from 'react';
import { CITY_IMAGE_EXTS, cityImageName } from '../theme';

/** Şehir resmi için bulunan uzantının sırası; -1 = hiçbiri yok. Tekrar denenmez. */
const cityExt = new Map<string, number>();

type ImageDir = 'sehirler' | 'garlar' | 'idare';

/** Resim klasörü: arsalar için şehirler, istasyonlar için garlar, şirketler için idare. */
export function imageDirFor(kind: string): ImageDir | null {
  return kind === 'property' ? 'sehirler' : kind === 'station' ? 'garlar' : kind === 'utility' ? 'idare' : null;
}

/** Şehir/gar/idare resmi arka planı (tahta karesi ve arsa kartı). Sırayla uzantıları dener; yüklenene kadar görünmez, yoksa hiçbir şey çizmez. */
export function CityImage({ name, dir = 'sehirler' }: { name: string; dir?: ImageDir }) {
  // "Haydarpaşa Garı" -> "haydarpasa", "Elektrik İdaresi" -> "elektrik"
  const slug = `${dir}/${cityImageName(name.replace(/ (Garı|İdaresi)$/, ''))}`;
  const [ext, setExt] = useState(() => cityExt.get(slug) ?? 0);
  const [loaded, setLoaded] = useState(false);
  if (ext < 0 || ext >= CITY_IMAGE_EXTS.length) return null;
  return (
    <span className={`city${loaded ? ' loaded' : ''}`} aria-hidden="true">
      <img
        key={ext}
        src={`/${slug}.${CITY_IMAGE_EXTS[ext]}`}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={() => {
          cityExt.set(slug, ext);
          setLoaded(true);
        }}
        onError={() => {
          const next = ext + 1 < CITY_IMAGE_EXTS.length ? ext + 1 : -1;
          cityExt.set(slug, next);
          setExt(next);
        }}
      />
    </span>
  );
}
