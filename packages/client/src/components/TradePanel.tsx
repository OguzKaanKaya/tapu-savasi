import {
  BOARD,
  GROUP_SQUARES,
  type CapGrant,
  type CapScope,
  type ColorGroup,
  type GameState,
  type TradeBundle,
} from '@monopoly/shared';
import { useEffect, useRef, useState } from 'react';
import { check, type ClientAction } from '../legal';
import { grantSentence, scopePlace, usesText } from '../capText';
import { GROUP_COLORS, GROUP_NAMES, groupLabel, money, squareColor } from '../theme';

interface Props {
  game: GameState;
  me: string;
  act: (a: ClientAction) => void;
}

const emptyBundle = (): TradeBundle => ({ cash: 0, squares: [], jailCards: 0, grants: [] });

/** Takasın bir tarafının içeriği: renkli arsa çipleri, para, kart ve kapitülasyon cümleleri. */
export function BundleView({ b, giver, receiver }: { b: TradeBundle; giver: string; receiver: string }) {
  const empty = !b.cash && !b.squares.length && !b.jailCards && !b.grants.length;
  if (empty) return <span className="muted small">hiçbir şey</span>;
  return (
    <span className="bundle">
      {b.cash > 0 && <span className="chip cash-chip">{money(b.cash)} para</span>}
      {b.squares.map((id) => (
        <PropChip key={id} squareId={id} />
      ))}
      {b.jailCards > 0 && <span className="chip">{b.jailCards} Hapisten Çık kartı</span>}
      {b.grants.map((g, i) => (
        <span key={i} className="cap-line">
          Kapitülasyon: {grantSentence(g.scope, giver, receiver, g.discountPct, g.uses)}
        </span>
      ))}
    </span>
  );
}

/** Arsa adı + renk grubu şeridi (herkes rengi ezbere bilmez). */
export function PropChip({ squareId, game }: { squareId: number; game?: GameState }) {
  const sq = BOARD[squareId]!;
  const prop = game?.properties[squareId];
  return (
    <span className="chip prop-chip" style={{ ['--pc' as string]: squareColor(squareId) }} title={groupLabel(squareId)}>
      <i className="swatch" />
      {sq.name}
      {prop?.mortgaged && <small className="chip-note">ipotekli</small>}
    </span>
  );
}

const STATUS_TEXT = {
  pending: 'Bekliyor',
  accepted: 'Kabul edildi',
  rejected: 'Reddedildi',
  cancelled: 'Geri çekildi',
  void: 'İptal oldu',
  countered: 'Karşı teklif yapıldı',
} as const;

/** Günlükten tıklanan takasın ayrıntısı. */
export function TradeView({ game, id, onClose }: { game: GameState; id: number; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const rec = game.tradeHistory?.find((r) => r.id === id);
  const p = (pid: string) => game.players.find((x) => x.id === pid);
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="panel trade-view" role="dialog" aria-label="Takas">
        <div className="panel-head">
          <h2 className="panel-title left">Takas #{id}</h2>
          <button type="button" className="icon-btn" aria-label="Kapat" onClick={onClose}>
            ×
          </button>
        </div>
        {!rec ? (
          <p className="empty">Bu takasın kaydı artık yok.</p>
        ) : (
          <>
            <span className={`status status-${rec.status}`}>
              {STATUS_TEXT[rec.status]}
            </span>
            <div className="tv-sides">
              {[
                { who: rec.fromId, other: rec.toId, b: rec.give },
                { who: rec.toId, other: rec.fromId, b: rec.take },
              ].map((x) => (
                <div key={x.who} className="tv-side">
                  <div className="tv-head">
                    <i className="avatar" style={{ background: p(x.who)?.color }}>
                      {(p(x.who)?.name ?? '?').slice(0, 1).toLocaleUpperCase('tr')}
                    </i>
                    <b>{p(x.who)?.name}</b> verir
                  </div>
                  <BundleView b={x.b} giver={p(x.who)?.name ?? '?'} receiver={p(x.other)?.name ?? '?'} />
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

interface Draft {
  toId?: string;
  give?: TradeBundle;
  take?: TradeBundle;
  replaces?: number;
}

/** Kısa özet: "50 para, Konya ⇄ Kars" */
function shortBundle(b: TradeBundle): string {
  const parts: string[] = [];
  if (b.cash) parts.push(`${money(b.cash)} para`);
  for (const id of b.squares) parts.push(BOARD[id]!.name);
  if (b.jailCards) parts.push(`${b.jailCards} kart`);
  if (b.grants.length) parts.push(`${b.grants.length} kapitülasyon`);
  return parts.join(', ') || 'hiçbir şey';
}

export function TradePanel({ game, me, act }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const seen = useRef<Set<number> | null>(null);
  const player = game.players.find((p) => p.id === me);
  const name = (id: string) => game.players.find((p) => p.id === id)?.name ?? '?';
  const trades = game.trades ?? [];
  const incoming = trades.filter((t) => t.toId === me);
  const outgoing = trades.filter((t) => t.fromId === me);
  const others = trades.filter((t) => t.toId !== me && t.fromId !== me);
  const mine = game.capitulations.filter((c) => c.holderId === me || c.grantorId === me);
  const canTrade = !!player && !player.bankrupt && !['lobby', 'start-roll', 'finished'].includes(game.phase);

  // Yeni gelen teklif kendiliğinden açılır (ilk yüklemede açık olanlar değil)
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(incoming.map((t) => t.id!));
      return;
    }
    const fresh = incoming.find((t) => !seen.current!.has(t.id!));
    for (const t of incoming) seen.current.add(t.id!);
    if (fresh && openId === null && !draft) setOpenId(fresh.id!);
  }, [incoming.map((t) => t.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = trades.find((t) => t.id === openId) ?? null;

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title left">Takaslar</h2>
        {canTrade && (
          <button type="button" className="small-btn" onClick={() => setDraft({})}>
            + Teklif oluştur
          </button>
        )}
      </div>

      {trades.length === 0 && <p className="empty">{canTrade ? 'Bekleyen takas yok' : 'Şu an takas yapılamaz'}</p>}

      {incoming.length > 0 && <h3 className="sub-title">Sana gelen ({incoming.length})</h3>}
      {incoming.map((t) => (
        <button key={t.id} type="button" className="trade-row incoming" onClick={() => setOpenId(t.id!)}>
          <b>{name(t.fromId)}</b>
          <span className="tr-sum">
            verir: {shortBundle(t.give)} · ister: {shortBundle(t.take)}
          </span>
          <span className="tr-open">Aç</span>
        </button>
      ))}
      {outgoing.length > 0 && <h3 className="sub-title">Gönderdiğin ({outgoing.length})</h3>}
      {outgoing.map((t) => (
        <div key={t.id} className="trade-row outgoing">
          <b>→ {name(t.toId)}</b>
          <span className="tr-sum">
            verirsin: {shortBundle(t.give)} · istersin: {shortBundle(t.take)}
          </span>
          <span className="tr-actions">
            <button type="button" className="secondary tiny" onClick={() => setOpenId(t.id!)}>
              Gör
            </button>
            <button type="button" className="secondary tiny" onClick={() => act({ type: 'trade-cancel', tradeId: t.id! })}>
              Geri çek
            </button>
          </span>
        </div>
      ))}
      {others.length > 0 && <p className="muted small">Diğer oyuncular arasında {others.length} teklif bekliyor.</p>}

      {open && open.toId === me && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setOpenId(null)}>
          <section className="panel offer-modal" role="dialog" aria-label="Gelen takas teklifi">
            <div className="panel-head">
              <h2 className="panel-title left">{name(open.fromId)} sana takas teklif ediyor</h2>
              <button type="button" className="icon-btn" aria-label="Kapat (teklif durur)" title="Kapat, teklif durur" onClick={() => setOpenId(null)}>
                ×
              </button>
            </div>
            <div className="tv-sides">
              <div className="tv-side">
                <div className="tv-head">
                  <b>{name(open.fromId)}</b> sana verir
                </div>
                <BundleView b={open.give} giver={name(open.fromId)} receiver={name(me)} />
              </div>
              <div className="tv-side">
                <div className="tv-head">
                  <b>Sen</b> verirsin
                </div>
                <BundleView b={open.take} giver={name(me)} receiver={name(open.fromId)} />
              </div>
            </div>
            {(() => {
              const c = check(game, me, { type: 'trade-accept', tradeId: open.id! });
              return !c.ok ? <p className="muted small center-text">{c.reason}</p> : null;
            })()}
            <div className="row offer-actions">
              <button
                type="button"
                className="success"
                disabled={!check(game, me, { type: 'trade-accept', tradeId: open.id! }).ok}
                onClick={() => {
                  act({ type: 'trade-accept', tradeId: open.id! });
                  setOpenId(null);
                }}
              >
                Kabul et
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDraft({ toId: open.fromId, give: structuredClone(open.take), take: structuredClone(open.give), replaces: open.id });
                  setOpenId(null);
                }}
              >
                Revize et
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  act({ type: 'trade-reject', tradeId: open.id! });
                  setOpenId(null);
                }}
              >
                Reddet
              </button>
            </div>
            <p className="muted small center-text">Kapatırsan teklif durur, sonra Takaslar bölümünden açabilirsin.</p>
          </section>
        </div>
      )}

      {open && open.fromId === me && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setOpenId(null)}>
          <section className="panel offer-modal" role="dialog" aria-label="Gönderdiğin takas teklifi">
            <div className="panel-head">
              <h2 className="panel-title left">{name(open.toId)} oyuncusuna gönderdiğin teklif</h2>
              <button type="button" className="icon-btn" aria-label="Kapat" onClick={() => setOpenId(null)}>
                ×
              </button>
            </div>
            <div className="tv-sides">
              <div className="tv-side">
                <div className="tv-head">
                  <b>Sen</b> verirsin
                </div>
                <BundleView b={open.give} giver={name(me)} receiver={name(open.toId)} />
              </div>
              <div className="tv-side">
                <div className="tv-head">
                  <b>{name(open.toId)}</b> sana verir
                </div>
                <BundleView b={open.take} giver={name(open.toId)} receiver={name(me)} />
              </div>
            </div>
            <p className="muted small center-text">{name(open.toId)} cevap verene kadar teklif bekler.</p>
            <div className="row offer-actions">
              <button type="button" className="secondary" onClick={() => setOpenId(null)}>
                Kapat
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  act({ type: 'trade-cancel', tradeId: open.id! });
                  setOpenId(null);
                }}
              >
                Teklifi geri çek
              </button>
            </div>
          </section>
        </div>
      )}

      {canTrade && draft && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && setDraft(null)}>
          <Composer game={game} me={me} act={act} draft={draft} onClose={() => setDraft(null)} />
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

function Composer({ game, me, act, onClose, draft }: Props & { onClose: () => void; draft: Draft }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const others = game.players.filter((p) => p.id !== me && !p.bankrupt);
  const [toId, setToId] = useState(draft.toId ?? others[0]?.id ?? '');
  const [give, setGive] = useState<TradeBundle>(draft.give ?? emptyBundle());
  const [take, setTake] = useState<TradeBundle>(draft.take ?? emptyBundle());
  const revising = draft.replaces !== undefined && toId === draft.toId;
  const meP = game.players.find((p) => p.id === me)!;
  const them = game.players.find((p) => p.id === toId);

  const action: ClientAction = { type: 'trade-propose', toId, give, take, ...(revising ? { replaces: draft.replaces } : {}) };
  const c = check(game, me, action);

  return (
    <section className="panel composer" role="dialog" aria-label="Takas teklifi">
      <div className="panel-head">
        <h2 className="panel-title left">{revising ? 'Karşı teklif (revize)' : 'Takas teklifi'}</h2>
        <button type="button" className="icon-btn" aria-label="Kapat" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="partner-pick">
        <span className="muted small">Kiminle?</span>
        <div className="pills">
          {others.map((p) => (
            <button
              key={p.id}
              type="button"
              className={p.id === toId ? 'pill active' : 'pill'}
              onClick={() => {
                setToId(p.id);
                setTake(emptyBundle());
              }}
            >
              <i className="avatar sm" style={{ background: p.color }}>
                {p.name.slice(0, 1).toLocaleUpperCase('tr')}
              </i>
              {p.name}
              <small>{money(p.cash)}</small>
            </button>
          ))}
        </div>
      </div>


      <div className="sides">
        <Side title="Sen verirsin" game={game} giverId={me} receiverId={toId} bundle={give} onChange={setGive} />
        {them && <Side title={`${them.name} verir`} game={game} giverId={toId} receiverId={me} bundle={take} onChange={setTake} />}
      </div>

      <div className="trade-summary">
        <div>
          <small className="muted">Sen verirsin</small>
          <BundleView b={give} giver={meP.name} receiver={them?.name ?? '?'} />
        </div>
        <span className="swap-arrow" aria-hidden="true">⇄</span>
        <div>
          <small className="muted">Sen alırsın</small>
          <BundleView b={take} giver={them?.name ?? '?'} receiver={meP.name} />
        </div>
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
        {revising ? 'Karşı teklifi gönder' : 'Teklifi gönder'}
      </button>
      {!c.ok && <p className="muted small center-text">{c.reason}</p>}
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
  const owned = Object.values(game.properties)
    .filter((p) => p.ownerId === giverId)
    .sort((a, b) => a.squareId - b.squareId);
  const hasBuildings = (id: number) => {
    const sq = BOARD[id]!;
    const ids = sq.kind === 'property' ? GROUP_SQUARES[sq.group] : [id];
    return ids.some((x) => (game.properties[x]?.houses ?? 0) > 0);
  };
  const [building, setBuilding] = useState(false);
  const [scope, setScope] = useState<CapScope>({ type: 'all' });
  const [pct, setPct] = useState(50);
  const [uses, setUses] = useState<number | null>(1);
  const cash = giver?.cash ?? 0;
  const setCash = (n: number) => onChange({ ...bundle, cash: Math.max(0, Math.min(cash, Math.floor(n) || 0)) });

  const groupsOwned = (Object.keys(GROUP_SQUARES) as ColorGroup[]).filter((g) =>
    GROUP_SQUARES[g].some((id) => game.properties[id]?.ownerId === giverId),
  );
  const sameScope = (a: CapScope, b: CapScope) => JSON.stringify(a) === JSON.stringify(b);

  return (
    <div className="side">
      <div className="side-head">
        <i className="avatar sm" style={{ background: giver?.color }}>
          {giverName.slice(0, 1).toLocaleUpperCase('tr')}
        </i>
        <h3>{title}</h3>
        <span className="muted small">{money(cash)} parası var</span>
      </div>

      <div className="field">
        <span className="field-label">Para</span>
        <div className="cash-row">
          <input
            type="number"
            min={0}
            max={cash}
            inputMode="numeric"
            value={bundle.cash || ''}
            placeholder="0"
            onChange={(e) => setCash(Number(e.target.value))}
          />
          {[50, 100, 500].map((d) => (
            <button key={d} type="button" className="chip-btn" onClick={() => setCash(bundle.cash + d)}>
              +{d}
            </button>
          ))}
          {bundle.cash > 0 && (
            <button type="button" className="chip-btn ghost" onClick={() => setCash(0)}>
              Sıfırla
            </button>
          )}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Arsalar</span>
        {owned.length === 0 ? (
          <span className="muted small">Arsası yok</span>
        ) : (
          <div className="tile-grid">
            {owned.map((p) => {
              const sq = BOARD[p.squareId]!;
              const blocked = hasBuildings(p.squareId);
              const on = bundle.squares.includes(p.squareId);
              return (
                <button
                  key={p.squareId}
                  type="button"
                  className={`mini-tile${on ? ' on' : ''}`}
                  style={{ ['--pc' as string]: squareColor(p.squareId) }}
                  disabled={blocked}
                  title={blocked ? 'Grupta ev/otel var, önce satılmalı' : groupLabel(p.squareId)}
                  onClick={() =>
                    onChange({
                      ...bundle,
                      squares: on ? bundle.squares.filter((x) => x !== p.squareId) : [...bundle.squares, p.squareId],
                    })
                  }
                >
                  <span className="mt-band" />
                  <span className="mt-name">{sq.name}</span>
                  <span className="mt-sub">
                    {'price' in sq ? money(sq.price) : ''}
                    {p.mortgaged && ' · ipotekli'}
                    {blocked && ' · evli'}
                  </span>
                  {on && <span className="mt-check">✓</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {(giver?.jailCards ?? 0) > 0 && (
        <div className="field">
          <span className="field-label">Hapisten Çık kartı</span>
          <div className="stepper">
            <button type="button" className="chip-btn" onClick={() => onChange({ ...bundle, jailCards: Math.max(0, bundle.jailCards - 1) })}>
              −
            </button>
            <b>{bundle.jailCards}</b>
            <button
              type="button"
              className="chip-btn"
              onClick={() => onChange({ ...bundle, jailCards: Math.min(giver!.jailCards, bundle.jailCards + 1) })}
            >
              +
            </button>
            <span className="muted small">/ {giver!.jailCards}</span>
          </div>
        </div>
      )}

      <div className="field">
        <span className="field-label">Kapitülasyon</span>
        <span className="muted small">{receiverName}, {giverName} arsalarına gelince indirimli kira öder.</span>
        {bundle.grants.map((g, i) => (
          <div key={i} className="grant-card">
            <span>{grantSentence(g.scope, giverName, receiverName, g.discountPct, g.uses)}</span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Kaldır"
              onClick={() => onChange({ ...bundle, grants: bundle.grants.filter((_, j) => j !== i) })}
            >
              ×
            </button>
          </div>
        ))}
        {!building ? (
          <button type="button" className="chip-btn wide" onClick={() => setBuilding(true)}>
            + Kapitülasyon ekle
          </button>
        ) : (
          <div className="cap-builder">
            <small className="muted">Nerede geçerli?</small>
            <div className="choice-row">
              <button type="button" className={`choice${scope.type === 'all' ? ' on' : ''}`} onClick={() => setScope({ type: 'all' })}>
                Tüm arsalar
              </button>
              {groupsOwned.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`choice${sameScope(scope, { type: 'group', group: g }) ? ' on' : ''}`}
                  style={{ ['--pc' as string]: GROUP_COLORS[g] }}
                  onClick={() => setScope({ type: 'group', group: g })}
                  title={GROUP_SQUARES[g].map((id) => BOARD[id]!.name).join(', ')}
                >
                  <i className="swatch" /> {GROUP_NAMES[g]} grup
                </button>
              ))}
              {owned.map((p) => (
                <button
                  key={p.squareId}
                  type="button"
                  className={`choice${sameScope(scope, { type: 'square', squareId: p.squareId }) ? ' on' : ''}`}
                  style={{ ['--pc' as string]: squareColor(p.squareId) }}
                  onClick={() => setScope({ type: 'square', squareId: p.squareId })}
                >
                  <i className="swatch" /> {BOARD[p.squareId]!.name}
                </button>
              ))}
            </div>
            <small className="muted">İndirim</small>
            <div className="choice-row">
              {[25, 50, 75, 100].map((v) => (
                <button key={v} type="button" className={`choice${pct === v ? ' on' : ''}`} onClick={() => setPct(v)}>
                  %{v}
                </button>
              ))}
              <input
                className="choice-input"
                type="number"
                min={1}
                max={100}
                value={pct}
                onChange={(e) => setPct(Math.max(1, Math.min(100, Math.round(Number(e.target.value)) || 1)))}
                aria-label="İndirim yüzdesi"
              />
            </div>
            <small className="muted">Kaç geçiş?</small>
            <div className="choice-row">
              {[1, 2, 3, 5].map((v) => (
                <button key={v} type="button" className={`choice${uses === v ? ' on' : ''}`} onClick={() => setUses(v)}>
                  {v}
                </button>
              ))}
              <button type="button" className={`choice${uses === null ? ' on' : ''}`} onClick={() => setUses(null)}>
                Sınırsız
              </button>
            </div>
            <p className="cap-preview">{grantSentence(scope, giverName, receiverName, pct, uses)}</p>
            <div className="row">
              <button type="button" className="secondary" onClick={() => setBuilding(false)}>
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange({ ...bundle, grants: [...bundle.grants, { scope, discountPct: pct, uses }] });
                  setBuilding(false);
                }}
              >
                Ekle
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
