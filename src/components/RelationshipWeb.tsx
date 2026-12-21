import { ArrowUpRight, Crosshair, Flame, Handshake, Heart, Lock, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getShortResidentName } from '../simulation/broadcast';
import { computeHouseThermometer } from '../simulation/rules';
import type { FeedEntry, ResidentState } from '../simulation/types';

interface RelationshipWebProps {
  residents: ResidentState[];
  feed: FeedEntry[];
  selectedResidentId: string | null;
  onOpenResidentSheet: (id: string) => void;
}

interface EdgeDatum {
  key: string;
  a: string;
  b: string;
  kind: 'alliance' | 'tension' | 'secret';
  score: number;
}

export function RelationshipWeb({
  residents,
  feed,
  selectedResidentId,
  onOpenResidentSheet,
}: RelationshipWebProps) {
  const [focusedId, setFocusedId] = useState<string | null>(selectedResidentId);

  const activeFocusId =
    focusedId && residents.some((r) => r.id === focusedId) ? focusedId : null;

  const { nodes, edges } = useMemo(() => {
    const cx = 170;
    const cy = 166;
    const radius = 112;
    const labelRadius = 144;

    const computedNodes = residents.map((r, index) => {
      const angle = (index / residents.length) * Math.PI * 2 - Math.PI / 2;
      return {
        resident: r,
        shortName: getShortResidentName(r.nickname),
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        lx: cx + Math.cos(angle) * labelRadius,
        ly: cy + Math.sin(angle) * labelRadius,
      };
    });

    const computedEdges: EdgeDatum[] = [];
    const seenPairs = new Set<string>();

    // Collect recent whisper pairs from the latest 60 feed entries
    const whisperPairs = new Set<string>();
    for (const entry of feed.slice(0, 60)) {
      if (
        entry.kind === 'resident' &&
        entry.action === 'sussurrar' &&
        entry.residentId &&
        entry.targetId
      ) {
        const pairKey = [entry.residentId, entry.targetId].sort().join('::');
        whisperPairs.add(pairKey);
      }
    }

    for (let i = 0; i < residents.length; i++) {
      for (let j = i + 1; j < residents.length; j++) {
        const ra = residents[i];
        const rb = residents[j];
        if (ra.eliminated || rb.eliminated) continue;
        const pairKey = [ra.id, rb.id].sort().join('::');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const ab = ra.affinities[rb.id] ?? 0;
        const ba = rb.affinities[ra.id] ?? 0;
        const avg = Math.round((ab + ba) / 2);
        const strongestPos = Math.max(ab, ba);
        const strongestNeg = Math.min(ab, ba);

        if (strongestNeg <= -15 && (avg <= -12 || strongestNeg <= -22)) {
          computedEdges.push({
            key: `tension-${pairKey}`,
            a: ra.id,
            b: rb.id,
            kind: 'tension',
            score: strongestNeg,
          });
        } else if (strongestPos >= 20 && avg >= 15) {
          computedEdges.push({
            key: `alliance-${pairKey}`,
            a: ra.id,
            b: rb.id,
            kind: 'alliance',
            score: strongestPos,
          });
        }

        if (whisperPairs.has(pairKey)) {
          computedEdges.push({
            key: `secret-${pairKey}`,
            a: ra.id,
            b: rb.id,
            kind: 'secret',
            score: avg,
          });
        }
      }
    }

    return { nodes: computedNodes, edges: computedEdges };
  }, [residents, feed]);

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.resident.id, n])),
    [nodes],
  );

  const focusedResident = activeFocusId
    ? residents.find((r) => r.id === activeFocusId) ?? null
    : null;

  const focusSummary = useMemo(() => {
    if (!focusedResident) return null;
    const others = residents.filter((r) => r.id !== focusedResident.id);
    const ranked = [...others].sort(
      (a, b) =>
        (focusedResident.affinities[b.id] ?? 0) -
        (focusedResident.affinities[a.id] ?? 0),
    );
    const topAlly = ranked[0] ?? null;
    const topRival = ranked[ranked.length - 1] ?? null;
    const secretPartners = edges.filter(
      (e) =>
        e.kind === 'secret' &&
        (e.a === focusedResident.id || e.b === focusedResident.id),
    ).length;

    return {
      topAlly,
      topAllyScore: topAlly ? focusedResident.affinities[topAlly.id] ?? 0 : 0,
      topRival,
      topRivalScore: topRival ? focusedResident.affinities[topRival.id] ?? 0 : 0,
      secretPartners,
    };
  }, [focusedResident, residents, edges]);

  const thermometer = useMemo(
    () => computeHouseThermometer(residents),
    [residents],
  );

  return (
    <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-4">
      <div className="flex items-center justify-between">
        <div>
          <h2
            className="text-[15px] font-semibold text-[#f8f6f0]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Teia de Relações
          </h2>
          <p className="text-xs text-[#9aa4b8]">
            Toque em um morador para isolar alianças, rivalidades e segredos.
          </p>
        </div>
        {activeFocusId && (
          <button
            type="button"
            onClick={() => setFocusedId(null)}
            className="rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-xs font-medium text-[#d6dbe6] transition-colors hover:bg-white/10 whitespace-nowrap"
          >
            Ver todos
          </button>
        )}
      </div>

      {/* Termômetro da Casa (3 local zero-API indicators across active residents) */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() =>
            thermometer.mostLoved && setFocusedId(thermometer.mostLoved.resident.id)
          }
          className="rounded-xl border border-emerald-400/22 bg-emerald-950/25 p-2.5 text-left transition-colors hover:bg-emerald-950/40"
        >
          <div className="flex items-center gap-1 text-xs font-medium text-emerald-300">
            <Heart className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Querido(a)</span>
          </div>
          <div className="mt-1 truncate text-xs font-semibold text-[#f8f6f0]">
            {thermometer.mostLoved
              ? getShortResidentName(thermometer.mostLoved.resident.nickname)
              : '—'}
          </div>
          <div className="font-mono text-xs text-emerald-300 tabular-nums">
            {thermometer.mostLoved
              ? `${thermometer.mostLoved.score >= 0 ? '+' : ''}${thermometer.mostLoved.score}`
              : '—'}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            thermometer.houseTarget &&
            setFocusedId(thermometer.houseTarget.resident.id)
          }
          className="rounded-xl border border-rose-400/22 bg-rose-950/25 p-2.5 text-left transition-colors hover:bg-rose-950/40"
        >
          <div className="flex items-center gap-1 text-xs font-medium text-rose-300">
            <Crosshair className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Alvo</span>
          </div>
          <div className="mt-1 truncate text-xs font-semibold text-[#f8f6f0]">
            {thermometer.houseTarget
              ? getShortResidentName(thermometer.houseTarget.resident.nickname)
              : '—'}
          </div>
          <div className="font-mono text-xs text-rose-300 tabular-nums">
            {thermometer.houseTarget
              ? `${thermometer.houseTarget.score >= 0 ? '+' : ''}${thermometer.houseTarget.score}`
              : '—'}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            thermometer.topDuo && setFocusedId(thermometer.topDuo.a.id)
          }
          className="rounded-xl border border-amber-400/22 bg-amber-950/25 p-2.5 text-left transition-colors hover:bg-amber-950/40"
        >
          <div className="flex items-center gap-1 text-xs font-medium text-amber-300">
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Dupla</span>
          </div>
          <div className="mt-1 truncate text-xs font-semibold text-[#f8f6f0]">
            {thermometer.topDuo
              ? `${getShortResidentName(thermometer.topDuo.a.nickname)} & ${getShortResidentName(thermometer.topDuo.b.nickname)}`
              : '—'}
          </div>
          <div className="font-mono text-xs text-amber-300 tabular-nums">
            {thermometer.topDuo
              ? `${thermometer.topDuo.score >= 0 ? '+' : ''}${thermometer.topDuo.score}`
              : '—'}
          </div>
        </button>
      </div>

      {/* Interactive Circular SVG Web */}
      <div className="rounded-2xl border border-white/10 bg-[#090f1d]/75 p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <svg
          viewBox="0 0 340 332"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Mapa interativo de relações entre os 10 moradores"
        >
          {/* Subtle guide ring */}
          <circle
            cx={170}
            cy={166}
            r={112}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={1}
          />

          {/* Connection edges */}
          {edges.map((edge) => {
            const na = nodeMap.get(edge.a);
            const nb = nodeMap.get(edge.b);
            if (!na || !nb) return null;

            const touchesFocus =
              !activeFocusId ||
              edge.a === activeFocusId ||
              edge.b === activeFocusId;

            const stroke =
              edge.kind === 'alliance'
                ? '#34d399'
                : edge.kind === 'tension'
                  ? '#fb7185'
                  : '#a78bfa';

            const baseOpacity = activeFocusId
              ? touchesFocus
                ? 0.92
                : 0.08
              : edge.kind === 'secret'
                ? 0.78
                : 0.56;

            return (
              <line
                key={edge.key}
                x1={na.x}
                y1={na.y}
                x2={nb.x}
                y2={nb.y}
                stroke={stroke}
                strokeWidth={touchesFocus && activeFocusId ? 2.4 : 1.7}
                strokeDasharray={edge.kind === 'secret' ? '5 4' : undefined}
                strokeOpacity={baseOpacity}
                strokeLinecap="round"
              />
            );
          })}

          {/* 10 Resident Nodes */}
          {nodes.map((node) => {
            const isFocused = activeFocusId === node.resident.id;
            const isConnected =
              !activeFocusId ||
              isFocused ||
              edges.some(
                (e) =>
                  (e.a === activeFocusId && e.b === node.resident.id) ||
                  (e.b === activeFocusId && e.a === node.resident.id),
              );

            return (
              <g
                key={node.resident.id}
                onClick={() =>
                  setFocusedId((prev) =>
                    prev === node.resident.id ? null : node.resident.id,
                  )
                }
                role="button"
                tabIndex={0}
                aria-label={`Destacar conexões de ${node.resident.nickname}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setFocusedId((prev) =>
                      prev === node.resident.id ? null : node.resident.id,
                    );
                  }
                }}
                className="cursor-pointer outline-none"
                style={{
                  opacity: node.resident.eliminated
                    ? 0.28
                    : isConnected
                      ? 1
                      : 0.34,
                }}
              >
                {isFocused && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={17}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    strokeOpacity={0.9}
                  />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={12}
                  fill="#0d1424"
                  stroke={
                    node.resident.eliminated
                      ? 'rgba(251,113,133,0.45)'
                      : isFocused
                        ? '#f59e0b'
                        : 'rgba(255,255,255,0.28)'
                  }
                  strokeWidth={isFocused ? 2.2 : 1.4}
                  strokeDasharray={node.resident.eliminated ? '3 2' : undefined}
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={7.5}
                  fill={
                    node.resident.eliminated
                      ? '#475569'
                      : node.resident.appearance.shirtColor
                  }
                />
                <text
                  x={node.lx}
                  y={node.ly + 4}
                  textAnchor="middle"
                  fill={
                    node.resident.eliminated
                      ? '#94a3b8'
                      : isFocused
                        ? '#fde68a'
                        : '#e6ebf4'
                  }
                  fontSize="12"
                  fontWeight={isFocused ? '700' : '600'}
                  textDecoration={node.resident.eliminated ? 'line-through' : undefined}
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  {node.shortName}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Compact Legend */}
        <div className="flex flex-wrap items-center justify-center gap-4 border-t border-white/8 px-2 pt-2.5 pb-1 text-xs text-[#b8c2d6]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-emerald-400" />
            Aliança
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-rose-400" />
            Tensão
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-violet-400" />
            Segredo
          </span>
        </div>
      </div>

      {/* Selected Resident Connection Summary */}
      {focusedResident && focusSummary ? (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-[#111a2e]/75 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/20"
                style={{ backgroundColor: focusedResident.appearance.shirtColor }}
              />
              <h3 className="truncate text-[15px] font-semibold text-[#f8f6f0]">
                {focusedResident.nickname}
                {focusedResident.eliminated && (
                  <span className="ml-2 rounded-md bg-rose-500/20 px-1.5 py-0.5 text-xs font-medium text-rose-300">
                    Eliminado
                  </span>
                )}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onOpenResidentSheet(focusedResident.id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#f59e0b] px-3 py-1.5 text-xs font-semibold text-[#0b101d] transition-colors hover:bg-[#fbbf24] whitespace-nowrap"
            >
              Abrir ficha
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-950/25 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <Handshake className="h-4 w-4 shrink-0" />
                Maior aliado
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="truncate text-sm font-semibold text-[#f8f6f0]">
                  {focusSummary.topAlly
                    ? getShortResidentName(focusSummary.topAlly.nickname)
                    : '—'}
                </span>
                <span className="font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                  {focusSummary.topAllyScore > 0
                    ? `+${focusSummary.topAllyScore}`
                    : focusSummary.topAllyScore}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-rose-400/20 bg-rose-950/25 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-rose-300">
                <Flame className="h-4 w-4 shrink-0" />
                Maior rival
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="truncate text-sm font-semibold text-[#f8f6f0]">
                  {focusSummary.topRival
                    ? getShortResidentName(focusSummary.topRival.nickname)
                    : '—'}
                </span>
                <span className="font-mono text-xs font-semibold text-rose-300 tabular-nums">
                  {focusSummary.topRivalScore > 0
                    ? `+${focusSummary.topRivalScore}`
                    : focusSummary.topRivalScore}
                </span>
              </div>
            </div>
          </div>

          {focusSummary.secretPartners > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-violet-400/25 bg-[#23143d]/60 px-3 py-2 text-xs text-violet-200">
              <Lock className="h-4 w-4 shrink-0 text-violet-300" />
              <span>
                {focusSummary.secretPartners}{' '}
                {focusSummary.secretPartners === 1
                  ? 'sussurro recente registrado'
                  : 'conexões de sussurro recentes'}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-center text-xs leading-relaxed text-[#9aa4b8]">
          Clique em qualquer morador no círculo acima para destacar suas conexões
          diretas e abrir sua ficha.
        </div>
      )}
    </div>
  );
}
