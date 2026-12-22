// Zero-Friction First-Launch Welcome Screen
import { escapeHtml } from './transactionsView.js';

export function shouldShowWelcomeScreen(domain, ui) {
  if (ui?.welcomeSkipped) return false;
  if (ui?.cloudSync?.identity) return false;
  const txCount = Array.isArray(domain?.transactions) ? domain.transactions.length : 0;
  const accCount = Array.isArray(domain?.accounts) ? domain.accounts.length : 0;
  const budgetCount = Array.isArray(domain?.budgets) ? domain.budgets.length : 0;
  return txCount === 0 && accCount === 0 && budgetCount === 0;
}

export function renderWelcomeScreen(ui = {}) {
  const signingIn = Boolean(ui.googleSigningIn);
  const errorMsg = ui.welcomeError ? String(ui.welcomeError) : '';
  const pairingSession = ui.devicePairingSession || null;

  if (pairingSession) {
    return `
      <section class="urp-welcome-screen" role="main" aria-label="Hubungkan Perangkat">
        <div class="urp-welcome-card">
          <div class="urp-welcome-brand-mark" aria-hidden="true">uRP</div>
          <h1 class="urp-welcome-title">Hubungkan Perangkat Ini</h1>
          <p class="urp-welcome-subtitle">Buka uRP di perangkat Anda yang lain, lalu masukkan kode verifikasi ini agar data langsung tersinkron.</p>
          <div class="urp-welcome-code tabular-nums" data-pairing-code>${escapeHtml(pairingSession.formattedCode)}</div>
          <p class="urp-welcome-hint">Menunggu persetujuan otomatis…</p>
          ${errorMsg ? `<div class="form-error-banner" style="width:100%;text-align:left;">${escapeHtml(errorMsg)}</div>` : ''}
          <button type="button" class="urp-welcome-secondary-btn" data-action="cancel-device-pairing">Batal</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="urp-welcome-screen" data-mascot-mood="confused" role="main" aria-label="Selamat Datang di uRP">
      <div class="urp-welcome-card urp-welcome-card--hero">
        <div class="urp-welcome-orbit-stage urp-vortex-stage" aria-hidden="true">
          <div class="urp-vortex-portal"></div>
          <div class="urp-welcome-mascot-back">
            <img class="urp-welcome-mascot-img" src="./assets/welcome-mascot.png" alt="" />
          </div>
          <div class="urp-vortex-arm" style="--i:0;">
            <img class="urp-vortex-sprite" style="--w:55px;--h:37px;" data-vortex-asset="idr" src="./assets/welcome-idr.png" alt="" />
          </div>
          <div class="urp-vortex-arm" style="--i:1;">
            <img class="urp-vortex-sprite" style="--w:46px;--h:43px;" src="./assets/welcome-gold.png" alt="" />
          </div>
          <div class="urp-vortex-arm" style="--i:2;">
            <img class="urp-vortex-sprite" style="--w:56px;--h:36px;" data-vortex-asset="usd" src="./assets/welcome-usd.png" alt="" />
          </div>
          <div class="urp-vortex-arm" style="--i:3;">
            <img class="urp-vortex-sprite" style="--w:44px;--h:46px;" src="./assets/welcome-btc.png" alt="" />
          </div>
          <div class="urp-vortex-arm" style="--i:4;">
            <img class="urp-vortex-sprite" style="--w:48px;--h:41px;" src="./assets/welcome-card.png" alt="" />
          </div>
          <div class="urp-vortex-arm" style="--i:5;">
            <img class="urp-vortex-sprite" style="--w:37px;--h:54px;" data-vortex-asset="receipt" src="./assets/welcome-receipt.svg" alt="" />
          </div>
          <div class="urp-vortex-arm" style="--i:6;">
            <img class="urp-vortex-sprite" style="--w:62px;--h:32px;" src="./assets/welcome-ticket.svg" alt="" />
          </div>
          <div class="urp-welcome-mascot-front">
            <img class="urp-welcome-mascot-img urp-welcome-mascot-img--front" src="./assets/welcome-mascot.png" alt="uRP" />
            <div class="urp-welcome-mascot-face" data-welcome-mascot-face data-mood="focused">
              <span class="urp-mascot-eye-cover" aria-hidden="true"></span>
              <span class="urp-mascot-face-shake" aria-hidden="true">
                <span class="urp-mascot-face-rig">
                  <span class="urp-mascot-eyes-track">
                    <span class="urp-mascot-eye is-left"><span class="urp-eye-lid"></span></span>
                    <span class="urp-mascot-eye is-right"><span class="urp-eye-lid"></span></span>
                  </span>
                </span>
              </span>
            </div>
          </div>
        </div>
        <h1 class="urp-welcome-title">uRP</h1>
        <p class="urp-welcome-subtitle">Catat keuangan harian Anda dengan cepat dan sinkron otomatis di semua perangkat.</p>
        ${errorMsg ? `<div class="form-error-banner" style="width:100%;text-align:left;">${escapeHtml(errorMsg)}</div>` : ''}
        <button
          type="button"
          class="urp-welcome-google-btn ${signingIn ? 'is-loading' : ''}"
          data-action="welcome-google-signin"
          ${signingIn ? 'disabled' : ''}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
          </svg>
          <span>${signingIn ? 'Menghubungkan…' : 'Login dengan Google'}</span>
        </button>
        <button type="button" class="urp-welcome-secondary-btn" data-action="skip-welcome" ${signingIn ? 'disabled' : ''}>
          Gunakan tanpa akun
        </button>
      </div>
    </section>
  `;
}

let activeWelcomeMascotCleanup = null;

export function startWelcomeMascotController(root) {
  if (typeof activeWelcomeMascotCleanup === 'function') {
    activeWelcomeMascotCleanup();
    activeWelcomeMascotCleanup = null;
  }
  if (!root || typeof window === 'undefined') return;
  const face = root.querySelector('[data-welcome-mascot-face]');
  if (!face) return;

  let rafId = 0;
  let moodTimerId = 0;
  let resetTimerId = 0;
  let stopped = false;
  let curX = 0;
  let curY = 0;

  const screenEl = root.querySelector('.urp-welcome-screen');
  const mascotFront = root.querySelector('.urp-welcome-mascot-front');
  const arms = Array.from(root.querySelectorAll('.urp-vortex-arm'));
  const sprites = arms.map((arm) => arm.querySelector('.urp-vortex-sprite'));
  const idrSprite = root.querySelector('[data-vortex-asset="idr"]');
  const usdSprite = root.querySelector('[data-vortex-asset="usd"]');
  const receiptSprite = root.querySelector('[data-vortex-asset="receipt"]');
  const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const startTs = performance.now();

  const heroCycle = [
    { target: 'idr', idx: 0, mood: 'confused', ms: 2600 },
    { target: 'usd', idx: 2, mood: 'angry', ms: 2600 },
    { target: 'receipt', idx: 5, mood: 'happy', ms: 2600 }
  ];
  let cyclePos = 0;
  let flirtyPending = false;
  let trackIdx = heroCycle[0].idx;

  const applyMoodAndFocus = (mood, target) => {
    face.setAttribute('data-mood', mood);
    if (screenEl) screenEl.setAttribute('data-mascot-mood', mood);
    if (idrSprite) idrSprite.classList.toggle('is-hero-focus', target === 'idr');
    if (usdSprite) usdSprite.classList.toggle('is-hero-focus', target === 'usd');
    if (receiptSprite) receiptSprite.classList.toggle('is-hero-focus', target === 'receipt');
  };

  const renderOrbitFrame = (t, fixedTiltRad = null) => {
    const tilt = fixedTiltRad !== null ? fixedTiltRad : Math.sin(t * 0.34 - 0.5) * (26 * Math.PI / 180);
    const rx = 148;
    const ry = fixedTiltRad !== null ? 50 : 48 + Math.sin(t * 0.23) * 14;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const count = arms.length;

    for (let i = 0; i < count; i++) {
      const a = t * 0.62 + (i / count) * Math.PI * 2;
      const sinA = Math.sin(a);
      const lx = rx * Math.cos(a);
      const ly = ry * sinA;
      const x = lx * ct - ly * st;
      const y = lx * st + ly * ct;
      const depth = (sinA + 1) * 0.5;
      const sc = 0.78 + 0.30 * depth;
      const op = 0.65 + 0.35 * depth;

      arms[i].style.zIndex = sinA >= 0 ? '6' : '2';
      if (sprites[i]) {
        sprites[i].style.transform = `translate(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px)) scale(${sc.toFixed(3)})`;
        sprites[i].style.opacity = op.toFixed(2);
      }

      if (i === trackIdx) {
        const dist = Math.hypot(x, y) || 1;
        const strength = Math.min(1, dist / 95);
        const goalX = (x / dist) * 6 * strength;
        const goalY = (y / dist) * 4.5 * strength;
        curX = fixedTiltRad !== null ? goalX : curX + (goalX - curX) * 0.14;
        curY = fixedTiltRad !== null ? goalY : curY + (goalY - curY) * 0.14;
        face.style.setProperty('--eye-x', `${curX.toFixed(2)}px`);
        face.style.setProperty('--eye-y', `${curY.toFixed(2)}px`);
      }
    }
  };

  applyMoodAndFocus(heroCycle[0].mood, heroCycle[0].target);

  if (reducedMotion) {
    renderOrbitFrame(0, -17 * Math.PI / 180);
    return;
  }

  const clearMoodTimers = () => {
    if (moodTimerId) window.clearTimeout(moodTimerId);
    if (resetTimerId) window.clearTimeout(resetTimerId);
    moodTimerId = 0;
    resetTimerId = 0;
  };

  const triggerNextMood = (delayMs = 0, forceNextTarget = false) => {
    clearMoodTimers();
    if (stopped || !face.isConnected) return;
    moodTimerId = window.setTimeout(() => {
      if (stopped || !face.isConnected) return;
      let nextMood;
      let nextTarget;
      let holdMs;

      if (!forceNextTarget && !flirtyPending && Math.random() < 0.3) {
        flirtyPending = true;
        const cur = heroCycle[cyclePos];
        nextMood = 'flirty';
        nextTarget = cur.target;
        holdMs = 1600;
      } else {
        flirtyPending = false;
        cyclePos = (cyclePos + 1) % heroCycle.length;
        const cur = heroCycle[cyclePos];
        trackIdx = cur.idx;
        nextMood = cur.mood;
        nextTarget = cur.target;
        holdMs = cur.ms;
      }

      applyMoodAndFocus('blink', nextTarget);
      resetTimerId = window.setTimeout(() => {
        if (stopped || !face.isConnected) return;
        applyMoodAndFocus(nextMood, nextTarget);
        triggerNextMood(holdMs + Math.floor(Math.random() * 500));
      }, 110);
    }, delayMs);
  };

  const handleMascotPoke = (e) => {
    e.stopPropagation();
    triggerNextMood(0, true);
  };
  mascotFront?.addEventListener('click', handleMascotPoke);

  const animateSaturn = (ts) => {
    if (stopped || !face.isConnected) return;
    renderOrbitFrame((ts - startTs) / 1000);
    rafId = window.requestAnimationFrame(animateSaturn);
  };

  rafId = window.requestAnimationFrame(animateSaturn);
  triggerNextMood(heroCycle[0].ms);

  activeWelcomeMascotCleanup = () => {
    stopped = true;
    mascotFront?.removeEventListener('click', handleMascotPoke);
    if (rafId) window.cancelAnimationFrame(rafId);
    clearMoodTimers();
    rafId = 0;
  };
}
