// Hybrid Micro-Interaction & Haptic Manager Utilities for uRP (zero dependencies, reduced-motion safe)

const HAPTIC_PATTERNS = Object.freeze({
  light: 8,
  selection: 6,
  medium: 14,
  heavy: 22,
  success: [10, 24, 14],
  warning: [18, 20, 18],
  error: [22, 24, 22]
});

let activeNativeHapticAdapter = null;

export function registerNativeHapticAdapter(adapter) {
  activeNativeHapticAdapter = adapter && typeof adapter.trigger === 'function' ? adapter : null;
  return Boolean(activeNativeHapticAdapter);
}

export function prefersReducedMotion(win = globalThis) {
  try {
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

export function detectHapticCapabilities(win = globalThis, nav = globalThis.navigator) {
  const ua = String(nav?.userAgent || '');
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (nav?.platform === 'MacIntel' && Number(nav?.maxTouchPoints) > 1);
  const isStandalonePWA = Boolean(win?.matchMedia?.('(display-mode: standalone)')?.matches || nav?.standalone === true);
  const vibrationApi = Boolean(nav && typeof nav.vibrate === 'function');
  const nativeBridge = Boolean(activeNativeHapticAdapter && typeof activeNativeHapticAdapter.trigger === 'function');
  const supported = nativeBridge || (vibrationApi && !isIOS);
  const channel = nativeBridge
    ? 'native-adapter'
    : (vibrationApi && !isIOS ? 'web-vibrate' : 'visual-fallback');
  return {
    vibrationApi,
    nativeBridge,
    isIOS,
    isStandalonePWA,
    supported,
    channel
  };
}

export function createHapticManager({ win = globalThis, nav = globalThis.navigator } = {}) {
  return {
    getCapabilities() {
      return detectHapticCapabilities(win, nav);
    },
    trigger(kind = 'light', overrideNav = nav) {
      if (prefersReducedMotion(win)) {
        return { triggered: false, channel: 'reduced-motion', level: kind };
      }
      const level = Object.prototype.hasOwnProperty.call(HAPTIC_PATTERNS, kind) ? kind : 'light';
      if (activeNativeHapticAdapter) {
        try {
          const ok = Boolean(activeNativeHapticAdapter.trigger(level));
          if (ok) return { triggered: true, channel: 'native-adapter', level };
        } catch {}
      }
      const targetNav = overrideNav || nav;
      const caps = detectHapticCapabilities(win, targetNav);
      if (!caps.supported || !targetNav || typeof targetNav.vibrate !== 'function') {
        return { triggered: false, channel: 'visual-fallback', level };
      }
      try {
        const ok = Boolean(targetNav.vibrate(HAPTIC_PATTERNS[level]));
        return { triggered: ok, channel: ok ? 'web-vibrate' : 'visual-fallback', level };
      } catch {
        return { triggered: false, channel: 'visual-fallback', level };
      }
    }
  };
}

export const haptic = createHapticManager();

export function triggerHaptic(kind = 'light', nav = globalThis.navigator) {
  return haptic.trigger(kind, nav).triggered;
}

export function animateNumberCount(el, fromVal, toVal, formatter, duration = 240) {
  if (!el || typeof formatter !== 'function') return;
  const start = Number(fromVal) || 0;
  const end = Number(toVal) || 0;
  if (start === end || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
    el.textContent = formatter(end);
    return;
  }

  const t0 = performance.now();
  const diff = end - start;
  const easeOutCubic = (t) => 1 - (1 - t) ** 3;

  const step = (now) => {
    if (!el.isConnected) return;
    const p = Math.min(1, (now - t0) / duration);
    const val = Math.round(start + diff * easeOutCubic(p));
    el.textContent = formatter(val);
    if (p < 1) {
      requestAnimationFrame(step);
    } else {
      el.textContent = formatter(end);
    }
  };
  requestAnimationFrame(step);
}

export function pulseElement(el, className = 'is-digit-fade', duration = 150) {
  if (!el || prefersReducedMotion()) return;
  if (el._urpPulseTimer) {
    clearTimeout(el._urpPulseTimer);
    el._urpPulseTimer = null;
  }
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  el._urpPulseTimer = setTimeout(() => {
    el.classList.remove(className);
    el._urpPulseTimer = null;
  }, duration);
}

export function bindSheetDragGesture(handleEl, sheetEl, { onClose, onExpandChange, expandable = false } = {}) {
  if (!handleEl || !sheetEl) return;
  let startY = 0;
  let dy = 0;
  let lastY = 0;
  let lastTs = 0;
  let vy = 0;
  let active = false;
  const backdropEl = sheetEl.closest('.modal-backdrop, .sheet-backdrop');

  const reset = (animateBack = false) => {
    if (animateBack && !prefersReducedMotion()) {
      sheetEl.style.transition = 'transform 220ms cubic-bezier(0.34, 1.45, 0.64, 1)';
      sheetEl.style.transform = 'translate3d(0, 0, 0) scale(1)';
      if (backdropEl) {
        backdropEl.style.transition = 'opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)';
        backdropEl.style.opacity = '';
      }
      setTimeout(() => {
        if (!active) {
          sheetEl.style.transition = '';
          sheetEl.style.transform = '';
          if (backdropEl) backdropEl.style.transition = '';
        }
      }, 230);
    } else {
      sheetEl.style.transition = '';
      sheetEl.style.transform = '';
      if (backdropEl) {
        backdropEl.style.transition = '';
        backdropEl.style.opacity = '';
      }
    }
    active = false;
    dy = 0;
    vy = 0;
  };

  const onMove = (e) => {
    if (!active) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dt = Math.max(1, now - lastTs);
    vy = (e.clientY - lastY) / dt;
    lastY = e.clientY;
    lastTs = now;
    dy = e.clientY - startY;
    if (dy > 0) {
      // Natural progressive resistance past 160px
      const resisted = dy <= 160 ? dy : 160 + Math.pow(dy - 160, 0.78);
      const scale = Math.max(0.96, 1 - Math.min(0.04, resisted / 1600));
      sheetEl.style.transform = `translate3d(0, ${Math.min(resisted, 340).toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
      if (backdropEl) {
        const alpha = Math.max(0.18, 1 - Math.min(0.82, resisted / 320));
        backdropEl.style.opacity = alpha.toFixed(3);
      }
    } else if (dy < -4) {
      const pullUp = expandable ? Math.max(dy * 0.28, -28) : -Math.min(14, Math.pow(Math.abs(dy), 0.65));
      sheetEl.style.transform = `translate3d(0, ${pullUp.toFixed(1)}px, 0)`;
    }
  };

  const cleanupWindowListeners = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', onCancel);
  };

  const onCancel = () => {
    cleanupWindowListeners();
    reset(true);
  };

  const finish = () => {
    cleanupWindowListeners();
    if (!active) return;
    const isExpanded = sheetEl.classList.contains('is-expanded');
    if (expandable && !isExpanded && (dy < -36 || (dy < -18 && vy < -0.45)) && typeof onExpandChange === 'function') {
      reset(false);
      onExpandChange(true);
      return;
    }
    if (expandable && isExpanded && dy > 44 && dy <= 120 && vy < 0.65 && typeof onExpandChange === 'function') {
      reset(false);
      onExpandChange(false);
      return;
    }
    if ((dy > 72 || (dy > 32 && vy > 0.55)) && typeof onClose === 'function') {
      active = false;
      onClose();
      return;
    }
    reset(true);
  };

  handleEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('button, input, select, a')) return;
    startY = e.clientY;
    lastY = e.clientY;
    lastTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    dy = 0;
    vy = 0;
    active = true;
    sheetEl.style.transition = 'none';
    if (backdropEl) backdropEl.style.transition = 'none';
    try {
      handleEl.setPointerCapture?.(e.pointerId);
    } catch {}
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', onCancel);
  });
}

export function bindSwipeToDelete(rowEl, onDelete) {
  if (!rowEl || typeof onDelete !== 'function') return;
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let swiped = false;
  let dx = 0;

  const reset = () => {
    rowEl.style.transition = '';
    rowEl.style.transform = '';
    rowEl.classList.remove('is-swiping-delete');
    tracking = false;
    swiped = false;
    dx = 0;
  };

  rowEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startX = e.clientX;
    startY = e.clientY;
    tracking = true;
    swiped = false;
    dx = 0;
  });

  rowEl.addEventListener('pointermove', (e) => {
    if (!tracking) return;
    const moveX = e.clientX - startX;
    const moveY = e.clientY - startY;
    if (!swiped && Math.abs(moveY) > Math.abs(moveX)) {
      tracking = false;
      return;
    }
    if (moveX < -10) {
      swiped = true;
      dx = Math.max(-110, moveX);
      rowEl.style.transition = 'none';
      rowEl.style.transform = `translateX(${dx}px)`;
      rowEl.classList.toggle('is-swiping-delete', dx <= -64);
    }
  });

  const finish = () => {
    if (!tracking) return;
    if (swiped && dx <= -64) {
      rowEl.dataset.justSwiped = '1';
      triggerHaptic('warning');
      onDelete();
      return;
    }
    reset();
  };

  rowEl.addEventListener('pointerup', finish);
  rowEl.addEventListener('pointercancel', reset);
}

// ============================================================================
// Global Motion System — Reference Statistics "Fast Rebuild" View Transitions
// & Unified Smooth Widget Reorder Engine (FLIP + Dark/Light Highlight Pulse)
// ============================================================================

export const MOTION_TIMINGS = Object.freeze({
  leaveMs: 85,
  reducedLeaveMs: 60,
  enterMs: 190,
  staggerStepMs: 28,
  settleMs: 310,
  reducedSettleMs: 90,
  holdMs: 420,
  reorderExitMs: 220,
  reducedReorderExitMs: 60,
  flipMs: 240
});

let activeViewTransitionTimer = null;

/**
 * Play the reference Statistics "Fast Rebuild" exit→commit→staggered-enter transition
 * on any view container (e.g. `.urp-main`, tab panel, or subpage container).
 */
export function runGlobalViewTransition(containerEl, onCommit, {
  staggerSelector = '[data-motion-stagger], [data-ed-stagger]',
  win = globalThis
} = {}) {
  if (typeof onCommit !== 'function') return;
  const reduced = prefersReducedMotion(win);
  if (activeViewTransitionTimer) {
    clearTimeout(activeViewTransitionTimer);
    activeViewTransitionTimer = null;
  }

  const commitAndEnter = () => {
    activeViewTransitionTimer = null;
    const nextContainer = onCommit() || containerEl;
    if (!nextContainer || !nextContainer.classList) return;
    nextContainer.classList.remove('urp-view-leaving', 'urp-view-entering', 'urp-view-entering-reduced');
    const targets = nextContainer.querySelectorAll(staggerSelector);
    if (targets.length === 0) {
      // Tag immediate semantic blocks cleanly so any page gets gentle staggered rebuild
      const directKids = [...nextContainer.children].filter((el) => el.nodeType === 1 && !el.hidden);
      directKids.slice(0, 5).forEach((el, idx) => {
        if (!el.hasAttribute('data-motion-stagger')) {
          el.setAttribute('data-motion-stagger', String(idx));
        }
      });
    }
    void nextContainer.offsetWidth;
    nextContainer.classList.add(reduced ? 'urp-view-entering-reduced' : 'urp-view-entering');
    const settleMs = reduced ? MOTION_TIMINGS.reducedSettleMs : MOTION_TIMINGS.settleMs;
    if (nextContainer._urpEnterTimer) clearTimeout(nextContainer._urpEnterTimer);
    nextContainer._urpEnterTimer = setTimeout(() => {
      nextContainer.classList.remove('urp-view-entering', 'urp-view-entering-reduced');
      nextContainer._urpEnterTimer = null;
    }, settleMs);
  };

  if (!containerEl || !containerEl.classList || reduced) {
    commitAndEnter();
    return;
  }

  containerEl.classList.remove('urp-view-entering', 'urp-view-entering-reduced');
  containerEl.classList.add('urp-view-leaving');
  activeViewTransitionTimer = setTimeout(commitAndEnter, MOTION_TIMINGS.leaveMs);
}

/**
 * Shared-element / container-transform expand (start at once, ease-out, fill while moving).
 * Applied selectively to key container opens rather than every navigation.
 */
let lastSharedOrigin = null;

export function runSharedElementExpand(sourceEl, onCommit, targetSelector, {
  fillSelector = '.tx-row-flat, .day-tx-row, .manual-amount-wrap, .manual-fields, .inset-group',
  durationMs = 500,
  originKey = '',
  win = globalThis
} = {}) {
  if (typeof onCommit !== 'function') return;
  if (prefersReducedMotion(win) || !sourceEl || typeof sourceEl.getBoundingClientRect !== 'function' || typeof document === 'undefined') {
    onCommit();
    return;
  }
  const fromRect = sourceEl.getBoundingClientRect();
  if (fromRect.width > 0 && fromRect.height > 0) {
    lastSharedOrigin = {
      key: originKey || targetSelector || 'shared',
      rect: { left: fromRect.left, top: fromRect.top, width: fromRect.width, height: fromRect.height }
    };
  }
  onCommit();

  const targetEl = document.querySelector(targetSelector);
  if (!targetEl || typeof targetEl.getBoundingClientRect !== 'function' || fromRect.width <= 0 || fromRect.height <= 0) {
    return;
  }

  const toRect = targetEl.getBoundingClientRect();
  if (toRect.width <= 0 || toRect.height <= 0) return;

  const dx = fromRect.left - toRect.left;
  const dy = fromRect.top - toRect.top;
  const sx = Math.max(0.16, Math.min(1.2, fromRect.width / toRect.width));
  const sy = Math.max(0.12, Math.min(1.2, fromRect.height / toRect.height));

  targetEl.style.transformOrigin = 'top left';
  targetEl.style.willChange = 'transform, opacity';
  targetEl.style.transition = 'none';
  targetEl.style.borderRadius = '22px';
  targetEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  targetEl.style.opacity = '0.86';

  const fills = [...targetEl.querySelectorAll(fillSelector)].slice(0, 6);
  fills.forEach((el, idx) => {
    el.style.transition = 'none';
    el.style.opacity = '0';
    el.style.transform = 'translate3d(0, 10px, 0)';
    el.dataset.glideFillIdx = String(idx);
  });

  void targetEl.offsetWidth;

  const raf = typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame.bind(win) : (fn) => setTimeout(fn, 16);
  raf(() => {
    targetEl.style.transition = `transform ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${Math.round(durationMs * 0.72)}ms ease-out, border-radius ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1)`;
    targetEl.style.borderRadius = '0px';
    targetEl.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
    targetEl.style.opacity = '1';

    fills.forEach((el, idx) => {
      const delay = 70 + idx * 38;
      el.style.transition = `opacity 320ms ease-out ${delay}ms, transform 380ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms`;
      el.style.opacity = '1';
      el.style.transform = 'translate3d(0, 0, 0)';
    });

    setTimeout(() => {
      if (targetEl.isConnected) {
        targetEl.style.transition = '';
        targetEl.style.borderRadius = '';
        targetEl.style.transform = '';
        targetEl.style.opacity = '';
        targetEl.style.transformOrigin = '';
        targetEl.style.willChange = '';
      }
      fills.forEach((el) => {
        if (el.isConnected) {
          el.style.transition = '';
          el.style.opacity = '';
          el.style.transform = '';
        }
      });
    }, durationMs + 160);
  });
}

/**
 * Reverse shared-element / container-transform collapse ("Back goes back").
 */
export function runSharedElementCollapse(targetEl, onCommit, {
  originKey = '',
  fallbackSelector = '',
  durationMs = 420,
  win = globalThis
} = {}) {
  if (typeof onCommit !== 'function') return;
  if (prefersReducedMotion(win) || !targetEl || typeof targetEl.getBoundingClientRect !== 'function' || typeof document === 'undefined') {
    lastSharedOrigin = null;
    onCommit();
    return;
  }

  let toRect = null;
  if (fallbackSelector) {
    const fbEl = document.querySelector(fallbackSelector);
    if (fbEl && typeof fbEl.getBoundingClientRect === 'function') {
      const r = fbEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) toRect = r;
    }
  }
  if (!toRect && lastSharedOrigin && (!originKey || lastSharedOrigin.key === originKey)) {
    toRect = lastSharedOrigin.rect;
  }
  if (!toRect) {
    lastSharedOrigin = null;
    onCommit();
    return;
  }

  const fromRect = targetEl.getBoundingClientRect();
  if (fromRect.width <= 0 || fromRect.height <= 0) {
    lastSharedOrigin = null;
    onCommit();
    return;
  }

  const dx = toRect.left - fromRect.left;
  const dy = toRect.top - fromRect.top;
  const sx = Math.max(0.16, Math.min(1.1, toRect.width / fromRect.width));
  const sy = Math.max(0.12, Math.min(1.1, toRect.height / fromRect.height));

  const backdropEl = targetEl.closest?.('.sheet-backdrop') || null;
  targetEl.style.transformOrigin = 'top left';
  targetEl.style.willChange = 'transform, opacity';
  targetEl.style.pointerEvents = 'none';
  targetEl.style.transition = `transform ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${Math.round(durationMs * 0.8)}ms ease-out, border-radius ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1)`;
  targetEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  targetEl.style.opacity = '0';
  targetEl.style.borderRadius = '20px';

  if (backdropEl) {
    backdropEl.style.transition = `opacity ${Math.round(durationMs * 0.85)}ms ease-out`;
    backdropEl.style.opacity = '0';
  }

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    lastSharedOrigin = null;
    onCommit();
  };
  setTimeout(finish, durationMs);
}

function stripIdsAndNormalizeLayer(node) {
  if (!node) return null;
  if (typeof node.removeAttribute === 'function') {
    node.removeAttribute('id');
  }
  if (typeof node.querySelectorAll === 'function') {
    node.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  }
  if (node.style) {
    Object.assign(node.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      margin: '0',
      transform: 'none',
      pointerEvents: 'none',
      visibility: 'visible',
      boxSizing: 'border-box'
    });
  }
  return node;
}

const CARD_MORPH_PARTS = [
  { key: 'icon', selector: '.wc-icon-badge', scaleBy: 'width' },
  { key: 'chip', selector: '.wc-chip', scaleBy: 'width' },
  { key: 'type', selector: '.wc-sub, .cc-slate-vtype', scaleBy: 'height' },
  { key: 'name', selector: '.wc-name, .cc-slate-vname', scaleBy: 'height' },
  { key: 'balLabel', selector: '.wc-bal-label', scaleBy: 'height' },
  { key: 'balVal', selector: '.wc-bal-val, .cc-slate-vbal', scaleBy: 'height' }
];

const CARD_MORPH_FG_ROWS = '.wc-top-row, .wc-mid-row, .wc-bot-row, .cc-slate-vtop, .cc-slate-vmid, .cc-slate-vbot';

const CARD_PART_COPY_PROPS = [
  'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight',
  'textTransform', 'color', 'opacity', 'whiteSpace', 'fontVariantNumeric',
  'display', 'alignItems', 'justifyContent', 'background', 'backgroundColor',
  'backgroundImage', 'border', 'borderRadius', 'boxShadow', 'padding'
];

/**
 * Lightweight viewport rect snapshot for pure-GPU FLIP card morphs.
 */
export function captureCardSnapshot(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') {
    return { rect: null, style: null, snapshotNode: null, partRects: {} };
  }
  return { rect: el.getBoundingClientRect(), style: null, snapshotNode: null, partRects: {} };
}

/**
 * Cancel and remove all floating card morph stages/scrims safely (anti-orphan guard).
 */
export function removeAllCardMorphOverlays(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.body) return;
  doc.body.querySelectorAll('.urp-morph-stage, .urp-pull-morph-proxy, .urp-pull-scrim').forEach((node) => {
    try {
      if (typeof node.getAnimations === 'function') {
        node.getAnimations({ subtree: true }).forEach((a) => {
          try { a.cancel(); } catch {}
        });
      }
    } catch {}
    node.remove();
  });
}

function cloneCardArtInto(sourceEl, targetBox, doc) {
  const artNode = sourceEl?.querySelector?.('.wc-art');
  if (!artNode || typeof artNode.cloneNode !== 'function') return;
  const artClone = artNode.cloneNode(true);
  if (artClone.style) {
    artClone.style.objectFit = artClone.classList?.contains('wc-art-photo') ? 'cover' : 'fill';
    artClone.style.width = '100%';
    artClone.style.height = '100%';
  }
  targetBox.appendChild(artClone);
}

function buildMorphCardSurface(sourceEl, maxW, maxH, baseCx, baseCy, doc, horizEl, vertEl, hRect, vRect, initialKind) {
  const styleTokens = Array.from(sourceEl?.classList || []).filter(
    (c) => c.startsWith('wc-style-') || c === 'has-custom-surface' || c === 'is-light-surface'
  );
  const surface = doc.createElement('div');
  surface.className = ['urp-wallet-card', ...styleTokens, 'urp-pull-morph-proxy', 'urp-morph-surface'].join(' ');
  const surfStyle = sourceEl?.getAttribute?.('style') || '';
  if (surfStyle) surface.setAttribute('style', surfStyle);
  const surfLeft = baseCx - maxW / 2;
  const surfTop = baseCy - maxH / 2;
  const initRect = initialKind === 'vert' ? vRect : hRect;
  const initRadius = initialKind === 'vert' ? 24 : 22;
  const padX = Math.max(0, (maxW - initRect.width) / 2);
  const padY = Math.max(0, (maxH - initRect.height) / 2);

  Object.assign(surface.style, {
    position: 'fixed',
    zIndex: '1',
    left: `${surfLeft.toFixed(1)}px`,
    top: `${surfTop.toFixed(1)}px`,
    width: `${maxW.toFixed(1)}px`,
    height: `${maxH.toFixed(1)}px`,
    margin: '0',
    padding: '0',
    border: 'none',
    borderRadius: `${initRadius}px`,
    pointerEvents: 'none',
    overflow: 'hidden',
    transition: 'none',
    transformOrigin: 'center center',
    transform: 'translate3d(0, 0, 0)',
    clipPath: `inset(${padY.toFixed(1)}px ${padX.toFixed(1)}px ${padY.toFixed(1)}px ${padX.toFixed(1)}px round ${initRadius}px)`,
    webkitClipPath: `inset(${padY.toFixed(1)}px ${padX.toFixed(1)}px ${padY.toFixed(1)}px ${padX.toFixed(1)}px round ${initRadius}px)`,
    opacity: '1',
    boxSizing: 'border-box'
  });

  // Un-squashed horizontal artwork layer (exact horiz dims, centered)
  const hArtWrap = doc.createElement('div');
  Object.assign(hArtWrap.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: `${hRect.width.toFixed(1)}px`,
    height: `${hRect.height.toFixed(1)}px`,
    transform: 'translate3d(-50%, -50%, 0)',
    pointerEvents: 'none',
    opacity: initialKind === 'horiz' ? '1' : '0',
    willChange: 'opacity'
  });
  cloneCardArtInto(horizEl || sourceEl, hArtWrap, doc);

  // Un-squashed vertical artwork layer (exact vert dims, centered -> never gepeng!)
  const vArtWrap = doc.createElement('div');
  Object.assign(vArtWrap.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: `${vRect.width.toFixed(1)}px`,
    height: `${vRect.height.toFixed(1)}px`,
    transform: 'translate3d(-50%, -50%, 0)',
    pointerEvents: 'none',
    opacity: initialKind === 'vert' ? '1' : '0',
    willChange: 'opacity'
  });
  cloneCardArtInto(vertEl || sourceEl, vArtWrap, doc);

  surface.append(hArtWrap, vArtWrap);
  return { surface, hArtWrap, vArtWrap };
}

/**
 * Pure-GPU compositor morph stage (transform + clip-path + opacity ONLY).
 * Zero layout reflow and zero artwork stretching/gepeng at any aspect ratio.
 */
export function createGpuCardMorphStage({
  fromEl = null,
  horizEl = null,
  horizRect = null,
  vertEl = null,
  vertRect = null,
  initialKind = 'horiz',
  doc = typeof document !== 'undefined' ? document : null
} = {}) {
  if (!doc?.body) return null;
  const hRect = horizRect && horizRect.width > 0 && horizRect.height > 0
    ? { left: horizRect.left, top: horizRect.top, width: horizRect.width, height: horizRect.height }
    : { left: 22, top: 120, width: 346, height: 200 };
  const vRect = vertRect && vertRect.width > 0 && vertRect.height > 0
    ? { left: vertRect.left, top: vertRect.top, width: vertRect.width, height: vertRect.height }
    : {
        left: hRect.left + (hRect.width - 224) / 2,
        top: hRect.top + (hRect.height - 344) / 2,
        width: 224,
        height: 344
      };

  const maxW = Math.max(hRect.width, vRect.width);
  const maxH = Math.max(hRect.height, vRect.height);
  const baseRect = initialKind === 'vert' ? vRect : hRect;
  const baseCx = baseRect.left + baseRect.width / 2;
  const baseCy = baseRect.top + baseRect.height / 2;
  const initRadius = initialKind === 'vert' ? 24 : 22;

  const stage = doc.createElement('div');
  stage.className = 'urp-morph-stage';
  const surfaceSource = fromEl || (initialKind === 'vert' ? vertEl : horizEl);

  const shadowPlate = doc.createElement('div');
  shadowPlate.className = 'urp-morph-shadow';
  Object.assign(shadowPlate.style, {
    left: `${baseRect.left.toFixed(1)}px`,
    top: `${baseRect.top.toFixed(1)}px`,
    width: `${baseRect.width.toFixed(1)}px`,
    height: `${baseRect.height.toFixed(1)}px`,
    borderRadius: `${initRadius}px`,
    transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)'
  });

  const { surface, hArtWrap, vArtWrap } = buildMorphCardSurface(
    surfaceSource,
    maxW,
    maxH,
    baseCx,
    baseCy,
    doc,
    horizEl,
    vertEl,
    hRect,
    vRect,
    initialKind
  );

  const isLight = Boolean(surfaceSource?.classList?.contains('is-light-surface'));
  const inkStyle = surfaceSource?.getAttribute?.('style') || '';

  const hLayer = doc.createElement('div');
  hLayer.className = `urp-morph-layer${isLight ? ' is-light-surface' : ''}`;
  hLayer.setAttribute('data-proxy-horiz', '1');
  if (inkStyle) hLayer.setAttribute('style', inkStyle);
  const hLeft = baseCx - hRect.width / 2;
  const hTop = baseCy - hRect.height / 2;
  Object.assign(hLayer.style, {
    position: 'fixed',
    zIndex: '2',
    left: `${hLeft.toFixed(1)}px`,
    top: `${hTop.toFixed(1)}px`,
    width: `${hRect.width.toFixed(1)}px`,
    height: `${hRect.height.toFixed(1)}px`,
    padding: '18px 20px 16px',
    background: 'none',
    border: 'none',
    boxShadow: 'none',
    transformOrigin: 'center center',
    transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
    opacity: initialKind === 'horiz' ? '1' : '0'
  });
  if (horizEl?.querySelector) {
    ['.wc-top-row', '.wc-mid-row', '.wc-bot-row'].forEach((sel) => {
      const row = horizEl.querySelector(sel);
      if (row && typeof row.cloneNode === 'function') hLayer.appendChild(row.cloneNode(true));
    });
    const vNameTxt = vertEl?.querySelector?.('.cc-slate-vname')?.textContent;
    const hNameEl = hLayer.querySelector('.wc-name');
    if (vNameTxt && hNameEl) hNameEl.textContent = vNameTxt;
  }

  const vLayer = doc.createElement('div');
  vLayer.className = `urp-morph-layer${isLight ? ' is-light-surface' : ''}`;
  vLayer.setAttribute('data-proxy-vert', '1');
  if (inkStyle) vLayer.setAttribute('style', inkStyle);
  const vLeft = baseCx - vRect.width / 2;
  const vTop = baseCy - vRect.height / 2;
  Object.assign(vLayer.style, {
    position: 'fixed',
    zIndex: '2',
    left: `${vLeft.toFixed(1)}px`,
    top: `${vTop.toFixed(1)}px`,
    width: `${vRect.width.toFixed(1)}px`,
    height: `${vRect.height.toFixed(1)}px`,
    padding: '20px',
    background: 'none',
    border: 'none',
    boxShadow: 'none',
    transformOrigin: 'center center',
    transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
    opacity: initialKind === 'vert' ? '1' : '0'
  });
  if (vertEl?.querySelector && vertEl.querySelector('.cc-slate-vtop')) {
    ['.cc-slate-vtop', '.cc-slate-vmid', '.cc-slate-vbot'].forEach((sel) => {
      const row = vertEl.querySelector(sel);
      if (row && typeof row.cloneNode === 'function') vLayer.appendChild(row.cloneNode(true));
    });
  } else if (horizEl?.querySelector) {
    const iconClone = horizEl.querySelector('.wc-icon-badge')?.cloneNode(true);
    const chipClone = horizEl.querySelector('.wc-chip')?.cloneNode(true);
    const vTopRow = doc.createElement('div');
    vTopRow.className = 'cc-slate-vtop';
    if (iconClone) vTopRow.appendChild(iconClone);
    if (chipClone) vTopRow.appendChild(chipClone);

    const vMidRow = doc.createElement('div');
    vMidRow.className = 'cc-slate-vmid';
    const vType = doc.createElement('div');
    vType.className = 'cc-slate-vtype';
    vType.textContent = horizEl.querySelector('.wc-sub')?.textContent || '';
    const vName = doc.createElement('div');
    vName.className = 'cc-slate-vname';
    vName.textContent = horizEl.querySelector('.wc-name')?.textContent || '';
    vMidRow.append(vType, vName);

    const vBotRow = doc.createElement('div');
    vBotRow.className = 'cc-slate-vbot';
    const vBalLbl = doc.createElement('div');
    vBalLbl.className = 'wc-bal-label';
    vBalLbl.textContent = 'Saldo Dompet';
    const vBalVal = doc.createElement('div');
    vBalVal.className = 'cc-slate-vbal tabular-nums';
    vBalVal.textContent = horizEl.querySelector('.wc-bal-val')?.textContent || '';
    vBotRow.append(vBalLbl, vBalVal);

    vLayer.append(vTopRow, vMidRow, vBotRow);
  }

  stage.append(shadowPlate, surface, hLayer, vLayer);
  stage._morph = {
    shadowPlate,
    surface,
    hArtWrap,
    vArtWrap,
    hLayer,
    vLayer,
    maxW,
    maxH,
    surfaceBase: { cx: baseCx, cy: baseCy, width: baseRect.width, height: baseRect.height },
    horizBase: { cx: baseCx, cy: baseCy, width: hRect.width, height: hRect.height },
    vertBase: { cx: baseCx, cy: baseCy, width: vRect.width, height: vRect.height },
    current: {
      cx: baseCx,
      cy: baseCy,
      width: baseRect.width,
      height: baseRect.height,
      radius: initRadius,
      hOp: initialKind === 'horiz' ? 1 : 0,
      vOp: initialKind === 'vert' ? 1 : 0,
      hScale: initialKind === 'horiz' ? 1 : Math.min(1, baseRect.width / hRect.width),
      vScale: initialKind === 'vert' ? 1 : Math.min(1, baseRect.height / vRect.height)
    }
  };
  doc.body.appendChild(stage);
  return stage;
}

/**
 * 1:1 scrubbed pure-GPU update (transform + clip-path + opacity -> 0 layout, 0 artwork distortion).
 */
export function updateGpuCardMorphStage(stage, { cx, cy, width, height, hOp, vOp }) {
  const m = stage?._morph;
  if (!m) return;
  const dx = cx - m.surfaceBase.cx;
  const dy = cy - m.surfaceBase.cy;
  const sx = Math.max(0.2, width / m.surfaceBase.width);
  const sy = Math.max(0.2, height / m.surfaceBase.height);
  m.shadowPlate.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;

  const padX = Math.max(0, (m.maxW - width) / 2);
  const padY = Math.max(0, (m.maxH - height) / 2);
  const ratio = Math.max(0, Math.min(1, (height - m.horizBase.height) / Math.max(1, m.vertBase.height - m.horizBase.height)));
  const radius = 22 + 2 * ratio;
  const clipStr = `inset(${padY.toFixed(1)}px ${padX.toFixed(1)}px ${padY.toFixed(1)}px ${padX.toFixed(1)}px round ${radius.toFixed(1)}px)`;
  m.surface.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  m.surface.style.clipPath = clipStr;
  m.surface.style.webkitClipPath = clipStr;

  const artBlend = Math.max(0, Math.min(1, (ratio - 0.15) / 0.70));
  m.hArtWrap.style.opacity = (1 - artBlend).toFixed(3);
  m.vArtWrap.style.opacity = artBlend.toFixed(3);

  const hDx = cx - m.horizBase.cx;
  const hDy = cy - m.horizBase.cy;
  const hScale = Math.max(0.74, Math.min(1, width / m.horizBase.width));
  m.hLayer.style.transform = `translate3d(${hDx.toFixed(1)}px, ${hDy.toFixed(1)}px, 0) scale3d(${hScale.toFixed(4)}, ${hScale.toFixed(4)}, 1)`;
  m.hLayer.style.opacity = hOp.toFixed(3);

  const vDx = cx - m.vertBase.cx;
  const vDy = cy - m.vertBase.cy;
  const vScale = Math.max(0.74, Math.min(1, height / m.vertBase.height));
  m.vLayer.style.transform = `translate3d(${vDx.toFixed(1)}px, ${vDy.toFixed(1)}px, 0) scale3d(${vScale.toFixed(4)}, ${vScale.toFixed(4)}, 1)`;
  m.vLayer.style.opacity = vOp.toFixed(3);

  m.current = { cx, cy, width, height, radius, hOp, vOp, hScale, vScale };
}

/**
 * Hardware-accelerated WAAPI flight to exact target rect (100% transform + clip-path + opacity).
 */
export function flyGpuCardMorphStage(stage, {
  toRect = null,
  toEl = null,
  targetKind = 'vert',
  durationMs = 420,
  callOnDoneBeforeFade = false,
  onDone = null
} = {}) {
  const finishCallback = typeof onDone === 'function' ? onDone : null;
  const m = stage?._morph;
  if (!m || !toRect || toRect.width <= 0 || toRect.height <= 0 || typeof m.surface.animate !== 'function') {
    if (stage?.remove) stage.remove();
    if (toEl?.style) {
      toEl.style.transition = '';
      toEl.style.opacity = '';
    }
    finishCallback?.();
    return;
  }

  const cur = m.current;
  const toCx = toRect.left + toRect.width / 2;
  const toCy = toRect.top + toRect.height / 2;
  const endRadius = targetKind === 'vert' ? 24 : 22;
  const startDx = cur.cx - toCx;
  const startDy = cur.cy - toCy;
  const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

  // Rebase shadow plate
  Object.assign(m.shadowPlate.style, {
    left: `${toRect.left.toFixed(1)}px`,
    top: `${toRect.top.toFixed(1)}px`,
    width: `${toRect.width.toFixed(1)}px`,
    height: `${toRect.height.toFixed(1)}px`,
    borderRadius: `${endRadius}px`,
    transform: ''
  });
  const startSx = Math.max(0.2, cur.width / toRect.width);
  const startSy = Math.max(0.2, cur.height / toRect.height);
  m.shadowPlate.animate(
    [
      { transform: `translate3d(${startDx.toFixed(1)}px, ${startDy.toFixed(1)}px, 0) scale3d(${startSx.toFixed(4)}, ${startSy.toFixed(4)}, 1)` },
      { transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)' }
    ],
    { duration: durationMs, easing: ease, fill: 'forwards' }
  );

  // Rebase un-squashed surface ONCE to center on target
  const surfLeft = toCx - m.maxW / 2;
  const surfTop = toCy - m.maxH / 2;
  const startPadX = Math.max(0, (m.maxW - cur.width) / 2);
  const startPadY = Math.max(0, (m.maxH - cur.height) / 2);
  const endPadX = Math.max(0, (m.maxW - toRect.width) / 2);
  const endPadY = Math.max(0, (m.maxH - toRect.height) / 2);
  const startClip = `inset(${startPadY.toFixed(1)}px ${startPadX.toFixed(1)}px ${startPadY.toFixed(1)}px ${startPadX.toFixed(1)}px round ${(cur.radius || 23).toFixed(1)}px)`;
  const endClip = `inset(${endPadY.toFixed(1)}px ${endPadX.toFixed(1)}px ${endPadY.toFixed(1)}px ${endPadX.toFixed(1)}px round ${endRadius}px)`;
  Object.assign(m.surface.style, {
    left: `${surfLeft.toFixed(1)}px`,
    top: `${surfTop.toFixed(1)}px`,
    transform: '',
    clipPath: endClip,
    webkitClipPath: endClip
  });

  const surfAnim = m.surface.animate(
    [
      { transform: `translate3d(${startDx.toFixed(1)}px, ${startDy.toFixed(1)}px, 0)`, clipPath: startClip },
      { transform: 'translate3d(0, 0, 0)', clipPath: endClip }
    ],
    { duration: durationMs, easing: ease, fill: 'forwards' }
  );

  const toHoriz = targetKind === 'horiz';
  if (typeof m.hArtWrap.animate === 'function') {
    const curHOp = parseFloat(m.hArtWrap.style.opacity || '0');
    m.hArtWrap.animate([{ opacity: curHOp }, { opacity: toHoriz ? 1 : 0 }], {
      duration: Math.round(durationMs * 0.72),
      easing: ease,
      fill: 'forwards'
    });
  }
  if (typeof m.vArtWrap.animate === 'function') {
    const curVOp = parseFloat(m.vArtWrap.style.opacity || '0');
    m.vArtWrap.animate([{ opacity: curVOp }, { opacity: toHoriz ? 0 : 1 }], {
      duration: Math.round(durationMs * 0.72),
      easing: ease,
      fill: 'forwards'
    });
  }

  // Rebase hLayer & vLayer ONCE to center on target
  const hEndW = toHoriz ? toRect.width : m.horizBase.width;
  const hEndH = toHoriz ? toRect.height : m.horizBase.height;
  Object.assign(m.hLayer.style, {
    left: `${(toCx - hEndW / 2).toFixed(1)}px`,
    top: `${(toCy - hEndH / 2).toFixed(1)}px`,
    width: `${hEndW.toFixed(1)}px`,
    height: `${hEndH.toFixed(1)}px`,
    transform: ''
  });
  const vEndW = !toHoriz ? toRect.width : m.vertBase.width;
  const vEndH = !toHoriz ? toRect.height : m.vertBase.height;
  Object.assign(m.vLayer.style, {
    left: `${(toCx - vEndW / 2).toFixed(1)}px`,
    top: `${(toCy - vEndH / 2).toFixed(1)}px`,
    width: `${vEndW.toFixed(1)}px`,
    height: `${vEndH.toFixed(1)}px`,
    transform: ''
  });

  const hEndScale = toHoriz ? 1 : 0.84;
  const vEndScale = toHoriz ? 0.84 : 1;

  if (typeof m.hLayer.animate === 'function') {
    m.hLayer.animate(
      [
        { transform: `translate3d(${startDx.toFixed(1)}px, ${startDy.toFixed(1)}px, 0) scale3d(${cur.hScale.toFixed(4)}, ${cur.hScale.toFixed(4)}, 1)` },
        { transform: `translate3d(0, 0, 0) scale3d(${hEndScale}, ${hEndScale}, 1)` }
      ],
      { duration: durationMs, easing: ease, fill: 'forwards' }
    );
    if (toHoriz) {
      if (cur.hOp < 0.99) {
        m.hLayer.animate([{ opacity: cur.hOp }, { opacity: 1 }], {
          delay: cur.hOp < 0.05 ? Math.round(durationMs * 0.14) : 0,
          duration: Math.round(durationMs * 0.62),
          easing: ease,
          fill: 'forwards'
        });
      } else {
        m.hLayer.style.opacity = '1';
      }
    } else if (cur.hOp > 0.01) {
      m.hLayer.animate([{ opacity: cur.hOp }, { opacity: 0 }], {
        duration: Math.round(durationMs * 0.38),
        easing: ease,
        fill: 'forwards'
      });
    } else {
      m.hLayer.style.opacity = '0';
    }
  }

  if (typeof m.vLayer.animate === 'function') {
    m.vLayer.animate(
      [
        { transform: `translate3d(${startDx.toFixed(1)}px, ${startDy.toFixed(1)}px, 0) scale3d(${cur.vScale.toFixed(4)}, ${cur.vScale.toFixed(4)}, 1)` },
        { transform: `translate3d(0, 0, 0) scale3d(${vEndScale}, ${vEndScale}, 1)` }
      ],
      { duration: durationMs, easing: ease, fill: 'forwards' }
    );
    if (!toHoriz) {
      if (cur.vOp < 0.99) {
        m.vLayer.animate([{ opacity: cur.vOp }, { opacity: 1 }], {
          delay: cur.vOp < 0.05 ? Math.round(durationMs * 0.14) : 0,
          duration: Math.round(durationMs * 0.62),
          easing: ease,
          fill: 'forwards'
        });
      } else {
        m.vLayer.style.opacity = '1';
      }
    } else if (cur.vOp > 0.01) {
      m.vLayer.animate([{ opacity: cur.vOp }, { opacity: 0 }], {
        duration: Math.round(durationMs * 0.38),
        easing: ease,
        fill: 'forwards'
      });
    } else {
      m.vLayer.style.opacity = '0';
    }
  }

  let finished = false;
  const settle = () => {
    if (finished) return;
    finished = true;
    if (toEl?.isConnected && toEl?.style) {
      toEl.style.transition = 'none';
      toEl.style.opacity = '1';
    }
    const clearTarget = () => {
      if (toEl?.isConnected && toEl?.style) {
        toEl.style.transition = '';
        toEl.style.opacity = '';
      }
    };
    if (callOnDoneBeforeFade) {
      clearTarget();
      finishCallback?.();
    }
    if (typeof stage.animate === 'function') {
      let faded = false;
      const doneFade = () => {
        if (faded) return;
        faded = true;
        stage.remove();
        if (!callOnDoneBeforeFade) {
          clearTarget();
          finishCallback?.();
        }
      };
      const fadeAnim = stage.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 35,
        easing: 'ease-out',
        fill: 'forwards'
      });
      fadeAnim.finished.then(doneFade, doneFade);
      setTimeout(doneFade, 55);
    } else {
      stage.remove();
      if (!callOnDoneBeforeFade) {
        clearTarget();
        finishCallback?.();
      }
    }
  };
  surfAnim.finished.then(settle, settle);
  setTimeout(settle, durationMs + 80);
}

/**
 * 100% GPU-composited card morph (transform + opacity only, zero layout/paint jank).
 * Supports seamless handoff from an interactive scrubbed drag stage or direct hold/tap.
 */
export function morphCardBetweenRects({
  fromEl = null,
  fromRect = null,
  toEl = null,
  toRect = null,
  activeProxy = null,
  reverse = false,
  durationMs = 420,
  onDone = null,
  win = globalThis
} = {}) {
  const doc = win?.document || (typeof document !== 'undefined' ? document : null);
  const finishCallback = typeof onDone === 'function' ? onDone : null;
  if (
    prefersReducedMotion(win) ||
    !doc?.body ||
    !fromRect ||
    !toRect ||
    fromRect.width <= 0 ||
    fromRect.height <= 0 ||
    toRect.width <= 0 ||
    toRect.height <= 0
  ) {
    if (activeProxy?.remove) activeProxy.remove();
    if (toEl?.style) {
      toEl.style.transition = '';
      toEl.style.opacity = '';
    }
    finishCallback?.();
    return;
  }

  const targetKind = reverse ? 'horiz' : (toRect.height > toRect.width ? 'vert' : 'horiz');

  // If caller handed in an active GPU morph stage, fly directly from live presentation box
  if (activeProxy?._morph) {
    if (toEl?.style) {
      toEl.style.transition = 'none';
      toEl.style.opacity = '0';
    }
    flyGpuCardMorphStage(activeProxy, {
      toRect,
      toEl,
      targetKind,
      durationMs,
      callOnDoneBeforeFade: reverse,
      onDone: finishCallback
    });
    return;
  }

  // Otherwise construct a fresh GPU morph stage from fromEl/toEl and launch compositor flight
  const stage = createGpuCardMorphStage({
    fromEl: fromEl || toEl,
    horizEl: reverse ? toEl : fromEl,
    horizRect: reverse ? toRect : fromRect,
    vertEl: reverse ? fromEl : toEl,
    vertRect: reverse ? fromRect : toRect,
    initialKind: reverse ? 'vert' : (fromRect.height > fromRect.width ? 'vert' : 'horiz'),
    doc
  });
  if (!stage) {
    if (toEl?.style) {
      toEl.style.transition = '';
      toEl.style.opacity = '';
    }
    finishCallback?.();
    return;
  }
  if (toEl?.style) {
    toEl.style.transition = 'none';
    toEl.style.opacity = '0';
  }
  flyGpuCardMorphStage(stage, {
    toRect,
    toEl,
    targetKind,
    durationMs,
    callOnDoneBeforeFade: reverse,
    onDone: finishCallback
  });
}

/**
 * Smoothly exit widget reorder mode before committing state (no abrupt snap).
 */
export function exitWidgetReorderSmoothly(gridEl, doneBtnEl, onCommit, { win = globalThis } = {}) {
  if (typeof onCommit !== 'function') return;
  const reduced = prefersReducedMotion(win);
  if (!gridEl || !gridEl.classList || !gridEl.classList.contains('is-reordering')) {
    onCommit();
    return;
  }
  if (gridEl._urpExitTimer) return; // already exiting smoothly
  gridEl.classList.remove('is-reorder-entering');
  gridEl.classList.add('is-reorder-exiting');
  if (doneBtnEl && doneBtnEl.classList) {
    doneBtnEl.classList.add('is-exiting');
  }
  const waitMs = reduced ? MOTION_TIMINGS.reducedReorderExitMs : MOTION_TIMINGS.reorderExitMs;
  gridEl._urpExitTimer = setTimeout(() => {
    gridEl._urpExitTimer = null;
    gridEl.classList.remove('is-reordering', 'is-reorder-exiting');
    onCommit();
  }, waitMs);
}

/**
 * Animate displaced sibling element smoothly via FLIP (zero teleporting).
 */
function animateFlipShift(el, deltaY, reduced) {
  if (!el || !deltaY || Math.abs(deltaY) < 1 || reduced) return;
  el.style.transition = 'none';
  el.style.transform = `translate3d(0, ${deltaY.toFixed(1)}px, 0)`;
  void el.offsetWidth;
  el.style.transition = `transform ${MOTION_TIMINGS.flipMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
  el.style.transform = 'translate3d(0, 0, 0)';
  if (el._urpFlipTimer) clearTimeout(el._urpFlipTimer);
  el._urpFlipTimer = setTimeout(() => {
    if (!el.classList.contains('is-dragging')) {
      el.style.transition = '';
      el.style.transform = '';
    }
    el._urpFlipTimer = null;
  }, MOTION_TIMINGS.flipMs + 20);
}

/**
 * Unified Smooth Widget Reorder Controller for ALL reorderable widget surfaces
 * (Home widgets, Statistics Sorotan Periode, Statistics Dompet).
 * - Long-press (420ms) → smooth highlight pulse enter (zero layout jump)
 * - Drag → 1:1 pointer follow + FLIP smooth sibling gliding + smooth drop settle
 * - Exit (`Selesai` or outside tap) → smooth fade-out settle via `exitWidgetReorderSmoothly`
 */
export function bindUnifiedWidgetReorder({
  gridEl,
  scopeEl,
  itemSelector,
  idAttr,
  doneBtnSelector,
  isReordering,
  onEnterReorder,
  onExitReorder,
  onOrderCommit,
  onSuppressClick,
  ignoreTargetSelector = 'input, select, a, [data-no-reorder-hold]'
} = {}) {
  if (!gridEl || !itemSelector) return;
  const reduced = prefersReducedMotion();

  if (isReordering && gridEl.classList.contains('is-reordering')) {
    gridEl.classList.add('is-reorder-entering');
    setTimeout(() => gridEl.classList.remove('is-reorder-entering'), 260);
  }

  const getItemId = (el) => el.getAttribute(idAttr) || '';
  const doneBtn = (scopeEl || gridEl.parentElement || document).querySelector(doneBtnSelector || '[data-noop]');

  const triggerSmoothExit = () => {
    if (!isReordering) return;
    triggerHaptic('light');
    exitWidgetReorderSmoothly(gridEl, doneBtn, () => {
      if (typeof onExitReorder === 'function') onExitReorder();
    });
  };

  if (doneBtn) {
    doneBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerSmoothExit();
    });
  }

  gridEl.querySelectorAll(itemSelector).forEach((card) => {
    let holdTimer = null;
    let startX = 0;
    let startY = 0;
    let holding = false;
    let dragging = false;
    let dragOriginY = 0;
    let orderChanged = false;

    const clearHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      holding = false;
      card.classList.remove('is-holding-pulse');
    };

    card.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (ignoreTargetSelector && e.target.closest(ignoreTargetSelector)) return;
      e.stopPropagation();
      startX = e.clientX;
      startY = e.clientY;
      dragOriginY = e.clientY;
      orderChanged = false;

      if (!isReordering) {
        holding = true;
        card.classList.add('is-holding-pulse');
        holdTimer = setTimeout(() => {
          if (!holding) return;
          clearHold();
          triggerHaptic('medium');
          if (typeof onSuppressClick === 'function') onSuppressClick(450);
          if (typeof onEnterReorder === 'function') onEnterReorder(getItemId(card));
        }, MOTION_TIMINGS.holdMs);
        return;
      }

      dragging = true;
      try { card.setPointerCapture(e.pointerId); } catch {}
    });

    card.addEventListener('pointermove', (e) => {
      if (holding) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) clearHold();
        return;
      }
      if (!dragging) return;
      const dy = e.clientY - dragOriginY;
      if (!card.classList.contains('is-dragging') && Math.abs(dy) < 5) return;
      if (!card.classList.contains('is-dragging')) {
        card.classList.add('is-dragging');
        card.style.transition = 'box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease';
        triggerHaptic('light');
      }
      card.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0) scale(1.018)`;

      const cardRect = card.getBoundingClientRect();
      const midY = cardRect.top + cardRect.height / 2;
      const prev = card.previousElementSibling;
      const next = card.nextElementSibling;

      if (prev && prev.matches(itemSelector)) {
        const prevRect = prev.getBoundingClientRect();
        if (midY < prevRect.top + prevRect.height * 0.5) {
          const prevBeforeTop = prevRect.top;
          const beforeTop = card.offsetTop;
          gridEl.insertBefore(card, prev);
          const prevAfterTop = prev.getBoundingClientRect().top;
          animateFlipShift(prev, prevBeforeTop - prevAfterTop, reduced);
          dragOriginY += card.offsetTop - beforeTop;
          card.style.transform = `translate3d(0, ${(e.clientY - dragOriginY).toFixed(1)}px, 0) scale(1.018)`;
          orderChanged = true;
          triggerHaptic('selection');
          return;
        }
      }
      if (next && next.matches(itemSelector)) {
        const nextRect = next.getBoundingClientRect();
        if (midY > nextRect.top + nextRect.height * 0.5) {
          const nextBeforeTop = nextRect.top;
          const beforeTop = card.offsetTop;
          gridEl.insertBefore(next, card);
          const nextAfterTop = next.getBoundingClientRect().top;
          animateFlipShift(next, nextBeforeTop - nextAfterTop, reduced);
          dragOriginY += card.offsetTop - beforeTop;
          card.style.transform = `translate3d(0, ${(e.clientY - dragOriginY).toFixed(1)}px, 0) scale(1.018)`;
          orderChanged = true;
          triggerHaptic('selection');
        }
      }
    });

    const finishDrag = async (e) => {
      clearHold();
      if (!dragging) return;
      dragging = false;
      try { card.releasePointerCapture(e.pointerId); } catch {}
      const wasDragging = card.classList.contains('is-dragging');
      if (wasDragging) {
        if (typeof onSuppressClick === 'function') onSuppressClick(320);
        if (!reduced) {
          card.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease';
          card.style.transform = 'translate3d(0, 0, 0) scale(1)';
          setTimeout(() => {
            card.classList.remove('is-dragging');
            card.style.transition = '';
            card.style.transform = '';
          }, 205);
        } else {
          card.classList.remove('is-dragging');
          card.style.transition = '';
          card.style.transform = '';
        }
      } else {
        card.classList.remove('is-dragging');
        card.style.transform = '';
      }
      if (orderChanged && typeof onOrderCommit === 'function') {
        const nextOrder = [...gridEl.querySelectorAll(itemSelector)]
          .map(getItemId)
          .filter(Boolean);
        if (nextOrder.length) {
          await onOrderCommit(nextOrder);
        }
      }
    };

    card.addEventListener('pointerup', finishDrag);
    card.addEventListener('pointercancel', finishDrag);
  });

  if (scopeEl) {
    scopeEl.addEventListener('click', (e) => {
      if (!isReordering) return;
      if (e.target.closest(`${itemSelector}${doneBtnSelector ? `, ${doneBtnSelector}` : ''}, [data-no-reorder-exit]`)) return;
      triggerSmoothExit();
    });
  }
}
