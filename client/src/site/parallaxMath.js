const num = (v) => Number.parseFloat(v);
const finite = (...vals) => vals.every((v) => Number.isFinite(v));

export function clampImagePanPercent(panPercent, scale) {
  panPercent = num(panPercent);
  scale = num(scale);
  if (!finite(panPercent, scale) || scale <= 0) return 0;
  if (scale < 100) return panPercent;
  const limit = 50 * (scale - 100) / scale;
  return Math.max(-limit, Math.min(limit, panPercent));
}

export function clampParallaxOffset(offset, sectionHeight, scale, panPercent) {
  offset = num(offset);
  sectionHeight = num(sectionHeight);
  scale = num(scale);
  panPercent = num(panPercent);
  if (!finite(offset, sectionHeight, scale, panPercent) || sectionHeight <= 0 || scale <= 0) return 0;
  if (scale < 100) return offset;
  const layerH = sectionHeight * scale / 100;
  const basePan = layerH * panPercent / 100;
  const slack = (layerH - sectionHeight) / 2;
  const lo = -slack - basePan;
  const hi = slack - basePan;
  if (offset < lo) return lo;
  if (offset > hi) return hi;
  return offset;
}

export function parallaxScrollOffset(distFromCenter, sectionHeight, viewportHeight, scale, panPercent, speed, travelMultiplier = 1) {
  distFromCenter = num(distFromCenter);
  sectionHeight = num(sectionHeight);
  viewportHeight = num(viewportHeight);
  scale = num(scale);
  panPercent = num(panPercent);
  speed = num(speed);
  travelMultiplier = num(travelMultiplier);
  if (!finite(distFromCenter, sectionHeight, viewportHeight, scale, panPercent, speed, travelMultiplier) || sectionHeight <= 0 || viewportHeight <= 0 || scale <= 0) return 0;
  if (scale < 100) return -distFromCenter * speed * travelMultiplier;
  const layerH = sectionHeight * scale / 100;
  const basePan = layerH * panPercent / 100;
  const slack = (layerH - sectionHeight) / 2;
  const lo = -slack - basePan;
  const hi = slack - basePan;
  const progress = Math.max(-1, Math.min(1, -distFromCenter / ((viewportHeight + sectionHeight) / 2) * speed * travelMultiplier));
  const desired = progress >= 0 ? progress * Math.max(0, hi) : -progress * Math.min(0, lo);
  return clampParallaxOffset(desired, sectionHeight, scale, panPercent);
}

/**
 * Static oversized-image frame math. posX/posY are object-position percentages.
 * Hero mode uses the RCMI vertical convention (invertY: true); slideshow mode
 * uses plain object-position values (invertY: false).
 */
export function layerPanStyle({ scale = 100, posX = 50, posY = 50, invertY = true } = {}) {
  scale = num(scale);
  posX = num(posX);
  posY = num(posY);
  if (!finite(scale) || scale <= 0) scale = 100;
  if (!finite(posX)) posX = 50;
  if (!finite(posY)) posY = 50;
  const slack = Math.max(0, scale - 100) / 2;
  const range = Math.max(100, slack);
  const xFactor = invertY ? posX - 50 : 50 - posX;
  const yFactor = invertY ? 50 - posY : 50 - posY;
  return {
    objectFit: scale >= 100 ? 'cover' : 'contain',
    objectPosition: `${posX}% ${invertY ? 100 - posY : posY}%`,
    posOffsetX: clampImagePanPercent(xFactor * range / scale, scale),
    posOffsetY: clampImagePanPercent(yFactor * range / scale, scale),
    width: `${scale}%`,
    height: `${scale}%`,
  };
}

const hexToRgb = (hex) => {
  const m = String(hex || '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((x) => x + x).join('') : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

/** The darkening over a photo, or 'none'. A stop of 0 % is where it fades out. */
export function buildScrimGradient(stops, type = 'linear', angle = 90) {
  const usable = (stops || [])
    .map((s) => ({ color: s?.color, opacity: Math.max(0, Math.min(100, Number(s?.opacity) || 0)), position: Math.max(0, Math.min(100, Number(s?.position) || 0)) }))
    .filter((s) => s.color)
    .sort((a, b) => a.position - b.position);
  if (!usable.some((s) => s.opacity > 0)) return 'none';
  const parts = usable.map((s) => {
    const rgb = hexToRgb(s.color);
    const color = rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.round(s.opacity) / 100})` : s.color;
    return `${color} ${s.position}%`;
  });
  return type === 'radial' ? `radial-gradient(circle, ${parts.join(', ')})` : `linear-gradient(${Number(angle) || 0}deg, ${parts.join(', ')})`;
}
