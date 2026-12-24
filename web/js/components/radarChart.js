/**
 * radarChart.js — 原生 SVG 六维能力雷达图（支持单人 & 双人叠加对比）
 */
import { esc } from '../store.js';

const AXES = [
  { key: 'firepower', label: '火力' },
  { key: 'survival', label: '生存' },
  { key: 'opening', label: '首杀' },
  { key: 'clutch', label: '残局' },
  { key: 'utility', label: '道具' },
  { key: 'sniping', label: '狙击' },
];

export function renderRadarSvg(seriesList, size = 250) {
  const cx = size / 2;
  const cy = size / 2;
  const rMax = size * 0.30;
  const levels = [25, 50, 75, 100];

  const pt = (idx, val) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / AXES.length;
    const r = (Math.max(0, Math.min(100, val)) / 100) * rMax;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };
  const ptLabel = (idx, scale = 1.26) => {
    const angle = (-Math.PI / 2) + (idx * 2 * Math.PI) / AXES.length;
    const r = rMax * scale;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  let gridHtml = '';
  for (const lv of levels) {
    const pts = AXES.map((_, i) => pt(i, lv).map(v => v.toFixed(1)).join(',')).join(' ');
    gridHtml += `<polygon points="${pts}" fill="none" stroke="var(--border)" stroke-width="1"/>`;
  }
  for (let i = 0; i < AXES.length; i++) {
    const [x2, y2] = pt(i, 100);
    const [lx, ly] = ptLabel(i, 1.26);
    gridHtml += `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--border)" stroke-width="1"/>`;
    gridHtml += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-weight="700">${esc(AXES[i].label)}</text>`;
  }

  let polyHtml = '';
  for (const s of seriesList) {
    const pts = AXES.map((a, i) => pt(i, s.radar?.[a.key] ?? 0).map(v => v.toFixed(1)).join(',')).join(' ');
    polyHtml += `<polygon points="${pts}" fill="${esc(s.fill)}" stroke="${esc(s.stroke)}" stroke-width="2"/>`;
    AXES.forEach((a, i) => {
      const [px, py] = pt(i, s.radar?.[a.key] ?? 0);
      polyHtml += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3" fill="${esc(s.stroke)}"/>`;
    });
  }

  return `
    <svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:${size}px;display:block;margin:0 auto" role="img" aria-label="六维能力雷达图">
      ${gridHtml}
      ${polyHtml}
    </svg>
  `;
}

export function renderSparklineSvg(history, width = 340, height = 96) {
  if (!history || !history.length) {
    return '<div class="txt-muted" style="font-size:13.5px;padding:12px 0">暂无足够场次绘制趋势</div>';
  }
  const padX = 28, padY = 22;
  const vals = history.map(h => h.rating);
  const minV = Math.min(0.5, ...vals);
  const maxV = Math.max(1.6, ...vals);
  const span = Math.max(0.4, maxV - minV);
  const xAt = i => history.length === 1 ? width / 2 : padX + (i / (history.length - 1)) * (width - padX * 2);
  const yAt = v => height - padY - ((v - minV) / span) * (height - padY * 2);

  const yOne = yAt(1.0);
  const pts = history.map((h, i) => `${xAt(i).toFixed(1)},${yAt(h.rating).toFixed(1)}`).join(' ');
  const dots = history.map((h, i) => {
    const cx = xAt(i).toFixed(1), cy = yAt(h.rating).toFixed(1);
    const col = h.rating >= 1.15 ? '#4ade80' : (h.rating <= 0.85 ? '#f87171' : '#5ca6eb');
    return `
      <circle cx="${cx}" cy="${cy}" r="3.8" fill="${col}" stroke="var(--bg-box)" stroke-width="1.5">
        <title>${esc(h.map_name)} (${esc(h.score)}) · Rating ${h.rating.toFixed(2)}</title>
      </circle>
      <text x="${cx}" y="${(Number(cy) - 10).toFixed(1)}" text-anchor="middle" fill="var(--text-strong)" font-size="10" font-weight="700">${h.rating.toFixed(2)}</text>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" style="max-width:${width}px;display:block">
      <line x1="${padX}" y1="${yOne.toFixed(1)}" x2="${width - padX}" y2="${yOne.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
      <text x="4" y="${(yOne + 3).toFixed(1)}" fill="var(--text-muted)" font-size="9">1.0</text>
      ${history.length > 1 ? `<polyline points="${pts}" fill="none" stroke="#5ca6eb" stroke-width="2"/>` : ''}
      ${dots}
    </svg>
  `;
}
