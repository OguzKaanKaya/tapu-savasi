import { BOARD, mortgageValue, ownsFullGroup, isOwnable, type GameState } from '@monopoly/shared';
import { capFor, usesText } from '../capText';
import { GROUP_COLORS, money } from '../theme';
import { CityImage, imageDirFor } from './CityImage';

const KIND_COLOR = { station: '#8e9ab3', utility: '#4fb8d4' } as const;
const KIND_ICON: Partial<Record<string, string>> = {
  station: '🚆',
  utility: '⚡',
  chance: '?',
  chest: '🎁',
  tax: '%',
  go: '➜',
  jail: '▦',
  parking: 'P',
  gotojail: '⛓',
};

/** Arsa kartı: başlık, kira tablosu ve fiyatlar (tıklayınca ve açık artırmada gösterilir). */
export function PropertyCard({ game, squareId, me }: { game: GameState; squareId: number; me?: string | null }) {
  const myCap = me ? capFor(game, me, squareId) : null;
  const sq = BOARD[squareId]!;
  const prop = game.properties[squareId];
  const owner = game.players.find((p) => p.id === prop?.ownerId);
  const color =
    sq.kind === 'property' ? GROUP_COLORS[sq.group] : sq.kind === 'station' || sq.kind === 'utility' ? KIND_COLOR[sq.kind] : '#5b4fa0';

  const rows: { when: string; get: string; active?: boolean }[] = [];
  if (sq.kind === 'property') {
    const full = !!owner && ownsFullGroup(game, owner.id, sq.group);
    const h = prop?.houses ?? 0;
    rows.push({ when: 'Kira', get: money(sq.rents[0]), active: !!owner && h === 0 && !full });
    rows.push({ when: 'Renk grubu tamamsa', get: money(sq.rents[0] * 2), active: !!owner && h === 0 && full });
    for (let n = 1; n <= 4; n++) rows.push({ when: `${n} ev`, get: money(sq.rents[n]!), active: h === n });
    rows.push({ when: 'Otel', get: money(sq.rents[5]), active: h === 5 });
  } else if (sq.kind === 'station') {
    const n = owner ? Object.values(game.properties).filter((p) => p.ownerId === owner.id && BOARD[p.squareId]!.kind === 'station').length : 0;
    [25, 50, 100, 200].forEach((v, i) => rows.push({ when: `${i + 1} istasyon sahibiyse`, get: money(v), active: n === i + 1 }));
  } else if (sq.kind === 'utility') {
    const n = owner ? Object.values(game.properties).filter((p) => p.ownerId === owner.id && BOARD[p.squareId]!.kind === 'utility').length : 0;
    rows.push({ when: '1 şirket sahibiyse', get: 'zar × 4', active: n === 1 });
    rows.push({ when: '2 şirket sahibiyse', get: 'zar × 10', active: n === 2 });
  }

  const note: Record<string, string> = {
    tax: `${'amount' in sq ? money(sq.amount) : ''} vergi.`,
    chance: 'Şans kartı çek.',
    chest: 'Kasa kartı çek.',
    gotojail: 'Doğrudan hapse.',
    parking: 'Mola.',
    go: `Geçince +${money(game.settings.passGoBonus)}.`,
    jail: 'Sadece ziyaret.',
  };

  return (
    <div className={`pcard${imageDirFor(sq.kind) ? ' has-city' : ''}`} style={{ ['--pc' as string]: color }}>
      {imageDirFor(sq.kind) && <CityImage name={sq.name} dir={imageDirFor(sq.kind)!} />}
      <div className="pcard-head">
        {KIND_ICON[sq.kind] && <span className="pcard-icon">{KIND_ICON[sq.kind]}</span>}
        <h3>{sq.name}</h3>
        {isOwnable(sq) && (
          <span className="pcard-owner">
            {owner ? (
              <>
                <i className="dot" style={{ background: owner.color }} /> {owner.name}
                {prop?.mortgaged && <span className="tag warn">ipotekli</span>}
              </>
            ) : (
              'Sahipsiz'
            )}
          </span>
        )}
      </div>
      {myCap && (
        <p className="pcard-cap">
          Kapitülasyonun var: burada {myCap.discountPct >= 100 ? 'hiç kira ödemezsin' : `kiran %${myCap.discountPct} indirimli`} ·{' '}
          {usesText(myCap.usesLeft, true)}
        </p>
      )}
      {rows.length > 0 ? (
        <table className="pcard-table">
          <thead>
            <tr>
              <th>durum</th>
              <th>kira</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.when} className={r.active ? 'active' : ''}>
                <td>{r.when}</td>
                <td>{r.get}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="pcard-note">{note[sq.kind] ?? ''}</p>
      )}
      {isOwnable(sq) && (
        <div className="pcard-foot">
          <div>
            <small>Fiyat</small>
            <b>{money(sq.price)}</b>
          </div>
          {sq.kind === 'property' && (
            <>
              <div>
                <small>Ev</small>
                <b>{money(sq.houseCost)}</b>
              </div>
              <div>
                <small>Otel</small>
                <b>{money(sq.houseCost)}</b>
              </div>
            </>
          )}
          <div>
            <small>İpotek</small>
            <b>{money(mortgageValue(sq))}</b>
          </div>
        </div>
      )}
    </div>
  );
}
