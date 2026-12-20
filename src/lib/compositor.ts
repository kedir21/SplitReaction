import { EditorSettings, VideoCropSettings } from '../types/editor';

export interface PanelRect {
  x: number;
  y: number;
  w: number;
  h: number;
  role: 'reaction' | 'original';
}

export interface CompositionLayout {
  width: number;
  height: number;
  topRect: PanelRect;
  bottomRect: PanelRect;
  dividerY: number;
}

/**
 * Computes exact pixel geometry for the top and bottom video frames
 * inside the output canvas (canonical 1080×1920 or scaled 720×1280).
 */
export function computeCompositionLayout(
  width: number,
  height: number,
  settings: EditorSettings
): CompositionLayout {
  const scale = width / 1080;
  const pad = Math.round(settings.padding * scale);
  const gap = Math.round(settings.gap * scale);

  const innerW = Math.max(10, width - pad * 2);
  const innerH = Math.max(10, height - pad * 2 - gap);

  const clampedRatio = Math.max(0.25, Math.min(0.75, settings.splitRatio));
  const topH = Math.round(innerH * clampedRatio);
  const bottomH = innerH - topH;

  const topRole: 'reaction' | 'original' = settings.swapped ? 'original' : 'reaction';
  const bottomRole: 'reaction' | 'original' = settings.swapped ? 'reaction' : 'original';

  return {
    width,
    height,
    topRect: { x: pad, y: pad, w: innerW, h: topH, role: topRole },
    bottomRect: { x: pad, y: pad + topH + gap, w: innerW, h: bottomH, role: bottomRole },
    dividerY: pad + topH + gap / 2,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  if (radius <= 0) {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.closePath();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  settings: EditorSettings
) {
  ctx.save();
  switch (settings.backgroundStyle) {
    case 'charcoal': {
      ctx.fillStyle = '#14161b';
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'slate-gradient': {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0c0e13');
      grad.addColorStop(0.5, '#151821');
      grad.addColorStop(1, '#0b0c10');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'warm-cinema': {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#120f0c');
      grad.addColorStop(0.5, '#1a1511');
      grad.addColorStop(1, '#0e0c0a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'midnight': {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#090d16');
      grad.addColorStop(0.5, '#111827');
      grad.addColorStop(1, '#070a12');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'custom': {
      ctx.fillStyle = settings.customBgColor || '#0c0d10';
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'obsidian':
    default: {
      ctx.fillStyle = '#090a0d';
      ctx.fillRect(0, 0, w, h);
      break;
    }
  }
  ctx.restore();
}

function drawVideoInPanel(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  rect: PanelRect,
  crop: VideoCropSettings,
  settings: EditorSettings,
  scale: number,
  visible: boolean,
  emptyLabel: string
) {
  const radius = Math.round(settings.cornerRadius * scale);

  // Subtle shadow behind rounded frame
  if (settings.shadowIntensity > 0 && settings.padding > 0) {
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${0.65 * settings.shadowIntensity})`;
    ctx.shadowBlur = Math.round(44 * scale * settings.shadowIntensity);
    ctx.shadowOffsetY = Math.round(14 * scale * settings.shadowIntensity);
    drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
    ctx.fillStyle = '#0b0c10';
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
  ctx.clip();

  // Base dark backing
  ctx.fillStyle = '#0e1015';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  const hasFrame =
    visible &&
    video &&
    video.readyState >= 2 &&
    video.videoWidth > 0 &&
    video.videoHeight > 0;

  if (hasFrame && video) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const vAspect = vw / vh;
    const rAspect = rect.w / rect.h;

    if (crop.fit === 'contain-blur') {
      // Soft blurred ambient backdrop fill so there are never harsh black bars
      ctx.save();
      ctx.filter = `blur(${Math.round(28 * scale)}px) brightness(0.55) saturate(1.15)`;
      let bgW: number, bgH: number;
      if (vAspect > rAspect) {
        bgH = rect.h * 1.12;
        bgW = bgH * vAspect;
      } else {
        bgW = rect.w * 1.12;
        bgH = bgW / vAspect;
      }
      const bgX = rect.x + (rect.w - bgW) / 2;
      const bgY = rect.y + (rect.h - bgH) / 2;
      ctx.drawImage(video, bgX, bgY, bgW, bgH);
      ctx.restore();
    } else if (crop.fit === 'contain-solid') {
      ctx.fillStyle = '#050608';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }

    // Compute foreground dimensions preserving natural aspect ratio (NEVER stretch!)
    let drawW: number;
    let drawH: number;

    if (crop.fit === 'cover') {
      if (vAspect > rAspect) {
        drawH = rect.h * crop.zoom;
        drawW = drawH * vAspect;
      } else {
        drawW = rect.w * crop.zoom;
        drawH = drawW / vAspect;
      }
    } else {
      if (vAspect > rAspect) {
        drawW = rect.w * crop.zoom;
        drawH = drawW / vAspect;
      } else {
        drawH = rect.h * crop.zoom;
        drawW = drawH * vAspect;
      }
    }

    // Compute constrained pan offset so cover mode never reveals empty edges
    const maxPanX = Math.max(0, (drawW - rect.w) / 2);
    const maxPanY = Math.max(0, (drawH - rect.h) / 2);
    const offsetX = crop.fit === 'cover' ? crop.panX * maxPanX : crop.panX * rect.w * 0.25;
    const offsetY = crop.fit === 'cover' ? crop.panY * maxPanY : crop.panY * rect.h * 0.25;

    const cx = rect.x + rect.w / 2 + offsetX;
    const cy = rect.y + rect.h / 2 + offsetY;

    ctx.save();
    ctx.translate(cx, cy);
    if (crop.flipX) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else {
    // Clean matte state when stopped or awaiting video
    const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    grad.addColorStop(0, '#141720');
    grad.addColorStop(1, '#0e1015');
    ctx.fillStyle = grad;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.font = `500 ${Math.round(30 * scale)}px "Outfit", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emptyLabel, rect.x + rect.w / 2, rect.y + rect.h / 2);
  }

  // Subtle inner cinematic vignette per panel
  if (settings.vignette > 0) {
    const vGrad = ctx.createRadialGradient(
      rect.x + rect.w / 2,
      rect.y + rect.h / 2,
      Math.min(rect.w, rect.h) * 0.25,
      rect.x + rect.w / 2,
      rect.y + rect.h / 2,
      Math.max(rect.w, rect.h) * 0.72
    );
    vGrad.addColorStop(0, 'rgba(0,0,0,0)');
    vGrad.addColorStop(1, `rgba(0,0,0,${0.62 * settings.vignette})`);
    ctx.fillStyle = vGrad;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  ctx.restore();

  // Crisp outer border stroke
  if (settings.borderWidth > 0) {
    ctx.save();
    drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
    ctx.lineWidth = Math.max(1, settings.borderWidth * scale);
    ctx.strokeStyle = settings.borderColor;
    ctx.stroke();
    ctx.restore();
  }
}

function drawDivider(
  ctx: CanvasRenderingContext2D,
  layout: CompositionLayout,
  settings: EditorSettings,
  scale: number
) {
  if (settings.dividerStyle === 'none' || settings.dividerThickness <= 0) return;

  const thickness = Math.max(1, settings.dividerThickness * scale);
  const pad = Math.round(settings.padding * scale);
  const xStart = pad > 0 ? pad + Math.round(settings.cornerRadius * scale * 0.35) : 0;
  const xEnd = layout.width - xStart;
  const y = layout.dividerY;

  ctx.save();
  if (settings.dividerStyle === 'gradient') {
    const grad = ctx.createLinearGradient(xStart, y, xEnd, y);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.18, settings.dividerColor);
    grad.addColorStop(0.82, settings.dividerColor);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(xStart, y - thickness / 2, xEnd - xStart, thickness);
  } else if (settings.dividerStyle === 'dashed') {
    ctx.strokeStyle = settings.dividerColor;
    ctx.lineWidth = thickness;
    ctx.setLineDash([Math.round(22 * scale), Math.round(14 * scale)]);
    ctx.beginPath();
    ctx.moveTo(xStart, y);
    ctx.lineTo(xEnd, y);
    ctx.stroke();
  } else {
    ctx.fillStyle = settings.dividerColor;
    ctx.fillRect(xStart, y - thickness / 2, xEnd - xStart, thickness);
  }
  ctx.restore();
}

function wrapCaptionLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function drawCaptions(
  ctx: CanvasRenderingContext2D,
  layout: CompositionLayout,
  settings: EditorSettings,
  currentTime: number,
  scale: number
) {
  if (!settings.captionsEnabled || settings.captions.length === 0) return;
  const active = settings.captions.find((c) => currentTime >= c.start && currentTime <= c.end);
  if (!active || !active.text.trim()) return;

  const fontSize = Math.round(settings.captionFontSize * scale);
  const lineHeight = fontSize * 1.24;
  const maxWidth = layout.width * 0.84;

  ctx.save();
  ctx.font = `700 ${fontSize}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lines = wrapCaptionLines(ctx, active.text, maxWidth);
  const blockHeight = lines.length * lineHeight;

  let centerY: number;
  if (settings.captionPosition === 'top') {
    centerY = Math.round(layout.height * 0.14);
  } else if (settings.captionPosition === 'bottom') {
    centerY = Math.round(layout.height * 0.84);
  } else {
    centerY = layout.dividerY;
  }

  const startY = centerY - blockHeight / 2 + lineHeight / 2;

  if (settings.captionStyle === 'clean-box') {
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const boxPadX = Math.round(32 * scale);
    const boxPadY = Math.round(18 * scale);
    const boxW = widest + boxPadX * 2;
    const boxH = blockHeight + boxPadY * 2;
    drawRoundedRectPath(
      ctx,
      layout.width / 2 - boxW / 2,
      centerY - boxH / 2,
      boxW,
      boxH,
      Math.round(18 * scale)
    );
    ctx.fillStyle = 'rgba(10, 11, 15, 0.82)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 2 * scale);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();

    ctx.fillStyle = settings.captionColor || '#ffffff';
    lines.forEach((line, i) => {
      ctx.fillText(line, layout.width / 2, startY + i * lineHeight);
    });
  } else if (settings.captionStyle === 'bold-stroke') {
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, fontSize * 0.18);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.94)';
    ctx.fillStyle = settings.captionColor || '#ffffff';
    lines.forEach((line, i) => {
      ctx.strokeText(line, layout.width / 2, startY + i * lineHeight);
      ctx.fillText(line, layout.width / 2, startY + i * lineHeight);
    });
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = Math.round(18 * scale);
    ctx.shadowOffsetY = Math.round(4 * scale);
    ctx.fillStyle = settings.captionColor || '#ffffff';
    lines.forEach((line, i) => {
      ctx.fillText(line, layout.width / 2, startY + i * lineHeight);
    });
  }

  ctx.restore();
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  layout: CompositionLayout,
  settings: EditorSettings,
  scale: number
) {
  if (!settings.watermarkEnabled || !settings.watermarkText.trim()) return;
  const text = settings.watermarkText.trim();
  const fontSize = Math.round(30 * scale);
  const pad = Math.round((settings.padding + 32) * scale);

  ctx.save();
  ctx.globalAlpha = Math.max(0.1, Math.min(1, settings.watermarkOpacity));
  ctx.font = `600 ${fontSize}px "Outfit", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = Math.round(12 * scale);

  let x = layout.width / 2;
  let y = layout.dividerY;
  ctx.textAlign = 'center';

  switch (settings.watermarkPosition) {
    case 'top-left':
      ctx.textAlign = 'left';
      x = pad;
      y = pad + fontSize * 0.5;
      break;
    case 'top-right':
      ctx.textAlign = 'right';
      x = layout.width - pad;
      y = pad + fontSize * 0.5;
      break;
    case 'bottom-left':
      ctx.textAlign = 'left';
      x = pad;
      y = layout.height - pad - fontSize * 0.5;
      break;
    case 'bottom-right':
      ctx.textAlign = 'right';
      x = layout.width - pad;
      y = layout.height - pad - fontSize * 0.5;
      break;
    case 'divider':
    default: {
      const tw = ctx.measureText(text).width;
      const pillW = tw + Math.round(34 * scale);
      const pillH = fontSize + Math.round(18 * scale);
      drawRoundedRectPath(
        ctx,
        layout.width / 2 - pillW / 2,
        layout.dividerY - pillH / 2,
        pillW,
        pillH,
        pillH / 2
      );
      ctx.fillStyle = 'rgba(10, 12, 16, 0.78)';
      ctx.fill();
      ctx.shadowBlur = 0;
      x = layout.width / 2;
      y = layout.dividerY;
      break;
    }
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  layout: CompositionLayout,
  settings: EditorSettings,
  currentTime: number,
  outputDuration: number,
  scale: number
) {
  if (!settings.progressBarEnabled) return;
  const pct = outputDuration > 0 ? Math.max(0, Math.min(1, currentTime / outputDuration)) : 0;
  const barH = Math.max(2, Math.round(settings.progressBarHeight * scale));
  const y = layout.height - barH;

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, y, layout.width, barH);

  ctx.fillStyle = settings.progressBarColor || '#f43f5e';
  ctx.fillRect(0, y, layout.width * pct, barH);
  ctx.restore();
}

export interface ComposeFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  reactionVideo: HTMLVideoElement | null;
  originalVideo: HTMLVideoElement | null;
  reactionVisible: boolean;
  originalVisible: boolean;
  settings: EditorSettings;
  currentTime: number;
  outputDuration: number;
}

/**
 * Shared 1:1 renderer used for both live interactive preview and exported MP4 frames.
 */
export function composeReactionFrame(params: ComposeFrameParams): CompositionLayout {
  const {
    ctx,
    width,
    height,
    reactionVideo,
    originalVideo,
    reactionVisible,
    originalVisible,
    settings,
    currentTime,
    outputDuration,
  } = params;

  const scale = width / 1080;
  const layout = computeCompositionLayout(width, height, settings);

  // 1. Background
  drawBackground(ctx, width, height, settings);

  // 2. Top video panel
  const topIsReaction = layout.topRect.role === 'reaction';
  drawVideoInPanel(
    ctx,
    topIsReaction ? reactionVideo : originalVideo,
    layout.topRect,
    topIsReaction ? settings.reactionCrop : settings.originalCrop,
    settings,
    scale,
    topIsReaction ? reactionVisible : originalVisible,
    topIsReaction ? 'Reaction Video' : 'Original Content'
  );

  // 3. Bottom video panel
  const bottomIsReaction = layout.bottomRect.role === 'reaction';
  drawVideoInPanel(
    ctx,
    bottomIsReaction ? reactionVideo : originalVideo,
    layout.bottomRect,
    bottomIsReaction ? settings.reactionCrop : settings.originalCrop,
    settings,
    scale,
    bottomIsReaction ? reactionVisible : originalVisible,
    bottomIsReaction ? 'Reaction Video' : 'Original Content'
  );

  // 4. Clean dividing line
  drawDivider(ctx, layout, settings, scale);

  // 5. Optional creator watermark
  drawWatermark(ctx, layout, settings, scale);

  // 6. Optional captions
  drawCaptions(ctx, layout, settings, currentTime, scale);

  // 7. Optional playback progress bar
  drawProgressBar(ctx, layout, settings, currentTime, outputDuration, scale);

  return layout;
}
