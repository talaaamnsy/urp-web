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
 * 100% continuous upright card morph (zero squash distortion, zero landing flash).
 * Supports seamless handoff from an interactive scrubbed pull-down proxy or direct hold.
 */
export function morphCardBetweenRects({
  fromEl = null,
  fromRect = null,
  toEl = null,
  toRect = null,
  activeProxy = null,
  reverse = false,
  durationMs = 320,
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
    if (toEl?.style) toEl.style.opacity = '';
    finishCallback?.();
    return;
  }

  const revealTargetAndDissolve = (el, onFinish, { callOnFinishBeforeFade = false } = {}) => {
    if (toEl?.style) {
      toEl.style.transition = 'none';
      toEl.style.opacity = '1';
    }
    const clearTargetStyle = () => {
      if (toEl?.isConnected && toEl?.style) {
        toEl.style.transition = '';
        toEl.style.opacity = '';
      }
    };
    const beginFade = () => {
      if (callOnFinishBeforeFade) {
        clearTargetStyle();
        onFinish?.();
      }
      if (typeof el.animate === 'function') {
        let faded = false;
        const doneFade = () => {
          if (faded) return;
          faded = true;
          el.remove();
          if (!callOnFinishBeforeFade) {
            clearTargetStyle();
            onFinish?.();
          }
        };
        const fadeAnim = el.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 85,
          easing: 'ease-out',
          fill: 'forwards'
        });
        fadeAnim.finished.then(doneFade, doneFade);
        setTimeout(doneFade, 110);
      } else {
        el.remove();
        if (!callOnFinishBeforeFade) {
          clearTargetStyle();
          onFinish?.();
        }
      }
    };
    if (typeof win?.requestAnimationFrame === 'function') {
      win.requestAnimationFrame(beginFade);
    } else {
      beginFade();
    }
  };

  // Close/reverse flight: continuously morph portrait Slate card back into horizontal Home card
  if (reverse) {
    let revProxy = activeProxy || null;
    if (!revProxy && fromEl && typeof doc.createElement === 'function') {
      const styleTokens = Array.from(fromEl.classList || []).filter(
        (c) => c.startsWith('wc-style-') || c === 'has-custom-surface' || c === 'is-light-surface'
      );
      revProxy = doc.createElement('div');
      revProxy.className = ['urp-wallet-card', ...styleTokens, 'urp-pull-morph-proxy'].join(' ');
      const surfaceStyle = fromEl.getAttribute('style') || toEl?.getAttribute?.('style') || '';
      if (surfaceStyle) revProxy.setAttribute('style', surfaceStyle);
      Object.assign(revProxy.style, {
        position: 'fixed',
        zIndex: '9999',
        left: `${fromRect.left.toFixed(1)}px`,
        top: `${fromRect.top.toFixed(1)}px`,
        width: `${fromRect.width.toFixed(1)}px`,
        height: `${fromRect.height.toFixed(1)}px`,
        margin: '0',
        padding: '0',
        borderRadius: '24px',
        pointerEvents: 'none',
        overflow: 'hidden',
        transition: 'none',
        transform: 'translate3d(0, 0, 0)',
        opacity: '1',
        boxSizing: 'border-box'
      });

      const artNode = fromEl.querySelector?.('.wc-art') || toEl?.querySelector?.('.wc-art');
      if (artNode && typeof artNode.cloneNode === 'function') {
        const artClone = artNode.cloneNode(true);
        if (artClone.style) {
          artClone.style.objectFit = 'cover';
          artClone.style.width = '100%';
          artClone.style.height = '100%';
        }
        revProxy.appendChild(artClone);
      }

      const hLayer = doc.createElement('div');
      hLayer.setAttribute('data-proxy-horiz', '1');
      Object.assign(hLayer.style, {
        position: 'absolute',
        inset: '0',
        padding: '18px 20px 16px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        pointerEvents: 'none',
        zIndex: '1',
        opacity: '0'
      });
      if (toEl?.querySelector) {
        ['.wc-top-row', '.wc-mid-row', '.wc-bot-row'].forEach((sel) => {
          const row = toEl.querySelector(sel);
          if (row && typeof row.cloneNode === 'function') {
            hLayer.appendChild(row.cloneNode(true));
          }
        });
        const vNameTxt = fromEl.querySelector?.('.cc-slate-vname')?.textContent;
        const hNameEl = hLayer.querySelector('.wc-name');
        if (vNameTxt && hNameEl) hNameEl.textContent = vNameTxt;
      }

      const vLayer = doc.createElement('div');
      vLayer.setAttribute('data-proxy-vert', '1');
      Object.assign(vLayer.style, {
        position: 'absolute',
        inset: '0',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        pointerEvents: 'none',
        zIndex: '1',
        opacity: '1'
      });
      ['.cc-slate-vtop', '.cc-slate-vmid', '.cc-slate-vbot'].forEach((sel) => {
        const row = fromEl.querySelector?.(sel);
        if (row && typeof row.cloneNode === 'function') {
          vLayer.appendChild(row.cloneNode(true));
        }
      });

      revProxy.append(hLayer, vLayer);
      doc.body.appendChild(revProxy);
    }

    if (!revProxy || typeof revProxy.animate !== 'function') {
      if (revProxy?.remove) revProxy.remove();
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

    const startLeft = parseFloat(revProxy.style.left) || fromRect.left;
    const startTop = parseFloat(revProxy.style.top) || fromRect.top;
    const startWidth = parseFloat(revProxy.style.width) || fromRect.width;
    const startHeight = parseFloat(revProxy.style.height) || fromRect.height;
    const startRadius = revProxy.style.borderRadius || '24px';

    revProxy.querySelectorAll?.('[data-proxy-vert]').forEach((el) => {
      const curOp = el.style.opacity || '1';
      if (parseFloat(curOp) > 0.01 && typeof el.animate === 'function') {
        el.animate([{ opacity: curOp }, { opacity: 0 }], {
          duration: Math.round(durationMs * 0.44),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards'
        });
      } else if (el.style) {
        el.style.opacity = '0';
      }
    });
    revProxy.querySelectorAll?.('[data-proxy-horiz]').forEach((el) => {
      const curOp = el.style.opacity || '0';
      const curOpNum = parseFloat(curOp);
      if (curOpNum < 0.99 && typeof el.animate === 'function') {
        const hDelay = curOpNum < 0.05 ? Math.round(durationMs * 0.16) : 0;
        el.animate([{ opacity: curOp }, { opacity: 1 }], {
          delay: hDelay,
          duration: Math.round(durationMs * 0.62),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards'
        });
      } else if (el.style) {
        el.style.opacity = '1';
      }
    });

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      revealTargetAndDissolve(revProxy, finishCallback, { callOnFinishBeforeFade: true });
    };
    revProxy.style.willChange = 'left, top, width, height, border-radius, transform, opacity';
    const anim = revProxy.animate(
      [
        {
          left: `${startLeft.toFixed(1)}px`,
          top: `${startTop.toFixed(1)}px`,
          width: `${startWidth.toFixed(1)}px`,
          height: `${startHeight.toFixed(1)}px`,
          borderRadius: startRadius,
          transform: 'translate3d(0, 0, 0) scale(1)',
          offset: 0,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
        },
        {
          left: `${toRect.left.toFixed(1)}px`,
          top: `${toRect.top.toFixed(1)}px`,
          width: `${toRect.width.toFixed(1)}px`,
          height: `${toRect.height.toFixed(1)}px`,
          borderRadius: '22px',
          transform: 'translate3d(0, -1.5px, 0) scale(0.995)',
          offset: 0.78,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        },
        {
          left: `${toRect.left.toFixed(1)}px`,
          top: `${toRect.top.toFixed(1)}px`,
          width: `${toRect.width.toFixed(1)}px`,
          height: `${toRect.height.toFixed(1)}px`,
          borderRadius: '22px',
          transform: 'translate3d(0, 0, 0) scale(1)',
          offset: 1
        }
      ],
      { duration: durationMs, easing: 'linear', fill: 'forwards' }
    );
    anim.finished.then(cleanup, cleanup);
    setTimeout(cleanup, durationMs + 50);
    return;
  }

// Interactive handoff: morph the live pulled or hold-captured proxy seamlessly to exact toRect
if (activeProxy && typeof activeProxy.animate === 'function') {
  const startLeft = parseFloat(activeProxy.style.left) || fromRect.left;
  const startTop = parseFloat(activeProxy.style.top) || fromRect.top;
  const startWidth = parseFloat(activeProxy.style.width) || fromRect.width;
  const startHeight = parseFloat(activeProxy.style.height) || fromRect.height;
  const startRadius = activeProxy.style.borderRadius || '23px';
  const sizeNearlyMatched =
    Math.abs(startWidth - toRect.width) <= 3 &&
    Math.abs(startHeight - toRect.height) <= 3;

  activeProxy.querySelectorAll?.('[data-proxy-horiz]').forEach((el) => {
    const curOp = el.style.opacity || '0';
    if (parseFloat(curOp) > 0.01 && typeof el.animate === 'function') {
      el.animate([{ opacity: curOp }, { opacity: 0 }], {
        duration: Math.round(durationMs * 0.42),
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      });
    } else if (el.style) {
      el.style.opacity = '0';
    }
  });
  activeProxy.querySelectorAll?.('[data-proxy-vert]').forEach((el) => {
    const curOp = el.style.opacity || '0';
    const curOpNum = parseFloat(curOp);
    if (curOpNum < 0.99 && typeof el.animate === 'function') {
      const vDelay = curOpNum < 0.05 ? Math.round(durationMs * 0.18) : 0;
      el.animate([{ opacity: curOp }, { opacity: 1 }], {
        delay: vDelay,
        duration: Math.round(durationMs * 0.62),
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      });
    } else if (el.style) {
      el.style.opacity = '1';
    }
  });

  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    revealTargetAndDissolve(activeProxy, finishCallback);
  };

  let anim;
  if (sizeNearlyMatched) {
    const dx = startLeft - toRect.left;
    const dy = startTop - toRect.top;
    Object.assign(activeProxy.style, {
      left: `${toRect.left.toFixed(1)}px`,
      top: `${toRect.top.toFixed(1)}px`,
      width: `${toRect.width.toFixed(1)}px`,
      height: `${toRect.height.toFixed(1)}px`,
      borderRadius: '24px',
      willChange: 'transform, opacity'
    });
    anim = activeProxy.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1)`,
          offset: 0,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
        },
        {
          transform: 'translate3d(0, 1.5px, 0) scale(0.994)',
          offset: 0.76,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        },
        {
          transform: 'translate3d(0, 0, 0) scale(1)',
          offset: 1
        }
      ],
      { duration: durationMs, easing: 'linear', fill: 'forwards' }
    );
  } else {
    activeProxy.style.willChange = 'left, top, width, height, border-radius, transform, opacity';
    anim = activeProxy.animate(
      [
        {
          left: `${startLeft.toFixed(1)}px`,
          top: `${startTop.toFixed(1)}px`,
          width: `${startWidth.toFixed(1)}px`,
          height: `${startHeight.toFixed(1)}px`,
          borderRadius: startRadius,
          transform: 'translate3d(0, 0, 0) scale(1)',
          offset: 0,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
        },
        {
          left: `${toRect.left.toFixed(1)}px`,
          top: `${toRect.top.toFixed(1)}px`,
          width: `${toRect.width.toFixed(1)}px`,
          height: `${toRect.height.toFixed(1)}px`,
          borderRadius: '24px',
          transform: 'translate3d(0, 1.5px, 0) scale(0.994)',
          offset: 0.80,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        },
        {
          left: `${toRect.left.toFixed(1)}px`,
          top: `${toRect.top.toFixed(1)}px`,
          width: `${toRect.width.toFixed(1)}px`,
          height: `${toRect.height.toFixed(1)}px`,
          borderRadius: '24px',
          transform: 'translate3d(0, 0, 0) scale(1)',
          offset: 1
        }
      ],
      { duration: durationMs, easing: 'linear', fill: 'forwards' }
    );
  }
    anim.finished.then(cleanup, cleanup);
    setTimeout(cleanup, durationMs + 50);
    return;
  }

  // Fallback hold-open flight: fixed-layer box morph from fromEl/toEl without non-uniform scale distortion
  if (!toEl || typeof toEl.cloneNode !== 'function') {
    if (toEl?.style) {
      toEl.style.transition = '';
      toEl.style.opacity = '';
    }
    finishCallback?.();
    return;
  }

  let ghost = null;
  try {
    ghost = toEl.cloneNode(true);
  } catch {
    ghost = null;
  }
  if (!ghost || typeof ghost.animate !== 'function') {
    if (toEl?.style) {
      toEl.style.transition = '';
      toEl.style.opacity = '';
    }
    finishCallback?.();
    return;
  }
  if (typeof ghost.removeAttribute === 'function') ghost.removeAttribute('id');
  ghost.querySelectorAll?.('[id]').forEach((el) => el.removeAttribute('id'));
  Object.assign(ghost.style, {
    position: 'fixed',
    zIndex: '9999',
    left: `${fromRect.left.toFixed(1)}px`,
    top: `${fromRect.top.toFixed(1)}px`,
    width: `${fromRect.width.toFixed(1)}px`,
    height: `${fromRect.height.toFixed(1)}px`,
    margin: '0',
    padding: '20px',
    pointerEvents: 'none',
    visibility: 'visible',
    opacity: '1',
    transition: 'none',
    borderRadius: '22px',
    willChange: 'left, top, width, height, border-radius, transform, opacity'
  });
  ghost.querySelectorAll?.('.cc-slate-vtop, .cc-slate-vmid, .cc-slate-vbot').forEach((el) => {
    if (typeof el.animate === 'function') {
      el.animate([{ opacity: 0 }, { opacity: 1 }], {
        delay: Math.round(durationMs * 0.2),
        duration: Math.round(durationMs * 0.6),
        easing: 'ease-out',
        fill: 'both'
      });
    }
  });
  doc.body.appendChild(ghost);

  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    revealTargetAndDissolve(ghost, finishCallback);
  };
  const anim = ghost.animate(
    [
      {
        left: `${fromRect.left.toFixed(1)}px`,
        top: `${fromRect.top.toFixed(1)}px`,
        width: `${fromRect.width.toFixed(1)}px`,
        height: `${fromRect.height.toFixed(1)}px`,
        borderRadius: '22px',
        transform: 'translate3d(0, 0, 0) scale(1)',
        offset: 0,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
      },
      {
        left: `${toRect.left.toFixed(1)}px`,
        top: `${toRect.top.toFixed(1)}px`,
        width: `${toRect.width.toFixed(1)}px`,
        height: `${toRect.height.toFixed(1)}px`,
        borderRadius: '24px',
        transform: 'translate3d(0, 1.5px, 0) scale(0.993)',
        offset: 0.78,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
      },
      {
        left: `${toRect.left.toFixed(1)}px`,
        top: `${toRect.top.toFixed(1)}px`,
        width: `${toRect.width.toFixed(1)}px`,
        height: `${toRect.height.toFixed(1)}px`,
        borderRadius: '24px',
        transform: 'translate3d(0, 0, 0) scale(1)',
        offset: 1
      }
    ],
    { duration: durationMs, easing: 'linear', fill: 'forwards' }
  );
  anim.finished.then(cleanup, cleanup);
  setTimeout(cleanup, durationMs + 50);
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
