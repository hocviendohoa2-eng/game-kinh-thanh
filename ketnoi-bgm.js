/**
 * ketnoi-bgm.js
 * Nhạc nền vui tươi, nhẹ nhàng bằng Web Audio API cho các game trong Thư Mục Game Kết Nối.
 * - Không cần tải file MP3 ngoài (siêu nhẹ, chạy mọi nơi).
 * - Tự động bật nhẹ sau thao tác chạm/click đầu tiên (đúng chuẩn autoplay của trình duyệt).
 * - Ghi nhớ trạng thái Bật/Tắt nhạc trong localStorage ('ketnoi_bgm_muted').
 * - Nút bật/tắt nhạc 🎵 siêu gọn gắn chung vào thanh #gsMobileToolbar (không đè nút game).
 */
(function () {
  'use strict';
  if (window.__KETNOI_BGM_LOADED__) return;
  window.__KETNOI_BGM_LOADED__ = true;

  var STORAGE_KEY = 'ketnoi_bgm_muted';
  var ctx = null;
  var masterGain = null;
  var timerId = null;
  var step = 0;
  var isPlaying = false;
  var isMuted = false;

  try {
    isMuted = localStorage.getItem(STORAGE_KEY) === '1';
  } catch (_) {}

  // Giai điệu marimba/kalimba vui tươi (C major / G major ấm áp, tiết tấu nhẹ nhàng)
  var BPM = 114;
  var STEP_MS = Math.round((60 / BPM / 2) * 1000); // móc đơn (8th note)

  // 32 bước = 4 ô nhịp 4/4 (lặp mượt mà, không gây chói tai)
  var MELODY = [
    // Ô 1 (C)
    523.25, 0, 659.25, 783.99, 659.25, 0, 880.00, 783.99,
    // Ô 2 (G / F)
    659.25, 587.33, 523.25, 0, 587.33, 0, 659.25, 0,
    // Ô 3 (Am / F)
    698.46, 0, 880.00, 783.99, 659.25, 0, 523.25, 587.33,
    // Ô 4 (G -> C)
    659.25, 587.33, 493.88, 587.33, 523.25, 0, 0, 0
  ];

  var BASS = [
    // Ô 1 (C)
    130.81, 0, 196.00, 0, 130.81, 0, 196.00, 0,
    // Ô 2 (G)
    146.83, 0, 196.00, 0, 174.61, 0, 196.00, 0,
    // Ô 3 (F -> Am)
    174.61, 0, 220.00, 0, 130.81, 0, 164.81, 0,
    // Ô 4 (G -> C)
    146.83, 0, 196.00, 0, 130.81, 0, 0, 0
  ];

  var SPARKLE = [
    1046.50, 0, 0, 0, 0, 0, 1318.51, 0,
    0, 0, 0, 0, 1174.66, 0, 0, 0,
    1396.91, 0, 0, 0, 0, 0, 1046.50, 0,
    0, 0, 1174.66, 0, 1046.50, 0, 0, 0
  ];

  function ensureContext() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = isMuted ? 0 : 0.13;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playNote(freq, dur, type, vol) {
    if (!ctx || !masterGain || !freq || isMuted) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  function tick() {
    if (isMuted || document.hidden || !ctx || ctx.state !== 'running') return;
    var i = step % MELODY.length;
    if (MELODY[i]) playNote(MELODY[i], 0.24, 'triangle', 0.28);
    if (BASS[i]) playNote(BASS[i], 0.28, 'sine', 0.26);
    if (SPARKLE[i]) playNote(SPARKLE[i], 0.34, 'sine', 0.08);
    step = (step + 1) % MELODY.length;
  }

  function startMusic() {
    if (isMuted) return;
    if (!ensureContext()) return;
    if (masterGain) masterGain.gain.setTargetAtTime(0.13, ctx.currentTime, 0.05);
    if (!isPlaying) {
      isPlaying = true;
      timerId = setInterval(tick, STEP_MS);
    }
    syncButtonUI();
  }

  function stopMusic() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    isPlaying = false;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
    }
    syncButtonUI();
  }

  function toggleMusic(e) {
    if (e && e.stopPropagation) e.stopPropagation();
    isMuted = !isMuted;
    try {
      localStorage.setItem(STORAGE_KEY, isMuted ? '1' : '0');
    } catch (_) {}
    if (isMuted) {
      stopMusic();
    } else {
      startMusic();
    }
    syncButtonUI();
  }

  function syncButtonUI() {
    var btn = document.getElementById('knBgmBtn');
    if (!btn) return;
    if (isMuted) {
      btn.textContent = '🔇';
      btn.title = 'Bật nhạc nền vui';
      btn.setAttribute('aria-label', 'Bật nhạc nền vui');
      btn.style.opacity = '0.58';
    } else {
      btn.textContent = '🎵';
      btn.title = 'Tắt nhạc nền vui';
      btn.setAttribute('aria-label', 'Tắt nhạc nền vui');
      btn.style.opacity = '0.88';
    }
  }

  function injectButton() {
    if (document.getElementById('knBgmBtn')) return;
    var toolbar = document.getElementById('gsMobileToolbar');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'knBgmBtn';
    btn.className = 'gs-tool-btn';
    btn.style.cssText = [
      'width:30px',
      'height:30px',
      'padding:0',
      'border-radius:50%',
      'font-size:14px',
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'background:rgba(15,23,42,0.74)',
      'color:#f8fafc',
      'border:1px solid rgba(255,255,255,0.24)',
      'box-shadow:0 2px 8px rgba(0,0,0,0.28)',
      'cursor:pointer',
      'touch-action:manipulation',
      '-webkit-tap-highlight-color:transparent'
    ].join(';');
    btn.addEventListener('click', toggleMusic);

    if (toolbar) {
      toolbar.appendChild(btn);
    } else {
      btn.style.position = 'fixed';
      btn.style.right = '6px';
      btn.style.top = 'calc(50% + 22px)';
      btn.style.zIndex = '99994';
      document.body.appendChild(btn);
    }
    syncButtonUI();
  }

  function attachAutoUnlock() {
    var unlock = function () {
      if (!isMuted && !isPlaying) startMusic();
      else if (!isMuted && ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  function init() {
    injectButton();
    // Chờ nhẹ để nếu #gsMobileToolbar tạo sau thì chuyển nút vào cùng cụm gọn gàng
    setTimeout(function () {
      var toolbar = document.getElementById('gsMobileToolbar');
      var btn = document.getElementById('knBgmBtn');
      if (toolbar && btn && btn.parentNode !== toolbar) {
        btn.style.position = '';
        btn.style.right = '';
        btn.style.top = '';
        toolbar.appendChild(btn);
      } else if (!btn) {
        injectButton();
      }
      syncButtonUI();
    }, 350);
    attachAutoUnlock();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.KetNoiBGM = {
    start: startMusic,
    stop: stopMusic,
    toggle: toggleMusic,
    isMuted: function () { return isMuted; }
  };
})();
