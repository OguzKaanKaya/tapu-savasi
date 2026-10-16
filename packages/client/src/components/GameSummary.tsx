import type { GameState, PlayerStats } from '@monopoly/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { money } from '../theme';
import type { ScoreRow } from '../useConnection';
import { Pawn } from './Pawn';

const EMPTY: PlayerStats = { rentPaid: 0, rentReceived: 0, doubles: 0, jailed: 0, bought: 0, cards: 0, passedGo: 0, maxWorth: 0, trades: 0 };

/** Varlık grafiği: tur tur her oyuncunun toplam varlığı, üzerine gelince değerler. */
function WorthChart({ game }: { game: GameState }) {
  const hist = game.history ?? [];
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const W = 640;
  const H = 240;
  const pad = { l: 52, r: 76, t: 12, b: 40 };
  const max = Math.max(1, ...hist.flatMap((h) => Object.values(h.w)));
  const niceMax = Math.ceil(max / 500) * 500;
  const x = (i: number) => pad.l + (hist.length <= 1 ? 0 : (i / (hist.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / niceMax) * (H - pad.t - pad.b);
  const ticks = [0, niceMax / 2, niceMax];

  if (hist.length < 2) return <p className="empty">Grafik için yeterli tur oynanmadı.</p>;

  // Uç etiketleri üst üste binmesin: değere göre sırala, en az 15px aralık bırak
  const lastW = hist[hist.length - 1]!.w;
  const labelY: Record<string, number> = {};
  const sorted = [...game.players].sort((a, b) => (lastW[b.id] ?? 0) - (lastW[a.id] ?? 0));
  let prevY = -Infinity;
  for (const p of sorted) {
    const ly = Math.max(y(lastW[p.id] ?? 0) + 4, prevY + 15);
    labelY[p.id] = ly;
    prevY = ly;
  }
  const overflow = prevY - (H - 18);
  if (overflow > 0) for (const id of Object.keys(labelY)) labelY[id]! -= overflow;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = box.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (hist.length - 1));
    setHover(Math.max(0, Math.min(hist.length - 1, i)));
  };
  const hv = hover !== null ? hist[hover] : null;

  return (
    <div className="chart-wrap">
      <svg
        ref={box}
        viewBox={`0 0 ${W} ${H}`}
        className="worth-chart"
        role="img"
        aria-label="Oyuncuların tur tur toplam varlığı"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="axis">
              {money(t)}
            </text>
          </g>
        ))}
        <text x={pad.l} y={H - 4} className="axis">
          1. tur
        </text>
        <text x={W - pad.r} y={H - 4} textAnchor="end" className="axis">
          {hist[hist.length - 1]!.turn}. tur
        </text>
        {game.players.map((p) => {
          const pts = hist.map((h, i) => `${x(i)},${y(h.w[p.id] ?? 0)}`).join(' ');
          const last = hist[hist.length - 1]!.w[p.id] ?? 0;
          return (
            <g key={p.id}>
              <polyline points={pts} fill="none" stroke={p.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {game.players.length <= 4 && (
                <text x={W - pad.r + 6} y={labelY[p.id] ?? y(last) + 4} className="end-label">
                  {p.name}
                </text>
              )}
            </g>
          );
        })}
        {hv && hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} className="crosshair" />
            {game.players.map((p) => (
              <circle key={p.id} cx={x(hover)} cy={y(hv.w[p.id] ?? 0)} r="4.5" fill={p.color} className="hover-dot" />
            ))}
          </g>
        )}
      </svg>
      {hv && (
        <div className="chart-tip">
          <b>{hv.turn}. tur</b>
          {[...game.players]
            .sort((a, b) => (hv.w[b.id] ?? 0) - (hv.w[a.id] ?? 0))
            .map((p) => (
              <span key={p.id}>
                <i className="dot" style={{ background: p.color }} /> {p.name} <b>{money(hv.w[p.id] ?? 0)}</b>
              </span>
            ))}
        </div>
      )}
      <div className="chart-legend">
        {game.players.map((p) => (
          <span key={p.id}>
            <Pawn pawn={p.pawn} color={p.color} size={16} /> {p.name}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Oyun sonu: varlık grafiği, ödüller, istatistik tablosu ve odanın skor tablosu. */
export function GameSummary({ game, scores, onClose }: { game: GameState; scores: ScoreRow[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const s = (id: string) => game.stats?.[id] ?? EMPTY;
  const winner = game.players.find((p) => p.id === game.winnerId);

  const awards = useMemo(() => {
    const defs: { title: string; desc: string; key: keyof PlayerStats; fmt?: (n: number) => string }[] = [
      { title: 'Ev Sahibi', desc: 'en çok kira topladı', key: 'rentReceived', fmt: money },
      { title: 'Kiracı', desc: 'en çok kira ödedi', key: 'rentPaid', fmt: money },
      { title: 'Emlakçı', desc: 'en çok arsa aldı', key: 'bought' },
      { title: 'Çift Ustası', desc: 'en çok çift attı', key: 'doubles' },
      { title: 'Müdavim', desc: 'en çok hapse girdi', key: 'jailed' },
      { title: 'Tüccar', desc: 'en çok takas yaptı', key: 'trades' },
      { title: 'Zirve', desc: 'en yüksek varlığa ulaştı', key: 'maxWorth', fmt: money },
    ];
    return defs
      .map((d) => {
        const best = [...game.players].sort((a, b) => s(b.id)[d.key] - s(a.id)[d.key])[0];
        return best && s(best.id)[d.key] > 0 ? { ...d, p: best, v: s(best.id)[d.key] } : null;
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="panel summary" role="dialog" aria-label="Oyun özeti">
        <div className="panel-head">
          <h2 className="panel-title left">Oyun özeti{winner ? ` · ${winner.name} kazandı` : ''}</h2>
          <button type="button" className="icon-btn" aria-label="Kapat" onClick={onClose}>
            ×
          </button>
        </div>

        <h3 className="sub-title">Toplam varlık (nakit + arsalar + yapılar)</h3>
        <WorthChart game={game} />

        {awards.length > 0 && (
          <>
            <h3 className="sub-title">Ödüller</h3>
            <div className="awards">
              {awards.map((a) => (
                <div key={a.title} className="award">
                  <Pawn pawn={a.p.pawn} color={a.p.color} size={26} />
                  <div>
                    <b>{a.title}</b>
                    <small>
                      {a.p.name} · {a.desc} ({a.fmt ? a.fmt(a.v) : a.v})
                    </small>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <h3 className="sub-title">Oyuncular</h3>
        <div className="table-scroll">
          <table className="stats-table">
            <thead>
              <tr>
                <th>Oyuncu</th>
                <th>Kira aldı</th>
                <th>Kira ödedi</th>
                <th>Arsa aldı</th>
                <th>Çift</th>
                <th>Hapis</th>
                <th>Kart</th>
                <th>Takas</th>
              </tr>
            </thead>
            <tbody>
              {game.players.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className="who">
                      <Pawn pawn={p.pawn} color={p.color} size={16} /> {p.name}
                    </span>
                  </td>
                  <td>{money(s(p.id).rentReceived)}</td>
                  <td>{money(s(p.id).rentPaid)}</td>
                  <td>{s(p.id).bought}</td>
                  <td>{s(p.id).doubles}</td>
                  <td>{s(p.id).jailed}</td>
                  <td>{s(p.id).cards}</td>
                  <td>{s(p.id).trades}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {scores.length > 0 && (
          <>
            <h3 className="sub-title">Bu odanın skor tablosu</h3>
            <ScoreTable scores={scores} />
          </>
        )}
      </section>
    </div>
  );
}

export function ScoreTable({ scores }: { scores: ScoreRow[] }) {
  return (
    <ol className="scoreboard">
      {scores.map((r, i) => (
        <li key={r.id}>
          <span className="rank">{i + 1}.</span>
          <Pawn pawn={r.pawn} color={r.color} size={18} />
          <span className="pname">{r.name}</span>
          <span className="score">
            <b>{r.wins}</b> galibiyet <small>/ {r.games} oyun</small>
          </span>
        </li>
      ))}
    </ol>
  );
}
