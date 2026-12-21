import { ArrowUpRight, Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getShortResidentName } from '../simulation/broadcast';
import { ROOMS } from '../simulation/grid';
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

interface HoverTooltipData {
  title: string;
  badge: string;
  scoreText: string;
  tone: 'alliance' | 'tension' | 'secret' | 'neutral';
}

const CENTER_X = 170;
const CENTER_Y = 166;
const RING_RADIUS = 108;
const INNER_RING_1 = 42;
const INNER_RING_2 = 76;
const LABEL_RADIUS = 140;

function getResidentInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] ?? '??').slice(0, 2).toUpperCase();
}

/**
 * Quadratic Bezier chord bowed gently toward the center of the circle so edges
 * feel organic and remain legible even when several connections overlap.
 */
function buildCurvedEdgePath(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  kind: EdgeDatum['kind'],
): string {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const pull = kind === 'secret' ? 0.46 : 0.34;
  const qx = mx + (CENTER_X - mx) * pull;
  const qy = my + (CENTER_Y - my) * pull;
  return `M ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
}

export function RelationshipWeb({
  residents,
  feed,
  selectedResidentId,
  onOpenResidentSheet,
}: RelationshipWebProps) {
  const [focusedId, setFocusedId] = useState<string | null>(selectedResidentId);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const activeFocusId =
    focusedId && residents.some((r) => r.id === focusedId) ? focusedId : null;

  const { nodes, edges } = useMemo(() => {
    const computedNodes = residents.map((r, index) => {
      const angle = (index / residents.length) * Math.PI * 2 - Math.PI / 2;
      return {
        resident: r,
        shortName: getShortResidentName(r.nickname),
        x: CENTER_X + Math.cos(angle) * RING_RADIUS,
        y: CENTER_Y + Math.sin(angle) * RING_RADIUS,
        lx: CENTER_X + Math.cos(angle) * LABEL_RADIUS,
        ly: CENTER_Y + Math.sin(angle) * LABEL_RADIUS,
      };
    });

    const computedEdges: EdgeDatum[] = [];
    const seenPairs = new Set<string>();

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

  const orderedEdges = useMemo(() => {
    return [...edges].sort((a, b) => {
      const aHover = a.key === hoveredEdgeKey ? 2 : 0;
      const bHover = b.key === hoveredEdgeKey ? 2 : 0;
      const aTouches =
        activeFocusId && (a.a === activeFocusId || a.b === activeFocusId)
          ? 1
          : 0;
      const bTouches =
        activeFocusId && (b.a === activeFocusId || b.b === activeFocusId)
          ? 1
          : 0;
      return aHover + aTouches - (bHover + bTouches);
    });
  }, [edges, activeFocusId, hoveredEdgeKey]);

  const hoverTooltip = useMemo<HoverTooltipData | null>(() => {
    if (hoveredEdgeKey) {
      const edge = edges.find((e) => e.key === hoveredEdgeKey);
      if (edge) {
        const na = nodeMap.get(edge.a);
        const nb = nodeMap.get(edge.b);
        if (na && nb) {
          const badge =
            edge.kind === 'alliance'
              ? 'Aliança'
              : edge.kind === 'tension'
                ? 'Tensão'
                : 'Segredo';
          const scoreText = `${edge.score > 0 ? '+' : ''}${edge.score}`;
          return {
            title: `${na.shortName} ↔ ${nb.shortName}`,
            badge,
            scoreText,
            tone: edge.kind,
          };
        }
      }
    }

    if (hoveredNodeId) {
      const node = nodeMap.get(hoveredNodeId);
      if (node) {
        if (focusedResident && focusedResident.id !== node.resident.id) {
          const score = focusedResident.affinities[node.resident.id] ?? 0;
          const tone =
            score >= 15 ? 'alliance' : score <= -15 ? 'tension' : 'neutral';
          const badge =
            score >= 15 ? 'Aliança' : score <= -15 ? 'Tensão' : 'Neutro';
          return {
            title: `${getShortResidentName(focusedResident.nickname)} → ${node.shortName}`,
            badge,
            scoreText: `${score > 0 ? '+' : ''}${score}`,
            tone,
          };
        }

        const others = residents.filter(
          (r) => !r.eliminated && r.id !== node.resident.id,
        );
        const total = others.reduce(
          (acc, other) => acc + (other.affinities[node.resident.id] ?? 0),
          0,
        );
        const avg = others.length > 0 ? Math.round(total / others.length) : 0;
        const tone =
          avg >= 12 ? 'alliance' : avg <= -12 ? 'tension' : 'neutral';
        return {
          title: node.resident.nickname,
          badge: node.resident.eliminated
            ? 'Eliminado'
            : ROOMS[node.resident.roomId].shortName,
          scoreText: `média ${avg > 0 ? '+' : ''}${avg}`,
          tone,
        };
      }
    }

    return null;
  }, [hoveredEdgeKey, hoveredNodeId, edges, nodeMap, focusedResident, residents]);

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold tracking-tight text-[#FAFAFA]">
            Teia de Relações
          </h2>
          <p className="mt-0.5 text-[11px] leading-snug text-[#8A8A96]">
            Passe o mouse sobre nós ou linhas para ver a pontuação exata.
          </p>
        </div>
        {activeFocusId && (
          <button
            type="button"
            onClick={() => setFocusedId(null)}
            className="shrink-0 rounded-lg border border-white/[0.09] bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#B4B4BE] transition-colors hover:bg-white/[0.1] hover:text-[#FAFAFA] whitespace-nowrap"
          >
            Ver todos
          </button>
        )}
      </div>

      {/* Termômetro da Casa — 3 breathable mini-cards (never clipped!) */}
      <div
        data-testid="teia-thermometer"
        className="grid shrink-0 grid-cols-3 gap-2"
      >
        <button
          type="button"
          onClick={() =>
            thermometer.mostLoved &&
            setFocusedId(thermometer.mostLoved.resident.id)
          }
          className="flex min-w-0 flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-2.5 text-left transition-colors hover:border-white/[0.15] hover:bg-white/[0.07]"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8A8A96]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
            <span className="truncate">Querido(a)</span>
          </div>
          <div className="mt-1.5 truncate text-xs font-semibold text-[#FAFAFA]">
            {thermometer.mostLoved
              ? getShortResidentName(thermometer.mostLoved.resident.nickname)
              : '—'}
          </div>
          <div className="mt-0.5 font-mono text-[11px] font-medium text-[#10B981] tabular-nums">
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
          className="flex min-w-0 flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-2.5 text-left transition-colors hover:border-white/[0.15] hover:bg-white/[0.07]"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8A8A96]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F43F5E]" />
            <span className="truncate">Alvo</span>
          </div>
          <div className="mt-1.5 truncate text-xs font-semibold text-[#FAFAFA]">
            {thermometer.houseTarget
              ? getShortResidentName(thermometer.houseTarget.resident.nickname)
              : '—'}
          </div>
          <div className="mt-0.5 font-mono text-[11px] font-medium text-[#F43F5E] tabular-nums">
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
          className="flex min-w-0 flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-2.5 text-left transition-colors hover:border-white/[0.15] hover:bg-white/[0.07]"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8A8A96]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E4E4E7]" />
            <span className="truncate">Dupla</span>
          </div>
          <div className="mt-1.5 truncate text-xs font-semibold text-[#FAFAFA]">
            {thermometer.topDuo
              ? `${getShortResidentName(thermometer.topDuo.a.nickname)} & ${getShortResidentName(thermometer.topDuo.b.nickname)}`
              : '—'}
          </div>
          <div className="mt-0.5 font-mono text-[11px] font-medium text-[#B4B4BE] tabular-nums">
            {thermometer.topDuo
              ? `${thermometer.topDuo.score >= 0 ? '+' : ''}${thermometer.topDuo.score}`
              : '—'}
          </div>
        </button>
      </div>

      {/* Interactive Radar SVG Web — concentric guide rings, luminous node halo & non-overlapping hover readout */}
      <div className="relative shrink-0 rounded-xl border border-white/[0.08] bg-[#0B0B0E]/90 p-2">
        <svg
          viewBox="0 0 340 332"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Mapa interativo de relações entre os 10 moradores"
          onMouseLeave={() => {
            setHoveredEdgeKey(null);
            setHoveredNodeId(null);
          }}
        >
          <defs>
            <filter
              id="teia-edge-glow"
              x="-25%"
              y="-25%"
              width="150%"
              height="150%"
            >
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="teia-node-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.42" />
              <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle radar crosshairs */}
          <line
            x1={CENTER_X - RING_RADIUS}
            y1={CENTER_Y}
            x2={CENTER_X + RING_RADIUS}
            y2={CENTER_Y}
            stroke="rgba(255,255,255,0.03)"
            strokeWidth={1}
          />
          <line
            x1={CENTER_X}
            y1={CENTER_Y - RING_RADIUS}
            x2={CENTER_X}
            y2={CENTER_Y + RING_RADIUS}
            stroke="rgba(255,255,255,0.03)"
            strokeWidth={1}
          />

          {/* 2 ultra-subtle inner concentric radar rings + outer node orbit */}
          <circle
            cx={CENTER_X}
            cy={CENTER_Y}
            r={INNER_RING_1}
            fill="none"
            stroke="rgba(255,255,255,0.04)"
            strokeWidth={1}
          />
          <circle
            cx={CENTER_X}
            cy={CENTER_Y}
            r={INNER_RING_2}
            fill="none"
            stroke="rgba(255,255,255,0.04)"
            strokeWidth={1}
          />
          <circle
            cx={CENTER_X}
            cy={CENTER_Y}
            r={RING_RADIUS}
            fill="none"
            stroke="rgba(255,255,255,0.07)"
            strokeWidth={1}
          />

          {/* Smooth Bezier connection edges with wide invisible hover targets */}
          {orderedEdges.map((edge) => {
            const na = nodeMap.get(edge.a);
            const nb = nodeMap.get(edge.b);
            if (!na || !nb) return null;

            const isEdgeHovered = hoveredEdgeKey === edge.key;
            const touchesFocus =
              !activeFocusId ||
              edge.a === activeFocusId ||
              edge.b === activeFocusId;
            const isHighlighted = Boolean(
              isEdgeHovered || (activeFocusId && touchesFocus),
            );

            const stroke =
              edge.kind === 'alliance'
                ? '#10B981'
                : edge.kind === 'tension'
                  ? '#F43F5E'
                  : '#A855F7';

            const strokeOpacity = isEdgeHovered
              ? 1
              : activeFocusId
                ? touchesFocus
                  ? 0.92
                  : 0.14
                : edge.kind === 'secret'
                  ? 0.68
                  : 0.48;

            const d = buildCurvedEdgePath(na.x, na.y, nb.x, nb.y, edge.kind);

            return (
              <g key={edge.key}>
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isEdgeHovered ? 2.6 : isHighlighted ? 2.1 : 1.4}
                  strokeDasharray={edge.kind === 'secret' ? '4 3.5' : undefined}
                  strokeOpacity={strokeOpacity}
                  strokeLinecap="round"
                  filter={isHighlighted ? 'url(#teia-edge-glow)' : undefined}
                  className="pointer-events-none transition-opacity"
                />
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={12}
                  className="cursor-pointer"
                  onMouseEnter={() => {
                    setHoveredNodeId(null);
                    setHoveredEdgeKey(edge.key);
                  }}
                  onMouseLeave={() => setHoveredEdgeKey(null)}
                />
              </g>
            );
          })}

          {/* 10 Resident Nodes */}
          {nodes.map((node) => {
            const isFocused = activeFocusId === node.resident.id;
            const isNodeHovered = hoveredNodeId === node.resident.id;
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
                onMouseEnter={() => {
                  setHoveredEdgeKey(null);
                  setHoveredNodeId(node.resident.id);
                }}
                onMouseLeave={() => setHoveredNodeId(null)}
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
                    ? 0.45
                    : isConnected || isNodeHovered
                      ? 1
                      : 0.78,
                }}
              >
                <circle cx={node.x} cy={node.y} r={20} fill="transparent" />

                {/* Soft luminous radial halo behind selected node */}
                {isFocused && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={25}
                    fill="url(#teia-node-halo)"
                  />
                )}

                {isFocused && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={15.5}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth={1.5}
                    strokeOpacity={0.9}
                  />
                )}

                <circle
                  cx={node.x}
                  cy={node.y}
                  r={11}
                  fill="#131317"
                  stroke={
                    node.resident.eliminated
                      ? 'rgba(244,63,94,0.45)'
                      : isFocused
                        ? '#FAFAFA'
                        : isNodeHovered
                          ? 'rgba(255,255,255,0.45)'
                          : 'rgba(255,255,255,0.18)'
                  }
                  strokeWidth={isFocused || isNodeHovered ? 1.8 : 1.2}
                  strokeDasharray={node.resident.eliminated ? '3 2' : undefined}
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={6.5}
                  fill={
                    node.resident.eliminated
                      ? '#6B6B76'
                      : node.resident.appearance.shirtColor
                  }
                />
                <text
                  x={node.lx}
                  y={node.ly + 4}
                  textAnchor="middle"
                  fill={
                    node.resident.eliminated
                      ? '#8A8A96'
                      : isFocused || isNodeHovered
                        ? '#FAFAFA'
                        : isConnected
                          ? '#D4D4DC'
                          : '#8A8A96'
                  }
                  fontSize="11.5"
                  fontWeight={isFocused || isNodeHovered ? '600' : '500'}
                  textDecoration={
                    node.resident.eliminated ? 'line-through' : undefined
                  }
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  {node.shortName}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Dedicated Bottom Legend / Live Hover Inspection Strip (zero overlap with 12-o'clock node) */}
        <div className="flex min-h-[28px] items-center justify-center border-t border-white/[0.07] px-2 pt-2 pb-1 text-[11px]">
          {hoverTooltip ? (
            <div
              data-testid="teia-hover-tooltip"
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.06] px-2.5 py-0.5 whitespace-nowrap"
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  hoverTooltip.tone === 'alliance'
                    ? 'bg-[#10B981]'
                    : hoverTooltip.tone === 'tension'
                      ? 'bg-[#F43F5E]'
                      : hoverTooltip.tone === 'secret'
                        ? 'bg-[#A855F7]'
                        : 'bg-[#B4B4BE]'
                }`}
              />
              <span className="font-medium text-[#FAFAFA]">
                {hoverTooltip.title}
              </span>
              <span className="text-white/20">·</span>
              <span
                className={
                  hoverTooltip.tone === 'alliance'
                    ? 'text-[#10B981]'
                    : hoverTooltip.tone === 'tension'
                      ? 'text-[#F43F5E]'
                      : hoverTooltip.tone === 'secret'
                        ? 'text-[#C084FC]'
                        : 'text-[#B4B4BE]'
                }
              >
                {hoverTooltip.badge}
              </span>
              <span className="font-mono font-semibold text-[#FAFAFA] tabular-nums">
                {hoverTooltip.scoreText}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-4 text-[#8A8A96]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                Aliança
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F43F5E]" />
                Tensão
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 border-t border-dashed border-[#A855F7]" />
                Segredo
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Selected Resident Card — Circular initials avatar, ghost "Abrir ficha ↗" & affinity/tension progress bars */}
      {focusedResident && focusSummary ? (
        <div className="shrink-0 space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.04] p-3.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-semibold text-[#FAFAFA]"
                style={{
                  backgroundColor: `${focusedResident.appearance.shirtColor}2B`,
                  borderColor: `${focusedResident.appearance.shirtColor}70`,
                }}
              >
                {getResidentInitials(focusedResident.nickname)}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-semibold leading-tight text-[#FAFAFA]">
                  {focusedResident.nickname}
                </h3>
                <p className="mt-0.5 truncate text-[11px] text-[#8A8A96]">
                  {focusedResident.eliminated
                    ? `Eliminado no T${focusedResident.eliminatedTurn ?? 1}`
                    : ROOMS[focusedResident.roomId].shortName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenResidentSheet(focusedResident.id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.11] whitespace-nowrap"
            >
              Abrir ficha
              <ArrowUpRight className="h-3.5 w-3.5 text-[#B4B4BE]" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-white/[0.07] bg-[#0F0F13]/85 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8A8A96]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                Maior aliado
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span className="truncate text-[13px] font-medium text-[#FAFAFA]">
                  {focusSummary.topAlly
                    ? getShortResidentName(focusSummary.topAlly.nickname)
                    : '—'}
                </span>
                <span className="font-mono text-xs font-medium text-[#10B981] tabular-nums">
                  {focusSummary.topAllyScore > 0
                    ? `+${focusSummary.topAllyScore}`
                    : focusSummary.topAllyScore}
                </span>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(8, Math.abs(focusSummary.topAllyScore)))}%`,
                  }}
                />
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.07] bg-[#0F0F13]/85 p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8A8A96]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F43F5E]" />
                Maior rival
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span className="truncate text-[13px] font-medium text-[#FAFAFA]">
                  {focusSummary.topRival
                    ? getShortResidentName(focusSummary.topRival.nickname)
                    : '—'}
                </span>
                <span className="font-mono text-xs font-medium text-[#F43F5E] tabular-nums">
                  {focusSummary.topRivalScore > 0
                    ? `+${focusSummary.topRivalScore}`
                    : focusSummary.topRivalScore}
                </span>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#F43F5E] transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(8, Math.abs(focusSummary.topRivalScore)))}%`,
                  }}
                />
              </div>
            </div>
          </div>

          {focusSummary.secretPartners > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#0F0F13]/85 px-2.5 py-2 text-xs text-[#B4B4BE]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#A855F7]" />
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#A855F7]" />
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
        <div className="shrink-0 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3 text-center text-xs leading-relaxed text-[#8A8A96]">
          Clique em qualquer morador no círculo acima para destacar suas conexões
          diretas e abrir sua ficha.
        </div>
      )}
    </div>
  );
}
