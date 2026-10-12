import {
  BOARD,
  GROUP_SQUARES,
  type CapGrant,
  type CapScope,
  type ColorGroup,
  type GameState,
  type TradeBundle,
} from '@monopoly/shared';
import { useEffect, useState } from 'react';
import { check, type ClientAction } from '../legal';
import { grantSentence, scopePlace, usesText } from '../capText';
import { GROUP_NAMES, money } from '../theme';

interface Props {
  game: GameState;
  me: string;
  act: (a: ClientAction) => void;
}

const emptyBundle = (): TradeBundle => ({ cash: 0, squares: [], jailCards: 0, grants: [] });

function BundleText({ b, giver, receiver }: { b: TradeBundle; giver: string; receiver: string }) {
  const parts: string[] = [];
  if (b.cash) parts.push(`${money(b.cash)} para`);
  for (const id of b.squares) parts.push(BOARD[id]!.name);
  if (b.jailCards) parts.push(`${b.jailCards} Hapisten Çık kartı`);
  const caps = b.grants.map((g) => grantSentence(g.scope, giver, receiver, g.discountPct, g.uses));
  if (!parts.length && !caps.length) return <>hiçbir şey</>;
  return (
    <>
      {parts.join(', ')}
      {caps.map((c, i) => (
        <span key={i} className="cap-line">
          Kapitülasyon: {c}
        </span>
      ))}
    </>
  );
}

export function TradePanel({ game, me, act }: Props) {
  const [open, setOpen] = useState(false);
  const player = game.players.find((p) => p.id === me);
  const name = (id: string) => game.players.find((p) => p.id === id)?.name ?? '?';
  const t = game.trade;
  const mine = game.capitulations.filter((c) => c.holderId === me || c.grantorId === me);
  const canTrade = !!player && !player.bankrupt && ['roll', 'decision', 'jail', 'end-turn', 'debt'].includes(game.phase);

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title left">Takaslar</h2>
        {canTrade && !t && (
          <button type="button" className="small-btn" onClick={() => setOpen(true)}>
            + Teklif oluştur
          </button>
        )}
      </div>

      {!t && <p className="empty">{canTrade ? 'Bekleyen takas yok' : 'Şu an takas yapılamaz'}</p>}
      {t && (
        <div className="trade-offer">
          <h3>
            {name(t.fromId)} → {name(t.toId)}
            {t.settlesDebt && ' (kira yerine)'}
          </h3>
          <p>
            <b>{name(t.fromId)}</b> verir: <BundleText b={t.give} giver={name(t.fromId)} receiver={name(t.toId)} />
          </p>
          <p>
            <b>{name(t.toId)}</b> verir: <BundleText b={t.take} giver={name(t.toId)} receiver={name(t.fromId)} />
          </p>
          {t.toId === me && (
            <div className="row">
              {(['trade-accept', 'trade-reject'] as const).map((type) => {
                const c = check(game, me, { type });
                return (
                  <button
                    key={type}
                    type="button"
                    className={type === 'trade-reject' ? 'secondary' : 'success'}
                    disabled={!c.ok}
                    title={c.ok ? undefined : c.reason}
                    onClick={() => act({ type })}
                  >
                    {type === 'trade-accept' ? 'Kabul et' : 'Reddet'}
                  </button>
                );
              })}
            </div>
          )}
          {t.fromId === me && (
            <div className="row">
              <span className="muted small">Cevap bekleniyor.</span>
              <button type="button" className="secondary tiny" onClick={() => act({ type: 'trade-cancel' })}>
                Geri çek
              </button>
            </div>
          )}
        </div>
      )}

      {canTrade && !t && open && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <Composer game={game} me={me} act={act} onClose={() => setOpen(false)} />
        </div>
      )}

      {mine.length > 0 && (
        <>
          <h3 className="sub-title">Kapitülasyonlar</h3>
          <ul className="caps">
            {mine.map((c) => {
              const mineHeld = c.holderId === me;
              return (
                <li key={c.id} className={mineHeld ? 'cap held' : 'cap given'}>
                  <span className="cap-kind">{mineHeld ? 'Senin hakkın' : 'Verdiğin hak'}</span>
                  <span className="cap-text">
                    {mineHeld ? (
                      <>
                        Sahibi <b>{name(c.grantorId)}</b> olan <b>{scopePlace(c.scope)}</b>{' '}
                        {c.discountPct >= 100 ? 'hiç kira ödemezsin' : <>kiran <b>%{c.discountPct} indirimli</b></>}.
                      </>
                    ) : (
                      <>
                        <b>{name(c.holderId)}</b>, senin <b>{scopePlace(c.scope).replace('arsalarda', 'arsalarında')}</b>{' '}
                        {c.discountPct >= 100 ? 'hiç kira ödemez' : <><b>%{c.discountPct} indirimli</b> kira öder</>}.
                      </>
                    )}
                  </span>
                  <span className="cap-chips">
                    <span className="tag">%{c.discountPct}</span>
                    <span className="tag">{usesText(c.usesLeft, true)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="muted small">Her geçişte bir hak düşer. Arsa el değiştirirse o arsaya verilen hak biter.</p>
        </>
      )}
    </section>
  );
}

function Composer({ game, me, act, onClose }: Props & { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const others = game.players.filter((p) => p.id !== me && !p.bankrupt);
  const debt = game.phase === 'debt' ? game.debts.find((d) => d.debtorId === me) ?? null : null;
  const [toId, setToId] = useState(debt?.creditorId ?? others[0]?.id ?? '');
  const [give, setGive] = useState<TradeBundle>(emptyBundle());
  const [take, setTake] = useState<TradeBundle>(emptyBundle());
  const [settles, setSettles] = useState(!!debt?.creditorId);

  const action: ClientAction = { type: 'trade-propose', toId, give, take, settlesDebt: settles && toId === debt?.creditorId };
  const c = check(game, me, action);

  return (
    <section className="panel composer" role="dialog" aria-label="Takas teklifi">
      <div className="row">
        <h2 style={{ margin: 0 }}>Takas teklifi</h2>
        <button type="button" className="secondary" onClick={onClose}>
          Kapat
        </button>
      </div>
      <label className="field">
        Kiminle?
        <select
          value={toId}
          onChange={(e) => {
            setToId(e.target.value);
            setTake(emptyBundle());
          }}
        >
          {others.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {debt?.creditorId === toId && (
        <label className="check">
          <input type="checkbox" checked={settles} onChange={(e) => setSettles(e.target.checked)} />
          <span>Bu takas kirayı karşılasın (kabul edilirse borç kapanır)</span>
        </label>
      )}
      <div className="sides">
        <Side title="Sen verirsin" game={game} giverId={me} receiverId={toId} bundle={give} onChange={setGive} />
        <Side
          title={`${others.find((p) => p.id === toId)?.name ?? ''} verir`}
          game={game}
          giverId={toId}
          receiverId={me}
          bundle={take}
          onChange={setTake}
        />
      </div>
      <button
        type="button"
        disabled={!c.ok || !toId}
        title={c.ok ? undefined : c.reason}
        onClick={() => {
          act(action);
          onClose();
        }}
      >
        Teklifi gönder
      </button>
      {!c.ok && <p className="muted small">{c.reason}</p>}
    </section>
  );
}

function Side({
  title,
  game,
  giverId,
  receiverId,
  bundle,
  onChange,
}: {
  title: string;
  game: GameState;
  giverId: string;
  receiverId: string;
  bundle: TradeBundle;
  onChange: (b: TradeBundle) => void;
}) {
  const giver = game.players.find((p) => p.id === giverId);
  const giverName = giver?.name ?? '?';
  const receiverName = game.players.find((p) => p.id === receiverId)?.name ?? '?';
  const owned = Object.values(game.properties).filter((p) => p.ownerId === giverId);
  const hasBuildings = (id: number) => {
    const sq = BOARD[id]!;
    const ids = sq.kind === 'property' ? GROUP_SQUARES[sq.group] : [id];
    return ids.some((x) => (game.properties[x]?.houses ?? 0) > 0);
  };
  const [scope, setScope] = useState('all');
  const [pct, setPct] = useState('50');
  const [uses, setUses] = useState('1');

  const groupsOwned = (Object.keys(GROUP_SQUARES) as ColorGroup[]).filter((g) =>
    GROUP_SQUARES[g].some((id) => game.properties[id]?.ownerId === giverId),
  );

  const addGrant = () => {
    const sc: CapScope = scope === 'all' ? { type: 'all' } : scope.startsWith('g:')
      ? { type: 'group', group: scope.slice(2) as ColorGroup }
      : { type: 'square', squareId: Number(scope.slice(2)) };
    const g: CapGrant = {
      scope: sc,
      discountPct: Math.round(Number(pct)) || 0,
      uses: uses.trim() === '' ? null : Math.round(Number(uses)) || 0,
    };
    onChange({ ...bundle, grants: [...bundle.grants, g] });
  };

  return (
    <div className="side">
      <h3>{title}</h3>
      <label className="field">
        Para (en fazla {money(giver?.cash ?? 0)})
        <input
          type="number"
          min={0}
          value={bundle.cash || ''}
          placeholder="0"
          onChange={(e) => onChange({ ...bundle, cash: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
        />
      </label>
      {owned.length > 0 && (
        <div className="field">
          Arsalar
          <ul className="picklist">
            {owned.map((p) => {
              const sq = BOARD[p.squareId]!;
              const blocked = hasBuildings(p.squareId);
              return (
                <li key={p.squareId}>
                  <label className="check">
                    <input
                      type="checkbox"
                      disabled={blocked}
                      checked={bundle.squares.includes(p.squareId)}
                      onChange={(e) =>
                        onChange({
                          ...bundle,
                          squares: e.target.checked
                            ? [...bundle.squares, p.squareId]
                            : bundle.squares.filter((x) => x !== p.squareId),
                        })
                      }
                    />
                    <span>
                      {sq.name}
                      {p.mortgaged && ' (ipotekli)'}
                      {blocked && ' (grupta ev var)'}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {(giver?.jailCards ?? 0) > 0 && (
        <label className="field">
          Hapisten Çık kartı
          <input
            type="number"
            min={0}
            max={giver!.jailCards}
            value={bundle.jailCards || ''}
            placeholder="0"
            onChange={(e) => onChange({ ...bundle, jailCards: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
          />
        </label>
      )}
      <div className="field">
        Kapitülasyon (karşı taraf bu arsalarda indirimli kira öder)
        {bundle.grants.map((g, i) => (
          <div key={i} className="row small">
            <span style={{ flex: 1 }}>{grantSentence(g.scope, giverName, receiverName, g.discountPct, g.uses)}</span>
            <button
              type="button"
              className="secondary"
              onClick={() => onChange({ ...bundle, grants: bundle.grants.filter((_, j) => j !== i) })}
            >
              Sil
            </button>
          </div>
        ))}
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">Tüm arsalar</option>
          {groupsOwned.map((g) => (
            <option key={g} value={`g:${g}`}>
              {GROUP_NAMES[g]} grup
            </option>
          ))}
          {owned.map((p) => (
            <option key={p.squareId} value={`s:${p.squareId}`}>
              {BOARD[p.squareId]!.name}
            </option>
          ))}
        </select>
        <div className="row">
          <input type="number" min={1} max={100} value={pct} onChange={(e) => setPct(e.target.value)} aria-label="İndirim yüzdesi" />
          <span className="small">% indirim</span>
          <input
            type="number"
            min={1}
            max={99}
            value={uses}
            placeholder="sınırsız"
            onChange={(e) => setUses(e.target.value)}
            aria-label="Geçiş sayısı"
          />
          <span className="small">geçiş</span>
        </div>
        <p className="muted small" style={{ margin: 0 }}>Geçiş boşsa sınırsız olur.</p>
        <button type="button" className="secondary" onClick={addGrant}>
          Kapitülasyon ekle
        </button>
      </div>
    </div>
  );
}
