import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { GraphLink } from '../services/memberApi';
import type { ThanhVien } from '../types/models';
import { findUnrenderedSpouseLinks, type TreeNodeUnit } from '../utils/treeGraph';
import { COMPACT_METRICS, layoutUnit, type TreeMetrics, type UnitLayout } from '../utils/treeLayout';
import { MarriageKnotIcon } from './ui/ArchivalIcons';

/**
 * Bản in phả đồ: hình cả cây thu vừa một trang giấy nằm ngang.
 * Vẽ bằng SVG nên tự co theo khổ giấy đang chọn (A4, A3...) và không phụ thuộc ô "Đồ họa nền" khi in.
 */

/** Khung vẽ tính theo 0,1 mm của giấy A4 nằm ngang, lề 1 cm; thấp hơn trang một chút để không tràn sang trang hai. */
const PAGE = { width: 2770, height: 1860, header: 200 };
/** Số đo của cây là rem, vẽ theo cỡ gốc 16 */
const REM = 16;
/** Cây ít người không phóng quá mức này (chữ tên khoảng 13pt) */
const MAX_SCALE = 3;
/** Thẻ hẹp thì cây đông người bớt ngang và chữ to hơn; thử từ rộng tới hẹp */
const CARD_WIDTHS = [9, 7.5, 6.5, 5.6, 4.8, 4.2];

const NAME = { size: 15, line: 18, weight: 700 };
const YEARS = { size: 12, line: 15, weight: 400 };
const PAD = { x: 5, y: 7 };

const INK = '#1d1918';
const BRANCH = '#857a77';
const CARVED = '#564b49';
const DECEASED = '#efeeee';

let measureContext: CanvasRenderingContext2D | null = null;
function textWidth(text: string, { size, weight }: { size: number; weight: number }): number {
  measureContext ??= document.createElement('canvas').getContext('2d');
  if (!measureContext) return text.length * size * 0.62;
  measureContext.font = `${weight} ${size}px 'Be Vietnam Pro', system-ui, sans-serif`;
  return measureContext.measureText(text).width;
}

function wrap(text: string, room: number, font: typeof NAME): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && textWidth(`${last} ${word}`, font) <= room) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else lines.push(word);
  }
  return lines;
}

interface CardText {
  name: string[];
  years: string[];
}

interface Plan {
  layouts: UnitLayout[];
  metrics: TreeMetrics;
  /** Mọi thẻ cao bằng nhau, đủ cho tên dài nhất */
  cardHeight: number;
  text: Map<string, CardText>;
  width: number;
  height: number;
  scale: number;
}

const unitHeight = (layout: UnitLayout, m: TreeMetrics, card: number): number => {
  const children = layout.groups.flatMap((g) => g.children);
  const row = layout.overLevels * m.lane * REM + card;
  if (children.length === 0) return row;
  return (
    row +
    descent(layout, m) +
    Math.max(...children.map((child) => unitHeight(child.layout, m, card)))
  );
};
const descent = (layout: UnitLayout, m: TreeMetrics) =>
  (m.drop + (layout.lanes - 1) * m.lane + m.post) * REM;

const ROOT_GAP = 2.5;

function planTree(
  units: TreeNodeUnit[],
  members: ThanhVien[],
  lifespanOf: (m: ThanhVien) => string
): Plan {
  let best: Plan | null = null;
  for (const card of CARD_WIDTHS) {
    const room = card * REM - PAD.x * 2;
    const metrics = { ...COMPACT_METRICS, card };
    const text = new Map(
      members.map((m) => [
        m.maThanhVien,
        { name: wrap(m.hoTen, room, NAME), years: wrap(lifespanOf(m), room, YEARS) },
      ])
    );
    const cardHeight =
      PAD.y * 2 +
      Math.max(
        ...[...text.values()].map((t) => t.name.length * NAME.line + t.years.length * YEARS.line)
      );
    const layouts = units.map((unit) => layoutUnit(unit, metrics));
    const width =
      (layouts.reduce((sum, l) => sum + l.width, 0) + (layouts.length - 1) * ROOT_GAP) * REM;
    const height = Math.max(...layouts.map((l) => unitHeight(l, metrics, cardHeight)));
    const scale = Math.min(
      PAGE.width / (width + 4),
      (PAGE.height - PAGE.header) / (height + 4),
      MAX_SCALE
    );
    if (!best || scale > best.scale * 1.03) {
      best = { layouts, metrics, cardHeight, text, width, height, scale };
    }
  }
  return best!;
}

/** Đường nối và thẻ gom thành danh sách phẳng; đường vẽ trước để thẻ nằm trên. */
function drawTree({ layouts, metrics: m, cardHeight, text }: Plan, spouseLinks: GraphLink[]) {
  const lines: string[] = [];
  const knots: Array<{ key: string; x: number; y: number }> = [];
  const cards: Array<{ member: ThanhVien; x: number; y: number; text: CardText }> = [];

  const place = (layout: UnitLayout, left: number, top: number) => {
    const at = (x: number) => left + x * REM;
    const rowTop = top + layout.overLevels * m.lane * REM;
    const middle = rowTop + cardHeight / 2;
    const rowBottom = rowTop + cardHeight;

    layout.cards.forEach((member, i) =>
      cards.push({
        member,
        x: at(layout.rowLeft + i * (m.card + m.link)),
        y: rowTop,
        text: text.get(member.maThanhVien)!,
      })
    );
    for (const { from, to, x, over } of layout.marriages) {
      const half = m.link / 2;
      if (over) {
        const y = rowTop - over.level * m.lane * REM;
        const far = over.x < x ? x + half : x - half;
        lines.push(`M${at(over.x)} ${rowTop}V${y}H${at(x)}V${middle}H${at(far)}`);
      } else lines.push(`M${at(x - half)} ${middle}H${at(x + half)}`);
      knots.push({ key: `${from.maThanhVien}+${to.maThanhVien}`, x: at(x), y: middle });
    }
    const childTop = rowBottom + descent(layout, m);
    for (const group of layout.groups) {
      const bar = rowBottom + (m.drop + (layout.lanes - 1 - group.lane) * m.lane) * REM;
      lines.push(`M${at(group.x)} ${group.fromMarriage ? middle : rowBottom}V${bar}`);
      lines.push(`M${at(group.left)} ${bar}H${at(group.right)}`);
      for (const child of group.children) {
        const cardTop = childTop + child.layout.overLevels * m.lane * REM;
        lines.push(`M${at(child.left + child.layout.anchor)} ${bar}V${cardTop}`);
        place(child.layout, at(child.left), childTop);
      }
    }
  };

  let left = 0;
  for (const layout of layouts) {
    place(layout, left, 0);
    left += (layout.width + ROOT_GAP) * REM;
  }

  // Vợ chồng đều là con cháu trong cây nên đứng ở hai nhánh, nối bằng nét đứt như trên màn hình
  const cardOf = new Map(cards.map((c) => [c.member.maThanhVien, c]));
  const dashed = spouseLinks.flatMap(({ source, target }) => {
    const a = cardOf.get(source);
    const b = cardOf.get(target);
    if (!a || !b) return [];
    const half = (m.card * REM) / 2;
    const y = Math.min(a.y, b.y) - 8;
    return [`M${a.x + half} ${a.y}V${y}H${b.x + half}V${b.y}`];
  });
  return { lines, dashed, knots, cards };
}

export const PrintTreeSheet: React.FC<{
  treeName?: string;
  /** Dòng tóm tắt dưới tên cây */
  summary: string;
  units: TreeNodeUnit[];
  links: GraphLink[];
  lifespanOf: (m: ThanhVien) => string;
}> = React.memo(({ treeName, summary, units, links, lifespanOf }) => {
  const plan = useMemo(() => {
    const members: ThanhVien[] = [];
    const collect = (unit: TreeNodeUnit) => {
      members.push(unit.primary, ...unit.spouses);
      unit.children.forEach(collect);
    };
    units.forEach(collect);
    return planTree(units, members, lifespanOf);
  }, [units, lifespanOf]);
  const { lines, dashed, knots, cards } = useMemo(
    () => drawTree(plan, findUnrenderedSpouseLinks(units, links)),
    [plan, units, links]
  );

  const cardWidth = plan.metrics.card * REM;
  const x = (PAGE.width - plan.width * plan.scale) / 2;
  const center = PAGE.width / 2;

  return createPortal(
    <section className="print-sheet print-tree hidden print:block">
      <svg
        viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}
        role="img"
        aria-label={`Phả đồ ${treeName ?? ''}`}
        style={{ '--action-fill': '#a61c1c', '--on-fill': '#ffffff' } as React.CSSProperties}
      >
        <g textAnchor="middle" fill="#000">
          <text x={center} y={50} fontSize={53} fontWeight={700}>
            PHẢ ĐỒ HUYẾT THỐNG
          </text>
          <text x={center} y={108} fontSize={42} fontWeight={600}>
            {treeName}
          </text>
          <text x={center} y={158} fontSize={34}>
            {summary}
          </text>
        </g>
        <g transform={`translate(${x} ${PAGE.header}) scale(${plan.scale})`}>
          <path
            d={lines.join('')}
            fill="none"
            stroke={BRANCH}
            strokeWidth={3}
            strokeLinecap="square"
          />
          {dashed.map((d) => (
            <path key={d} d={d} fill="none" stroke={BRANCH} strokeWidth={3} strokeDasharray="9 5" />
          ))}
          {knots.map((knot) => (
            <g key={knot.key} transform={`translate(${knot.x - 7} ${knot.y - 7})`}>
              <MarriageKnotIcon size={14} />
            </g>
          ))}
          {cards.map(({ member, x: left, y: top, text }) => {
            const block = text.name.length * NAME.line + text.years.length * YEARS.line;
            const first = top + (plan.cardHeight - block) / 2;
            const middle = left + cardWidth / 2;
            return (
              <g key={member.maThanhVien} textAnchor="middle" fill={INK}>
                <rect
                  x={left + 1}
                  y={top + 1}
                  width={cardWidth - 2}
                  height={plan.cardHeight - 2}
                  rx={2}
                  fill={member.trangThai === 'Đã mất' ? DECEASED : '#ffffff'}
                  stroke={CARVED}
                  strokeWidth={2}
                />
                {text.name.map((line, i) => (
                  <text
                    key={i}
                    x={middle}
                    y={first + i * NAME.line + 14}
                    fontSize={NAME.size}
                    fontWeight={NAME.weight}
                    // Từ quá dài so với thẻ thì ép lại cho vừa
                    {...(textWidth(line, NAME) > cardWidth - 6 && {
                      textLength: cardWidth - 8,
                      lengthAdjust: 'spacingAndGlyphs',
                    })}
                  >
                    {line}
                  </text>
                ))}
                {text.years.map((line, i) => (
                  <text
                    key={i}
                    x={middle}
                    y={first + text.name.length * NAME.line + i * YEARS.line + 12}
                    fontSize={YEARS.size}
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}
        </g>
      </svg>
    </section>,
    document.body
  );
});
PrintTreeSheet.displayName = 'PrintTreeSheet';
