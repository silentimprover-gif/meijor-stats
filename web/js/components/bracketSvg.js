/**
 * bracketSvg.js — 鱼姚妹JOR S3 附加赛 + 八强单败淘汰赛 SVG 晋级对阵图
 */
import { esc } from '../store.js';

function drawBox(x, y, w, h, title, teamA, teamB, sub = '', accent = 'var(--border)', meta = null) {
  const hasSc = meta && meta.score_a != null && meta.score_b != null;
  const aWin = hasSc && Boolean(meta.winner_id) && meta.winner_id === meta.home_id;
  const bWin = hasSc && Boolean(meta.winner_id) && meta.winner_id === meta.away_id;
  const fillA = bWin ? 'var(--text-muted)' : (aWin ? 'var(--good)' : 'var(--text-strong)');
  const fillB = aWin ? 'var(--text-muted)' : (bWin ? 'var(--good)' : 'var(--text-strong)');
  const scFillA = aWin ? 'var(--good)' : (bWin ? 'var(--text-muted)' : 'var(--text-strong)');
  const scFillB = bWin ? 'var(--good)' : (aWin ? 'var(--text-muted)' : 'var(--text-strong)');
  const boxAccent = hasSc && meta.winner_id ? 'var(--good)' : accent;
  const inner = `
    <g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="var(--bg-box-alt)" stroke="${boxAccent}" stroke-width="1.2"/>
      <rect x="${x}" y="${y}" width="${w}" height="18" rx="1" fill="var(--bg-box-header)"/>
      <text x="${x + 8}" y="${y + 12.5}" fill="var(--text-secondary)" font-size="10" font-weight="700">${esc(title)}</text>
      <text x="${x + w - 8}" y="${y + 12.5}" text-anchor="end" fill="var(--text-muted)" font-size="9.5">${esc(sub)}</text>
      <text x="${x + 10}" y="${y + 36}" fill="${fillA}" font-size="11.5" font-weight="${aWin ? '800' : '600'}">${esc(teamA)}</text>
      ${hasSc ? `<text x="${x + w - 10}" y="${y + 36}" text-anchor="end" fill="${scFillA}" font-size="12" font-weight="800">${meta.score_a}</text>` : ''}
      <line x1="${x + 6}" y1="${y + 44}" x2="${x + w - 6}" y2="${y + 44}" stroke="var(--border-light)" stroke-width="1"/>
      <text x="${x + 10}" y="${y + 60}" fill="${fillB}" font-size="11.5" font-weight="${bWin ? '800' : '600'}">${esc(teamB)}</text>
      ${hasSc ? `<text x="${x + w - 10}" y="${y + 60}" text-anchor="end" fill="${scFillB}" font-size="12" font-weight="800">${meta.score_b}</text>` : ''}
    </g>
  `;
  const href = meta?.match_id
    ? `#/match/${encodeURIComponent(meta.match_id)}`
    : (meta?.no && meta?.home_id && meta?.away_id ? `#/upcoming/${meta.no}` : '');
  return href ? `<a href="${href}" style="cursor:pointer">${inner}</a>` : inner;
}

function linkLine(x1, y1, x2, y2) {
  const mx = (x1 + x2) / 2;
  return `<path d="M${x1} ${y1} H${mx} V${y2} H${x2}" fill="none" stroke="var(--border)" stroke-width="1.4"/>`;
}

export function renderPlayoffBracketSvg(slots = {}, matchesByRound = {}) {
  const s = (k, def) => slots[k] || def;
  const m = k => matchesByRound[k] || null;
  const W = 1040, H = 430;
  const bw = 205, bh = 70;

  // Column X positions: Play-In, QF, SF, Finals
  const xPI = 16, xQF = 280, xSF = 545, xGF = 810;
  const yPI = [28, 122, 224, 318];
  const yQF = [28, 122, 224, 318];
  const ySF = [75, 271];
  const yGF = 148;
  const y3RD = 290;

  let svg = `
    <text x="${xPI}" y="16" fill="#5ca6eb" font-size="11" font-weight="700">附加晋级赛 · 12/25–26 (BO3)</text>
    <text x="${xQF}" y="16" fill="#5ca6eb" font-size="11" font-weight="700">八强赛 · 12/27–28 (BO3 · 前2点菜)</text>
    <text x="${xSF}" y="16" fill="#5ca6eb" font-size="11" font-weight="700">半决赛 · 12/29 (BO3)</text>
    <text x="${xGF}" y="16" fill="#e5a443" font-size="11" font-weight="700">决战日 · 12/30 (季军BO3 / 决赛BO5)</text>
  `;

  // Connectors
  svg += linkLine(xQF + bw, yQF[0] + 35, xSF, ySF[0] + 35);
  svg += linkLine(xQF + bw, yQF[1] + 35, xSF, ySF[0] + 35);
  svg += linkLine(xQF + bw, yQF[2] + 35, xSF, ySF[1] + 35);
  svg += linkLine(xQF + bw, yQF[3] + 35, xSF, ySF[1] + 35);
  svg += linkLine(xSF + bw, ySF[0] + 35, xGF, yGF + 35);
  svg += linkLine(xSF + bw, ySF[1] + 35, xGF, yGF + 35);

  // Dashed guide from Play-In to QF (since top 2 roll-pick opponents)
  svg += `<line x1="${xPI + bw + 8}" y1="206" x2="${xQF - 8}" y2="206" stroke="#4d9be6" stroke-dasharray="4 3" stroke-width="1.3"/>`;
  svg += `<text x="${(xPI + bw + xQF) / 2}" y="198" text-anchor="middle" fill="#708094" font-size="9.5">小组前2</text>`;
  svg += `<text x="${(xPI + bw + xQF) / 2}" y="220" text-anchor="middle" fill="#708094" font-size="9.5">Roll点菜</text>`;

  // Play-In boxes
  svg += drawBox(xPI, yPI[0], bw, bh, 'P1 · 12/25 18:00', s('P1_A', 'A组第3'), s('P1_B', 'B组第6'), m('P1')?.status === 'completed' ? (m('P1')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', 'var(--border)', m('P1'));
  svg += drawBox(xPI, yPI[1], bw, bh, 'P2 · 12/25 21:00', s('P2_A', 'B组第3'), s('P2_B', 'A组第6'), m('P2')?.status === 'completed' ? (m('P2')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', 'var(--border)', m('P2'));
  svg += drawBox(xPI, yPI[2], bw, bh, 'P3 · 12/26 18:00', s('P3_A', 'A组第4'), s('P3_B', 'B组第5'), m('P3')?.status === 'completed' ? (m('P3')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', 'var(--border)', m('P3'));
  svg += drawBox(xPI, yPI[3], bw, bh, 'P4 · 12/26 21:00', s('P4_A', 'B组第4'), s('P4_B', 'A组第5'), m('P4')?.status === 'completed' ? (m('P4')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', 'var(--border)', m('P4'));

  // QF boxes
  svg += drawBox(xQF, yQF[0], bw, bh, 'QF1 · 上半区 · 12/27', s('QF1_A', 'A组第1'), s('QF1_B', '点菜对手'), m('QF1')?.status === 'completed' ? (m('QF1')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', '#3b82c4', m('QF1'));
  svg += drawBox(xQF, yQF[1], bw, bh, 'QF2 · 上半区 · 12/27', s('QF2_A', 'B组第2'), s('QF2_B', '点菜对手'), m('QF2')?.status === 'completed' ? (m('QF2')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', '#3b82c4', m('QF2'));
  svg += drawBox(xQF, yQF[2], bw, bh, 'QF3 · 下半区 · 12/28', s('QF3_A', 'B组第1'), s('QF3_B', '点菜对手'), m('QF3')?.status === 'completed' ? (m('QF3')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', '#3b82c4', m('QF3'));
  svg += drawBox(xQF, yQF[3], bw, bh, 'QF4 · 下半区 · 12/28', s('QF4_A', 'A组第2'), s('QF4_B', '点菜对手'), m('QF4')?.status === 'completed' ? (m('QF4')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', '#3b82c4', m('QF4'));

  // SF boxes
  svg += drawBox(xSF, ySF[0], bw, bh, 'SF1 · 12/29 18:00', s('SF1_A', 'QF1 胜者'), s('SF1_B', 'QF2 胜者'), m('SF1')?.status === 'completed' ? (m('SF1')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', 'var(--border)', m('SF1'));
  svg += drawBox(xSF, ySF[1], bw, bh, 'SF2 · 12/29 21:00', s('SF2_A', 'QF3 胜者'), s('SF2_B', 'QF4 胜者'), m('SF2')?.status === 'completed' ? (m('SF2')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', 'var(--border)', m('SF2'));

  // GF & 3RD
  svg += drawBox(xGF, yGF, bw, bh, '总决赛 GF · 12/30 21:00', s('GF_A', 'SF1 胜者'), s('GF_B', 'SF2 胜者'), m('GF')?.status === 'completed' ? (m('GF')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO5', '#e5a443', m('GF'));
  svg += drawBox(xGF, y3RD, bw, bh, '季军赛 3RD · 12/30 18:00', s('R3_A', 'SF1 负者'), s('R3_B', 'SF2 负者'), m('3RD')?.status === 'completed' ? (m('3RD')?.series_status === 'live' ? 'LIVE' : '完赛') : 'BO3', 'var(--border)', m('3RD'));

  return `<div class="bracket-wrap"><svg viewBox="0 0 ${W} ${H}" width="100%" style="min-width:860px;display:block">${svg}</svg></div>`;
}
