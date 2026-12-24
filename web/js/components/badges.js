/**
 * badges.js — 纯文字战队展示组件 + 选手角色图标 + Steam 游戏内真实头像渲染组件
 */
import { esc } from '../store.js';

// 不渲染战队标志，保持纯文字极简专业排版
export function teamMonogram() {
  return '';
}

export function teamChip(team, opts = {}) {
  if (!team) {
    return `<span class="team-chip"><span class="team-name txt-muted">${esc(opts.fallback || '待定')}</span></span>`;
  }
  const cls = opts.bold ? 'winner-txt' : (opts.muted ? 'loser-txt' : '');
  const inner = `<span class="team-name ${cls}">${esc(team.name)}</span>`;
  if (opts.noLink) {
    return `<span class="team-chip">${inner}</span>`;
  }
  return `<a href="#/team/${encodeURIComponent(team.id)}" class="team-chip">${inner}</a>`;
}

export function roleBadge(role) {
  const code = role?.code || 'RIFLE';
  const label = role?.label || '核心步枪';
  const icons = {
    AWP: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5"/><path d="M8 1v3M8 12v3M1 8h3M12 8h3"/></svg>',
    ENTRY: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 1.5 3.5 9h4.5l-1 5.5L12.5 7H8l1-5.5Z" stroke-linejoin="round"/></svg>',
    SUP: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4"/></svg>',
    CLUTCH: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m8 2 1.8 3.8 4.2.6-3 2.9.7 4.2L8 11.5l-3.7 2 .7-4.2-3-2.9 4.2-.6L8 2Z" stroke-linejoin="round"/></svg>',
    RIFLE: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m4 11 4-6 4 6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  return `<span class="role-pill" title="${esc(label)}">${icons[code] || icons.RIFLE}<span>${esc(label)}</span></span>`;
}

/**
 * 统一渲染选手 Steam 游戏内真实头像；若个别账号未公开头像则平滑回退到首字母徽章
 */
export function playerAvatar(playerOrName, size = 'md', fallbackColor = '#5ca6eb') {
  const isObj = playerOrName && typeof playerOrName === 'object';
  const name = isObj ? playerOrName.name : String(playerOrName || '?');
  const avatar = isObj ? playerOrName.avatar : null;
  if (avatar) {
    return `<img class="player-avatar ${size}" src="${esc(avatar)}" alt="${esc(name)}" loading="lazy" decoding="async" />`;
  }
  const ch = (String(name || '?').trim()[0] || '?').toUpperCase();
  const bg = hexToRgba(fallbackColor, 0.22);
  const bd = hexToRgba(fallbackColor, 0.6);
  return `<span class="player-avatar-fallback ${size}" style="background:${bg};border-color:${bd};color:${esc(fallbackColor)}">${esc(ch)}</span>`;
}

export function playerMonogram(name, color = '#5ca6eb') {
  return playerAvatar(name, 'md', color);
}

function hexToRgba(hex, alpha) {
  const h = String(hex || '#3b82c4').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16) || 59;
  const g = parseInt(full.slice(2, 4), 16) || 130;
  const b = parseInt(full.slice(4, 6), 16) || 196;
  return `rgba(${r},${g},${b},${alpha})`;
}
