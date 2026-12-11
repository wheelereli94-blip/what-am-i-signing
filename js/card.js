// Draws the "Watch out for this" card on a canvas.
// It shows red flag titles and short explanations only, never the document's own words.
import { sortFlags, wrapText, countFlags, shortSiteLabel, SEVERITY_LABELS, DOC_TYPES, CREDIT_LINE, NOT_LEGAL_ADVICE } from './logic.js';

const W = 1080;
const PAD = 64;
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const COLORS = {
  bg: '#ffffff',
  ink: '#1b1f24',
  muted: '#5b6470',
  accent: '#1a5fb4',
  line: '#e3e6ea',
  high: '#b42318',
  medium: '#b54708',
  low: '#3b6e3b',
};
const MAX_FLAGS = 8;

function layout(ctx, flags, docType, appUrl) {
  const ops = [];
  let y = PAD;
  const textW = W - PAD * 2;

  ctx.font = `700 64px ${FONT}`;
  ops.push({ t: 'text', font: ctx.font, color: COLORS.ink, x: PAD, y: y + 60, s: 'Watch out for this' });
  y += 84;

  const c = countFlags(flags);
  const sub = [DOC_TYPES[docType], `${c.high} high · ${c.medium} medium · ${c.low} low`].filter(Boolean).join('  ·  ');
  ctx.font = `400 30px ${FONT}`;
  ops.push({ t: 'text', font: ctx.font, color: COLORS.muted, x: PAD, y: y + 30, s: sub });
  y += 60;
  ops.push({ t: 'rect', color: COLORS.accent, x: PAD, y, w: 120, h: 8 });
  y += 44;

  const shown = flags.slice(0, MAX_FLAGS);
  if (!shown.length) {
    ctx.font = `400 36px ${FONT}`;
    ops.push({ t: 'text', font: ctx.font, color: COLORS.ink, x: PAD, y: y + 36, s: 'No red flags found.' });
    y += 70;
  }
  for (const f of shown) {
    const label = SEVERITY_LABELS[f.severity].toUpperCase();
    ctx.font = `700 24px ${FONT}`;
    const bw = ctx.measureText(label).width + 32;
    ops.push({ t: 'pill', color: COLORS[f.severity], x: PAD, y, w: bw, h: 40, s: label, font: ctx.font });

    ctx.font = `700 36px ${FONT}`;
    const titleX = PAD + bw + 20;
    const titleLines = wrapText(f.title || f.why, W - PAD - titleX, (s) => ctx.measureText(s).width, 2);
    titleLines.forEach((line, i) => {
      ops.push({ t: 'text', font: ctx.font, color: COLORS.ink, x: titleX, y: y + 32 + i * 46, s: line });
    });
    y += Math.max(48, titleLines.length * 46) + 10;

    if (f.why && f.title) {
      ctx.font = `400 30px ${FONT}`;
      const whyLines = wrapText(f.why, textW, (s) => ctx.measureText(s).width, 3);
      whyLines.forEach((line, i) => {
        ops.push({ t: 'text', font: ctx.font, color: COLORS.muted, x: PAD, y: y + 30 + i * 40, s: line });
      });
      y += whyLines.length * 40 + 8;
    }
    y += 22;
    ops.push({ t: 'rect', color: COLORS.line, x: PAD, y, w: textW, h: 2 });
    y += 30;
  }
  if (flags.length > shown.length) {
    ctx.font = `400 30px ${FONT}`;
    ops.push({ t: 'text', font: ctx.font, color: COLORS.muted, x: PAD, y: y + 30, s: `+ ${flags.length - shown.length} more in the full check` });
    y += 60;
  }

  y += 10;
  ctx.font = `600 30px ${FONT}`;
  ops.push({ t: 'text', font: ctx.font, color: COLORS.accent, x: PAD, y: y + 30, s: CREDIT_LINE });
  y += 46;
  const site = shortSiteLabel(appUrl);
  if (site) {
    ctx.font = `400 28px ${FONT}`;
    ops.push({ t: 'text', font: ctx.font, color: COLORS.ink, x: PAD, y: y + 28, s: site });
    y += 44;
  }
  ctx.font = `400 24px ${FONT}`;
  ops.push({ t: 'text', font: ctx.font, color: COLORS.muted, x: PAD, y: y + 24, s: NOT_LEGAL_ADVICE });
  y += 24 + PAD;
  return { ops, height: Math.ceil(y) };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Returns a canvas with the card drawn on it. */
export function drawFlagsCard(flags, docType, appUrl = '') {
  const list = sortFlags(flags);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const { ops, height } = layout(ctx, list, docType, appUrl);
  canvas.width = W;
  canvas.height = height;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, height);
  ctx.textBaseline = 'alphabetic';
  for (const op of ops) {
    if (op.t === 'text') {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.fillText(op.s, op.x, op.y);
    } else if (op.t === 'rect') {
      ctx.fillStyle = op.color;
      ctx.fillRect(op.x, op.y, op.w, op.h);
    } else if (op.t === 'pill') {
      ctx.fillStyle = op.color;
      roundRect(ctx, op.x, op.y, op.w, op.h, 20);
      ctx.fill();
      ctx.font = op.font;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(op.s, op.x + 16, op.y + 29);
    }
  }
  return canvas;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))), 'image/png');
  });
}
