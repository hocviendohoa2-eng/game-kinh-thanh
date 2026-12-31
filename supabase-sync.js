/**
 * supabase-sync.js
 * Module đồng bộ dữ liệu game & lịch sử truy cập theo từng tài khoản lên Supabase.
 * - Tự động ghi nhận khi người dùng vào game (game_activity_logs).
 * - Tự động kiểm tra trạng thái tài khoản (is_active) — khóa là chặn vào game.
 * - Tự động đồng bộ 2 chiều mọi thay đổi localStorage (câu hỏi, thông tin, cài đặt,
 *   chủ đề, điểm cao...) của từng game lên bảng user_game_data theo đúng tài khoản.
 * - Tự động cô lập dữ liệu khi đổi tài khoản trên cùng trình duyệt.
 */
(function () {
  'use strict';

  if (window.__GAME_SYNC_LOADED__) return;
  window.__GAME_SYNC_LOADED__ = true;

  function detectDevicePerf() {
    var w = window;
    var n = navigator || {};
    var ua = String(n.userAgent || '');
    var mm = typeof w.matchMedia === 'function' ? w.matchMedia.bind(w) : null;
    var maxTP = Number(n.maxTouchPoints) || 0;
    var isIPad = /iPad/i.test(ua) || (n.platform === 'MacIntel' && maxTP > 1);
    var isAndroid = /Android/i.test(ua);
    var isAndroidTablet = isAndroid && !/Mobile/i.test(ua);
    var isOtherTablet = /Tablet|PlayBook|Silk/i.test(ua);
    var isPhoneUA = /iPhone|iPod|Mobi/i.test(ua) || (isAndroid && /Mobile/i.test(ua));
    var hasCoarsePointer = Boolean(
      mm && (mm('(pointer: coarse)').matches || mm('(hover: none) and (any-pointer: coarse)').matches)
    );
    var isTouchMobile = Boolean(isIPad || isAndroidTablet || isOtherTablet || isPhoneUA || hasCoarsePointer);
    var isNarrow = (w.innerWidth || 0) <= 900;
    var maxDim = Math.max(w.innerWidth || 0, w.innerHeight || 0);
    var isTablet = Boolean(isIPad || isAndroidTablet || isOtherTablet || (isTouchMobile && maxDim >= 900));
    var isMobilePerf = Boolean(isTouchMobile || isNarrow);
    return {
      isTablet: isTablet,
      isMobilePerf: isMobilePerf,
      dprCap: isTablet ? 0.72 : (isMobilePerf ? 0.95 : 2),
    };
  }

  var __perf = detectDevicePerf();
  window.__IS_TABLET_PERF__ = Boolean(window.__IS_TABLET_PERF__ || __perf.isTablet);
  window.__IS_MOBILE_PERF__ = Boolean(window.__IS_MOBILE_PERF__ || __perf.isMobilePerf);
  window.__PERF_DPR_CAP__ = window.__IS_TABLET_PERF__ ? 0.72 : (window.__IS_MOBILE_PERF__ ? 0.95 : 2);

  // Helper dùng chung cho tất cả game 3D: trên mobile/tablet hạ MeshPhysicalMaterial
  // (clearcoat/sheen/transmission + bump/normal/roughness map) xuống MeshStandardMaterial
  // để GPU máy tính bảng chạy mượt mà vẫn giữ nguyên màu sắc, độ trong suốt và kim loại.
  var PHYS_ONLY_KEYS = {
    clearcoat: 1, clearcoatRoughness: 1, clearcoatNormalMap: 1, clearcoatNormalScale: 1,
    sheen: 1, sheenColor: 1, sheenRoughness: 1,
    transmission: 1, thickness: 1, ior: 1,
    iridescence: 1, iridescenceIOR: 1, iridescenceThicknessRange: 1,
    specularIntensity: 1, specularColor: 1,
    attenuationColor: 1, attenuationDistance: 1,
    bumpMap: 1, bumpScale: 1, normalMap: 1, normalScale: 1, roughnessMap: 1,
  };
  window.__mkMatFast__ = function (Std, Phys, opts) {
    if (window.__IS_MOBILE_PERF__ && Std) {
      var o = {};
      if (opts && typeof opts === 'object') {
        for (var k in opts) {
          if (Object.prototype.hasOwnProperty.call(opts, k) && !PHYS_ONLY_KEYS[k]) {
            o[k] = opts[k];
          }
        }
      }
      return new Std(o);
    }
    return new Phys(opts || {});
  };

  // Chuỗi Mastering chống lớn & chống chói tai cho toàn bộ Web Audio synth/SFX (chỉ tác động AudioContext)
  function installAudioMastering() {
    if (window.__GS_AUDIO_MASTERED__) return;
    window.__GS_AUDIO_MASTERED__ = true;
    var RealAC = window.AudioContext || window.webkitAudioContext;
    var AudioNodeProto = window.AudioNode && window.AudioNode.prototype;
    if (!RealAC || !AudioNodeProto || typeof AudioNodeProto.connect !== 'function') return;

    var origConnect = AudioNodeProto.connect;
    var origDisconnect = AudioNodeProto.disconnect;

    function ensureMasterChain(ctx) {
      if (!ctx || !(ctx instanceof RealAC)) return null;
      if (ctx.__gsMasterInput) return ctx.__gsMasterInput;
      try {
        var highShelf = ctx.createBiquadFilter();
        highShelf.type = 'highshelf';
        highShelf.frequency.value = 3400;
        highShelf.gain.value = -6.5;

        var lowPass = ctx.createBiquadFilter();
        lowPass.type = 'lowpass';
        lowPass.frequency.value = 9000;
        lowPass.Q.value = 0.7;

        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;

        var masterGain = ctx.createGain();
        masterGain.gain.value = 0.45;

        origConnect.call(highShelf, lowPass);
        origConnect.call(lowPass, comp);
        origConnect.call(comp, masterGain);
        origConnect.call(masterGain, ctx.destination);

        ctx.__gsMasterInput = highShelf;
        ctx.__gsMasterOutput = masterGain;
        return highShelf;
      } catch (_) {
        return null;
      }
    }

    AudioNodeProto.connect = function (dest) {
      try {
        if (
          dest &&
          this.context &&
          this.context instanceof RealAC &&
          dest === this.context.destination &&
          this !== this.context.__gsMasterOutput
        ) {
          var masterIn = ensureMasterChain(this.context);
          if (masterIn) {
            var args = Array.prototype.slice.call(arguments);
            args[0] = masterIn;
            origConnect.apply(this, args);
            return dest;
          }
        }
      } catch (_) {}
      return origConnect.apply(this, arguments);
    };

    if (typeof origDisconnect === 'function') {
      AudioNodeProto.disconnect = function (dest) {
        try {
          if (
            dest &&
            this.context &&
            this.context.__gsMasterInput &&
            dest === this.context.destination &&
            this !== this.context.__gsMasterOutput
          ) {
            var args = Array.prototype.slice.call(arguments);
            args[0] = this.context.__gsMasterInput;
            return origDisconnect.apply(this, args);
          }
        } catch (_) {}
        return origDisconnect.apply(this, arguments);
      };
    }
  }
  installAudioMastering();

  function applyTouchPerfClass() {
    if (!window.__IS_MOBILE_PERF__) return;
    var root = document.documentElement;
    if (!root) return;
    root.classList.add('gs-touch-perf');
    if (window.__IS_TABLET_PERF__) root.classList.add('gs-tablet-perf');
    if (!document.getElementById('gsTouchPerfStyle')) {
      var st = document.createElement('style');
      st.id = 'gsTouchPerfStyle';
      st.textContent = [
        'html.gs-touch-perf *, html.gs-touch-perf *::before, html.gs-touch-perf *::after {',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '}',
      ].join('\n');
      (document.head || root).appendChild(st);
    }
  }
  applyTouchPerfClass();

  var CURRENT_USER_KEY = 'tinlanh_current_user_v1';
  var MEMBERS_CACHE_KEY = 'tinlanh_registered_members_v1';
  var ACTIVE_MEMBER_KEY = '__gs_active_member_id';
  var SYNC_KEYS_META_PREFIX = '__gs_keys_';
  var RELOAD_GUARD_KEY = '__gs_reloaded_for_';
  var PUSH_DEBOUNCE_MS = 120;
  var REPULL_COOLDOWN_MS = 5000;

  var INTERNAL_KEYS = {
    'tinlanh_current_user_v1': true,
    'tinlanh_registered_members_v1': true,
    '__gs_active_member_id': true,
  };

  // Lưu tham chiếu gốc trước khi bọc Storage.prototype
  var nativeSetItem = Storage.prototype.setItem;
  var nativeRemoveItem = Storage.prototype.removeItem;
  var nativeGetItem = Storage.prototype.getItem;

  var pushTimers = {};
  var pendingPushValues = {};
  var isApplyingRemote = false;
  var pendingWrites = 0;
  var lastPullAt = 0;
  var statusEl = null;
  var statusTextEl = null;
  var statusDotEl = null;

  function rawGet(key) {
    try {
      return nativeGetItem.call(window.localStorage, key);
    } catch (_) {
      return null;
    }
  }

  function rawSet(key, value) {
    try {
      nativeSetItem.call(window.localStorage, key, value);
    } catch (_) {}
  }

  function rawRemove(key) {
    try {
      nativeRemoveItem.call(window.localStorage, key);
    } catch (_) {}
  }

  function getConfig() {
    var cfg = (typeof window !== 'undefined' && window.SUPABASE_CONFIG) || {};
    return {
      url: String(cfg.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(cfg.anonKey || '').trim(),
      membersTable: String(cfg.table || 'members').trim() || 'members',
      logsTable: 'game_activity_logs',
      dataTable: 'user_game_data',
    };
  }

  function isConfigured() {
    var cfg = getConfig();
    return Boolean(cfg.url && cfg.anonKey && cfg.url.indexOf('http') === 0);
  }

  function getCurrentUser() {
    try {
      var raw = rawGet(CURRENT_USER_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && parsed.fullName ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function getGameKey() {
    try {
      var path = window.location.pathname || '';
      var file = path.split('/').pop() || 'index.html';
      file = decodeURIComponent(file).split('?')[0].split('#')[0];
      if (!file || file === '/') return 'index';
      return file.replace(/\.html?$/i, '').trim() || 'index';
    } catch (_) {
      return 'index';
    }
  }

  function getGameTitle() {
    try {
      return (document.title || getGameKey()).trim().slice(0, 120);
    } catch (_) {
      return getGameKey();
    }
  }

  function isIndexPage() {
    var key = getGameKey().toLowerCase();
    return key === 'index' || key === '';
  }

  function isFolderPage() {
    var key = getGameKey().toLowerCase();
    return key === 'ketnoi' || key === 'giaoduc';
  }

  function isGamePage() {
    return !isIndexPage() && !isFolderPage();
  }

  function isIgnoredKey(key) {
    if (!key) return true;
    if (INTERNAL_KEYS[key]) return true;
    if (key.indexOf('__gs_') === 0) return true;
    if (key.indexOf('tinlanh_') === 0 && isIndexPage()) return true;
    return false;
  }

  function safeJsonParse(raw) {
    if (typeof raw !== 'string') return raw;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return raw;
    }
  }

  async function supabaseRequest(path, options) {
    var cfg = getConfig();
    if (!cfg.url || !cfg.anonKey) {
      throw new Error('Supabase chưa được cấu hình.');
    }
    var opts = options || {};
    var headers = Object.assign(
      {
        apikey: cfg.anonKey,
        Authorization: 'Bearer ' + cfg.anonKey,
        'Content-Type': 'application/json',
      },
      opts.headers || {}
    );
    var res = await fetch(cfg.url + '/rest/v1/' + path, Object.assign({}, opts, { headers: headers }));
    if (!res.ok) {
      var errText = '';
      try {
        errText = await res.text();
      } catch (_) {}
      var err = new Error('Supabase HTTP ' + res.status + (errText ? ': ' + errText : ''));
      err.status = res.status;
      throw err;
    }
    var text = await res.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch (_) {
      return text;
    }
  }

  function getTrackedKeys(gameKey) {
    try {
      var raw = rawGet(SYNC_KEYS_META_PREFIX + gameKey);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function trackKey(gameKey, storageKey) {
    var keys = getTrackedKeys(gameKey);
    if (keys.indexOf(storageKey) === -1) {
      keys.push(storageKey);
      rawSet(SYNC_KEYS_META_PREFIX + gameKey, JSON.stringify(keys));
    }
  }

  function clearPreviousUserLocalGameKeys(gameKey) {
    var keys = getTrackedKeys(gameKey);
    for (var i = 0; i < keys.length; i++) {
      if (!isIgnoredKey(keys[i])) {
        rawRemove(keys[i]);
      }
    }
    rawRemove(SYNC_KEYS_META_PREFIX + gameKey);
  }

  // Đã bỏ badge "tên người dùng • Đã đồng bộ ✓" theo yêu cầu.
  // Mọi đồng bộ Supabase vẫn chạy ngầm tự động.
  function ensureStatusBadge() {}
  function setStatus() {}

  var mobileToolbarEl = null;
  var guideHidden = false;
  var toastTimer = null;

  function showMiniToast(msg) {
    if (!document.body) return;
    var old = document.getElementById('gsMiniToast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.id = 'gsMiniToast';
    t.textContent = msg;
    t.style.cssText = [
      'position:fixed',
      'left:50%',
      'bottom:18px',
      'transform:translateX(-50%)',
      'z-index:2147483640',
      'background:rgba(15,23,42,0.92)',
      'color:#f8fafc',
      'padding:8px 14px',
      'border-radius:10px',
      'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
      'font-size:12px',
      'text-align:center',
      'max-width:88vw',
      'border:1px solid rgba(255,255,255,0.16)',
      'box-shadow:0 6px 20px rgba(0,0,0,0.35)',
      'pointer-events:none',
    ].join(';');
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (t && t.parentNode) t.remove();
    }, 3000);
  }

  function isMobileViewport() {
    return Boolean(
      window.__IS_MOBILE_PERF__ ||
      window.innerWidth <= 900 ||
      (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches)
    );
  }

  var KETNOI_KEYS = {
    caysuthat: true, timhinh: true, keoco: true, ghephinh: true, ghephinhkt: true,
    tranhkt: true, matthu: true, khacbiet: true, caythong: true, thap: true,
    tienggoi: true, taodang: true, ech: true,
  };

  function isEduGamePage() {
    if (!isGamePage()) return false;
    return !KETNOI_KEYS[getGameKey().toLowerCase()];
  }

  function injectMobileGameStyles() {
    if (document.getElementById('gsMobileGameStyles')) return;
    var style = document.createElement('style');
    style.id = 'gsMobileGameStyles';
    style.textContent = [
      '#gsMobileToolbar {',
      '  position: fixed;',
      '  right: 6px;',
      '  top: 50%;',
      '  transform: translateY(-50%);',
      '  z-index: 99995;',
      '  display: inline-flex;',
      '  flex-direction: column;',
      '  align-items: center;',
      '  gap: 6px;',
      '  pointer-events: auto;',
      '}',
      '.gs-tool-btn {',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 4px;',
      '  padding: 5px 8px;',
      '  border-radius: 999px;',
      '  background: rgba(15, 23, 42, 0.72);',
      '  color: #f8fafc;',
      '  border: 1px solid rgba(255, 255, 255, 0.24);',
      '  font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;',
      '  font-size: 11px;',
      '  font-weight: 600;',
      '  line-height: 1;',
      '  cursor: pointer;',
      '  box-shadow: 0 2px 8px rgba(0,0,0,0.28);',
      '  user-select: none;',
      '  white-space: nowrap;',
      '  opacity: 0.78;',
      '  touch-action: manipulation;',
      '  -webkit-tap-highlight-color: transparent;',
      '}',
      '#gsRotateBtn, #gsFullscreenBtn {',
      '  width: 30px;',
      '  height: 30px;',
      '  padding: 0;',
      '  border-radius: 50%;',
      '  font-size: 15px;',
      '}',
      '#gsFullscreenBtn {',
      '  font-size: 14px;',
      '}',
      '.gs-tool-btn.active {',
      '  background: rgba(245, 158, 11, 0.9);',
      '  color: #111827;',
      '  border-color: rgba(251, 191, 36, 0.95);',
      '  opacity: 1;',
      '}',
      '@media (max-width: 900px), (hover: none) and (pointer: coarse) {',
      '  #gsGuideToggleBtn { display: none !important; }',
      '  /* Tối ưu hiệu năng GPU trên di động */',
      '  *, *::before, *::after {',
      '    backdrop-filter: none !important;',
      '    -webkit-backdrop-filter: none !important;',
      '  }',
      '  button, a, [role="button"] { touch-action: manipulation; }',
      '  /* Chống chồng nút trên thanh HUD đầu/cuối màn hình di động */',
      '  #top-hud, #hud-top, .top-bar, .hud-top, .header-bar,',
      '  #hud-bottom, .bottom-bar, .hud-bottom, .action-bar,',
      '  .btn-row, .story-actions, .controls-bar, .control-bar, .nav-btns {',
      '    display: flex;',
      '    flex-wrap: wrap !important;',
      '    gap: 5px !important;',
      '    box-sizing: border-box !important;',
      '    max-width: calc(100vw - 12px) !important;',
      '  }',
      '  #top-hud button, #hud-top button, .top-bar button, .hud-top button,',
      '  #top-hud a, #hud-top a, .top-bar a, .hud-top a,',
      '  #hud-bottom button, .bottom-bar button, .hud-bottom button, .action-bar button,',
      '  .btn-row button, .story-actions button, .controls-bar button, .control-bar button {',
      '    max-width: 100%;',
      '    box-sizing: border-box;',
      '    flex-shrink: 0;',
      '  }',
      '  /* Thu gọn các khung hướng dẫn trên di động để không che màn hình chơi */',
      '  .bottom-card, .story-card, .guide-card, .info-panel, .instruction-panel, .dialogue-box, .narrative-box {',
      '    font-size: 12px !important;',
      '    max-height: 28vh !important;',
      '    overflow-y: auto !important;',
      '    -webkit-overflow-scrolling: touch;',
      '  }',
      '}',
      '@media (max-width: 640px) {',
      '  #top-hud button, #hud-top button, .top-bar button, .hud-top button,',
      '  #top-hud a, #hud-top a, .top-bar a, .hud-top a {',
      '    padding: 4px 8px !important;',
      '    font-size: 11px !important;',
      '    min-height: 28px;',
      '  }',
      '  #hud-bottom button, .bottom-bar button, .hud-bottom button, .action-bar button {',
      '    padding: 5px 9px !important;',
      '    font-size: 11.5px !important;',
      '    min-height: 30px;',
      '  }',
      '  #gsMobileToolbar {',
      '    right: 5px;',
      '    gap: 5px;',
      '  }',
      '}',
      '@media (min-width: 960px) and (pointer: fine) {',
      '  #gsRotateBtn { display: none; }',
      '}',
      '/* Xoay ngang trên điện thoại: ẩn nút Ẩn HD, thu nhỏ chữ/nút/hộp thoại cho toàn bộ game (kể cả 61 game Giáo Dục) */',
      '@media (orientation: landscape) and (max-height: 580px) {',
      '  #gsGuideToggleBtn { display: none !important; }',
      '  #gsMobileToolbar { right: 5px; gap: 5px; }',
      '  #gsRotateBtn, #gsFullscreenBtn, #knBgmBtn { width: 28px !important; height: 28px !important; font-size: 13px !important; }',
      '  html, body { max-height: 100dvh; }',
      '  /* Thu gọn hộp thoại / modal / popup / thẻ bắt đầu & tổng kết */',
      '  .modal-card, .modal-content, .game-modal, [role="dialog"],',
      '  .start-card, .persian-panel-modal, .scripture-card, .victory-card, .summary-card,',
      '  #victory-modal > div, #summary-modal > div, #scripture-modal > div,',
      '  #bible-modal > div, #quiz-modal > div, #font-modal > div, #start-modal > div {',
      '    max-height: calc(100dvh - 14px) !important;',
      '    max-width: min(92vw, 680px) !important;',
      '    padding: 9px 13px !important;',
      '    border-radius: 14px !important;',
      '    overflow-y: auto !important;',
      '    -webkit-overflow-scrolling: touch;',
      '    box-sizing: border-box !important;',
      '  }',
      '  .modal-card img, .modal-content img, .game-modal img, [role="dialog"] img,',
      '  .start-card img, #victory-modal img, #summary-modal img {',
      '    max-height: 36dvh !important;',
      '    width: auto;',
      '    max-width: 100%;',
      '    object-fit: contain;',
      '  }',
      '  .modal-card canvas, .modal-content canvas, .game-modal canvas {',
      '    max-height: 38dvh !important;',
      '    width: auto;',
      '    max-width: 100%;',
      '  }',
      '  .modal-card h1, .modal-card h2, .modal-card h3,',
      '  .modal-content h1, .modal-content h2, .modal-content h3,',
      '  .start-card h1, .start-card h2, .hero-title, .start-title, .modal-title {',
      '    font-size: clamp(13px, 2.2vw, 17px) !important;',
      '    line-height: 1.22 !important;',
      '    margin-top: 2px !important;',
      '    margin-bottom: 5px !important;',
      '  }',
      '  .modal-card p, .modal-content p, .start-card p, .modal-desc,',
      '  #dialogue-text, #story-text, .story-text {',
      '    font-size: 11px !important;',
      '    line-height: 1.32 !important;',
      '    margin-top: 2px !important;',
      '    margin-bottom: 5px !important;',
      '  }',
      '  .modal-card button, .modal-content button, .game-modal button,',
      '  .start-card button, .persian-panel-modal button,',
      '  #victory-modal button, #summary-modal button, #scripture-modal button,',
      '  #bible-modal button, #quiz-modal button, #font-modal button, #start-modal button {',
      '    padding: 5px 11px !important;',
      '    font-size: 11px !important;',
      '    min-height: 28px !important;',
      '    border-radius: 9px !important;',
      '  }',
      '  /* Thu gọn thanh HUD, thẻ chuyện, hộp thoại nhân vật & các nút bấm chung của game Giáo Dục */',
      '  #hud-top, #top-hud, .top-bar, .hud-top, #hud-bottom, .hud-bottom, .bottom-bar {',
      '    padding: 4px 8px !important;',
      '    gap: 4px !important;',
      '  }',
      '  #hud-title, #hud-chapter-title, #chapter-title, #hud-scene-title {',
      '    font-size: 11.5px !important;',
      '    line-height: 1.15 !important;',
      '  }',
      '  #hud-objective, #chapter-desc, #story-hint, .tip-pill {',
      '    font-size: 10px !important;',
      '    line-height: 1.2 !important;',
      '  }',
      '  .btn-gold, .gold-btn, .primary-btn, .btn-primary, .secondary-btn, .btn-secondary,',
      '  .cta-btn, .start-btn, .story-btn, .action-btn, .btn-hud, .btn-hud-mini,',
      '  .tool-btn, .chap-btn, .ch-btn, .stage-pill, .btn-glass, .glass-btn,',
      '  .btn-choice, .btn-biblical, .btn-subtle, .btn-3d, .hud-link {',
      '    padding: 4px 9px !important;',
      '    font-size: 11px !important;',
      '    min-height: 26px !important;',
      '    line-height: 1.15 !important;',
      '  }',
      '  .icon-btn, .cam-btn {',
      '    min-width: 28px !important;',
      '    min-height: 28px !important;',
      '    padding: 4px !important;',
      '    font-size: 12px !important;',
      '  }',
      '  .dpad-btn {',
      '    width: 34px !important;',
      '    height: 34px !important;',
      '    font-size: 13px !important;',
      '  }',
      '  .story-card, .story-panel, .dialogue-box, .subtitle-box, .bottom-card,',
      '  #dialogue-box, #story-panel, #story-card, #subtitle-box, .bottom-dock, .narration-panel {',
      '    max-height: 44dvh !important;',
      '    padding: 5px 9px !important;',
      '    font-size: 10.5px !important;',
      '    line-height: 1.25 !important;',
      '    overflow-y: auto !important;',
      '    -webkit-overflow-scrolling: touch;',
      '    box-sizing: border-box !important;',
      '  }',
      '  /* Thu gọn sâu riêng cho toàn bộ 61 game Giáo Dục khi xoay ngang điện thoại */',
      '  body.gs-edu-game header, body.gs-edu-game #hud-top, body.gs-edu-game #top-hud,',
      '  body.gs-edu-game .top-bar, body.gs-edu-game .hud-top {',
      '    padding: 4px 40px 4px 6px !important;',
      '    gap: 4px !important;',
      '  }',
      '  body.gs-edu-game header > div, body.gs-edu-game #hud-top > div, body.gs-edu-game #top-hud > div {',
      '    gap: 4px !important;',
      '  }',
      '  body.gs-edu-game header a, body.gs-edu-game header button,',
      '  body.gs-edu-game #hud-top a, body.gs-edu-game #hud-top button,',
      '  body.gs-edu-game #top-hud a, body.gs-edu-game #top-hud button,',
      '  body.gs-edu-game .hud-left a, body.gs-edu-game .hud-right button,',
      '  body.gs-edu-game .back-btn, body.gs-edu-game .chapter-pill {',
      '    padding: 3px 7px !important;',
      '    font-size: 10px !important;',
      '    min-height: 26px !important;',
      '    min-width: 26px !important;',
      '    line-height: 1.1 !important;',
      '    border-radius: 9px !important;',
      '    gap: 3px !important;',
      '  }',
      '  /* Ẩn các nhãn chữ phụ không cần thiết (hidden sm:inline / md:inline / lg:inline / .back-label) vì màn hình ngang vẫn rộng >= 768px */',
      '  body.gs-edu-game header span.hidden,',
      '  body.gs-edu-game #hud-top span.hidden,',
      '  body.gs-edu-game #top-hud span.hidden,',
      '  body.gs-edu-game .back-label,',
      '  body.gs-edu-game #minimize-label,',
      '  body.gs-edu-game .chap-meta,',
      '  body.gs-edu-game #hud-objective,',
      '  body.gs-edu-game .tip-pill .hidden {',
      '    display: none !important;',
      '  }',
      '  body.gs-edu-game .chap-card {',
      '    padding: 3px 8px !important;',
      '    border-radius: 10px !important;',
      '  }',
      '  body.gs-edu-game .chap-dots {',
      '    padding: 4px 7px !important;',
      '    gap: 5px !important;',
      '  }',
      '  body.gs-edu-game .chap-dot {',
      '    width: 8px !important;',
      '    height: 8px !important;',
      '  }',
      '  /* Thu gọn toàn bộ nút lựa chọn / hành động ở khung dưới & giữa để hiện đầy đủ không bị cắt */',
      '  body.gs-edu-game #story-panel button, body.gs-edu-game .story-panel button,',
      '  body.gs-edu-game .story-card button, body.gs-edu-game #dialogue-choices button,',
      '  body.gs-edu-game .dialogue-box button, body.gs-edu-game #chapter-actions button,',
      '  body.gs-edu-game #hud-bottom button, body.gs-edu-game .bottom-dock button,',
      '  body.gs-edu-game .choice-btn, body.gs-edu-game .btn-choice {',
      '    padding: 4px 8px !important;',
      '    font-size: 10px !important;',
      '    line-height: 1.18 !important;',
      '    min-height: 26px !important;',
      '    height: auto !important;',
      '    gap: 3px !important;',
      '    border-radius: 9px !important;',
      '  }',
      '  body.gs-edu-game #story-panel h2, body.gs-edu-game #chapter-title,',
      '  body.gs-edu-game .story-card h2, body.gs-edu-game .story-card h3 {',
      '    font-size: 11px !important;',
      '    line-height: 1.18 !important;',
      '    margin: 0 !important;',
      '  }',
      '  body.gs-edu-game #chapter-badge {',
      '    font-size: 9px !important;',
      '    padding: 1px 6px !important;',
      '  }',
      '  body.gs-edu-game #chapter-actions {',
      '    margin-top: 4px !important;',
      '    gap: 4px !important;',
      '  }',
      '  body.gs-edu-game #chapter-actions button {',
      '    flex-direction: row !important;',
      '    justify-content: center !important;',
      '    align-items: center !important;',
      '    white-space: nowrap !important;',
      '  }',
      '  body.gs-edu-game #chapter-actions i,',
      '  body.gs-edu-game #story-panel i {',
      '    font-size: 11px !important;',
      '  }',
      '  body.gs-edu-game #story-panel .glass-panel {',
      '    padding: 5px 8px !important;',
      '    border-radius: 12px !important;',
      '  }',
      '  body.gs-edu-game .dpad-btn {',
      '    width: 30px !important;',
      '    height: 30px !important;',
      '    font-size: 12px !important;',
      '  }',
      '  #start-overlay, #title-screen, .overlay-screen {',
      '    padding: 8px 12px !important;',
      '    overflow-y: auto !important;',
      '  }',
      '  .glass-panel, .persian-panel, .parchment-panel, .glass-hud, .hud-glass {',
      '    --panel-pad: 6px;',
      '  }',
      '}',
      '/* Khi bật chế độ Ẩn hướng dẫn */',
      'body.gs-hide-guide .story-card,',
      'body.gs-hide-guide .story-panel,',
      'body.gs-hide-guide .guide-card,',
      'body.gs-hide-guide .guide-panel,',
      'body.gs-hide-guide .hint-panel,',
      'body.gs-hide-guide .hint-box,',
      'body.gs-hide-guide .instruction-panel,',
      'body.gs-hide-guide .instruction-card,',
      'body.gs-hide-guide .instructions,',
      'body.gs-hide-guide .dialogue-box,',
      'body.gs-hide-guide .narrative-box,',
      'body.gs-hide-guide .bottom-card,',
      'body.gs-hide-guide .bottom-panel,',
      'body.gs-hide-guide .chapter-card,',
      'body.gs-hide-guide .mission-card,',
      'body.gs-hide-guide .objective-card,',
      'body.gs-hide-guide .compass-card,',
      'body.gs-hide-guide .info-panel,',
      'body.gs-hide-guide [id*="instruction"],',
      'body.gs-hide-guide [id*="guide"],',
      'body.gs-hide-guide [id*="story-card"],',
      'body.gs-hide-guide [id*="storyCard"],',
      'body.gs-hide-guide [id*="story-panel"],',
      'body.gs-hide-guide [id*="storyPanel"],',
      'body.gs-hide-guide [id*="bottom-card"],',
      'body.gs-hide-guide [id*="bottomCard"],',
      'body.gs-hide-guide [id*="hint-box"],',
      'body.gs-hide-guide [id*="hintBox"],',
      'body.gs-hide-guide [id*="dialog"],',
      'body.gs-hide-guide [id*="mission-panel"],',
      'body.gs-hide-guide [id*="hud-bottom"],',
      'body.gs-hide-guide [id*="hudBottom"] {',
      '  opacity: 0 !important;',
      '  pointer-events: none !important;',
      '  transform: translateY(12px) scale(0.96) !important;',
      '  transition: opacity 0.18s ease, transform 0.18s ease !important;',
      '}',
      'body.gs-hide-guide #gsMobileToolbar {',
      '  opacity: 1 !important;',
      '  pointer-events: auto !important;',
      '}',
    ].join('\n');
    document.head.appendChild(style);
  }

  function applyGuideVisibility(hidden) {
    guideHidden = Boolean(hidden);
    if (!document.body) return;
    document.body.classList.toggle('gs-hide-guide', guideHidden);
    var btn = document.getElementById('gsGuideToggleBtn');
    if (btn) {
      btn.classList.toggle('active', guideHidden);
      btn.textContent = guideHidden ? '👁 Hiện HD' : '🙈 Ẩn HD';
      btn.title = guideHidden ? 'Hiện lại hướng dẫn' : 'Ẩn hướng dẫn để thoáng màn hình';
    }
  }

  function toggleLandscape() {
    var rotateBtn = document.getElementById('gsRotateBtn');
    var docEl = document.documentElement;
    var isLandscapeLocked = Boolean(
      screen.orientation && screen.orientation.type && screen.orientation.type.indexOf('landscape') === 0 && document.fullscreenElement
    );

    if (isLandscapeLocked) {
      try {
        if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
      } catch (_) {}
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
      if (rotateBtn) rotateBtn.textContent = '⟳';
      return;
    }

    var reqFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.msRequestFullscreen;
    var doLock = function () {
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').then(function () {
          if (rotateBtn) rotateBtn.textContent = '⟲';
        }).catch(function () {
          showMiniToast('Hãy xoay ngang điện thoại của bạn để chơi rộng hơn.');
        });
      } else {
        showMiniToast('Hãy xoay ngang điện thoại của bạn (tắt khóa xoay màn hình nếu đang bật).');
      }
    };

    if (reqFs) {
      try {
        var res = reqFs.call(docEl, { navigationUI: 'hide' });
        if (res && typeof res.then === 'function') {
          res.then(doLock).catch(function () {
            try {
              var res2 = reqFs.call(docEl);
              if (res2 && typeof res2.then === 'function') res2.then(doLock).catch(doLock);
              else setTimeout(doLock, 120);
            } catch (_) { doLock(); }
          });
        } else {
          setTimeout(doLock, 120);
        }
      } catch (_) {
        doLock();
      }
    } else {
      doLock();
    }
  }

  function getFullscreenElement() {
    return (
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.msFullscreenElement ||
      null
    );
  }

  function updateFullscreenButton(btn) {
    if (!btn) return;
    var isFs = Boolean(getFullscreenElement());
    btn.classList.toggle('active', isFs);
    btn.textContent = isFs ? '🗗' : '⛶';
    btn.title = isFs ? 'Thoát toàn màn hình' : 'Toàn màn hình';
    btn.setAttribute('aria-label', isFs ? 'Thoát toàn màn hình' : 'Toàn màn hình');
  }

  function toggleEduFullscreen() {
    var docEl = document.documentElement;
    var fsBtn = document.getElementById('gsFullscreenBtn');
    if (getFullscreenElement()) {
      var exitFs = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
      if (exitFs) {
        try {
          var er = exitFs.call(document);
          if (er && typeof er.catch === 'function') er.catch(function () {});
        } catch (_) {}
      }
      return;
    }
    var reqFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.msRequestFullscreen;
    if (!reqFs) {
      showMiniToast('Trình duyệt này chưa hỗ trợ toàn màn hình trực tiếp.');
      return;
    }
    try {
      var r = reqFs.call(docEl, { navigationUI: 'hide' });
      if (r && typeof r.catch === 'function') {
        r.catch(function () {
          try {
            var r2 = reqFs.call(docEl);
            if (r2 && typeof r2.catch === 'function') {
              r2.catch(function () {
                showMiniToast('Không thể bật toàn màn hình trên trình duyệt này.');
              });
            }
          } catch (_) {}
        });
      }
    } catch (_) {
      try {
        reqFs.call(docEl);
      } catch (__) {
        showMiniToast('Trình duyệt này chưa hỗ trợ toàn màn hình trực tiếp.');
      }
    }
    setTimeout(function () { updateFullscreenButton(fsBtn); }, 120);
  }

  function ensureMobileToolbar() {
    if (!isGamePage() || mobileToolbarEl || !document.body) return;
    var isEdu = isEduGamePage();
    if (isEdu) {
      document.body.classList.add('gs-edu-game');
    }
    injectMobileGameStyles();

    var bar = document.createElement('div');
    bar.id = 'gsMobileToolbar';

    var guideBtn = document.createElement('button');
    guideBtn.type = 'button';
    guideBtn.id = 'gsGuideToggleBtn';
    guideBtn.className = 'gs-tool-btn';
    guideBtn.textContent = '🙈 Ẩn HD';
    guideBtn.title = 'Ẩn/hiện hướng dẫn trong game';
    guideBtn.addEventListener('click', function () {
      applyGuideVisibility(!guideHidden);
    });

    var fsBtn = null;
    if (isEdu) {
      fsBtn = document.createElement('button');
      fsBtn.type = 'button';
      fsBtn.id = 'gsFullscreenBtn';
      fsBtn.className = 'gs-tool-btn';
      updateFullscreenButton(fsBtn);
      fsBtn.addEventListener('click', toggleEduFullscreen);
    }

    var rotateBtn = document.createElement('button');
    rotateBtn.type = 'button';
    rotateBtn.id = 'gsRotateBtn';
    rotateBtn.className = 'gs-tool-btn';
    rotateBtn.textContent = '⟳';
    rotateBtn.setAttribute('aria-label', 'Xoay màn hình');
    rotateBtn.title = 'Xoay màn hình';
    rotateBtn.addEventListener('click', toggleLandscape);

    bar.appendChild(guideBtn);
    if (fsBtn) bar.appendChild(fsBtn);
    bar.appendChild(rotateBtn);
    document.body.appendChild(bar);
    mobileToolbarEl = bar;

    var onFsChange = function () {
      if (!getFullscreenElement() && rotateBtn) {
        rotateBtn.textContent = '⟳';
      }
      if (fsBtn) updateFullscreenButton(fsBtn);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);

    scheduleOverlapCheck();
    window.addEventListener('resize', scheduleOverlapCheck, { passive: true });
    window.addEventListener('orientationchange', scheduleOverlapCheck, { passive: true });
    document.addEventListener('click', scheduleOverlapCheck, { passive: true });
  }

  var overlapTimer = null;

  function rectsOverlap(a, b, pad) {
    var p = pad || 2;
    return !(
      a.right + p <= b.left ||
      a.left - p >= b.right ||
      a.bottom + p <= b.top ||
      a.top - p >= b.bottom
    );
  }

  function isElementVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    var cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.08) return false;
    var r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4;
  }

  function resolveMobileButtonOverlaps() {
    if (!isMobileViewport() || !document.body) return;
    var vh = window.innerHeight || document.documentElement.clientHeight || 640;

    // 1. Đẩy các pill gợi ý / toast xuống dưới thanh top HUD nếu thanh top HUD xuống dòng trên mobile
    var topBars = document.querySelectorAll('#top-hud, #hud-top, .top-bar, .hud-top, .hud-top-left-wrap, .hud-top-right');
    var maxTopBottom = 0;
    for (var i = 0; i < topBars.length; i++) {
      var tb = topBars[i];
      if (!isElementVisible(tb)) continue;
      var tbr = tb.getBoundingClientRect();
      if (tbr.top < 120 && tbr.bottom < vh * 0.45 && tbr.bottom > maxTopBottom) {
        maxTopBottom = tbr.bottom;
      }
    }
    if (maxTopBottom > 0) {
      var subPills = document.querySelectorAll('#camera-hint-pill, #tap-hint, .camera-dock, .inspect-card');
      for (var j = 0; j < subPills.length; j++) {
        var sp = subPills[j];
        if (!isElementVisible(sp)) continue;
        var spr = sp.getBoundingClientRect();
        var minTop = Math.round(maxTopBottom + 6);
        if (spr.top < minTop) {
          sp.style.top = minTop + 'px';
        }
      }
    }

    // 2. Đảm bảo nút xoay màn hình (#gsMobileToolbar) không đè lên bất kỳ nút nào trong game
    if (!mobileToolbarEl || !isElementVisible(mobileToolbarEl)) return;
    var btnRects = [];
    var allBtns = document.querySelectorAll('button, a, [role="button"]');
    for (var k = 0; k < allBtns.length; k++) {
      var b = allBtns[k];
      if (mobileToolbarEl.contains(b)) continue;
      if (!isElementVisible(b)) continue;
      var br = b.getBoundingClientRect();
      // Chỉ quan tâm các nút nằm gần cạnh phải màn hình
      if (br.right >= (window.innerWidth || 360) - 80) {
        btnRects.push(br);
      }
    }
    var curRect = mobileToolbarEl.getBoundingClientRect();
    var collides = btnRects.some(function (r) { return rectsOverlap(curRect, r, 4); });
    if (!collides) return;

    var barH = Math.max(curRect.height, 30);
    var candidates = [0.5, 0.35, 0.65, 0.22, 0.78, 0.14, 0.86];
    for (var c = 0; c < candidates.length; c++) {
      var cy = Math.round(vh * candidates[c]);
      var testRect = {
        left: curRect.left,
        right: curRect.right,
        top: cy - barH / 2,
        bottom: cy + barH / 2,
      };
      if (testRect.top < 8 || testRect.bottom > vh - 8) continue;
      var hit = btnRects.some(function (r) { return rectsOverlap(testRect, r, 4); });
      if (!hit) {
        mobileToolbarEl.style.top = cy + 'px';
        mobileToolbarEl.style.transform = 'translateY(-50%)';
        break;
      }
    }
  }

  function scheduleOverlapCheck() {
    clearTimeout(overlapTimer);
    overlapTimer = setTimeout(resolveMobileButtonOverlaps, 220);
  }

  function showBlockedOverlay(message) {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', function () { showBlockedOverlay(message); }, { once: true });
      return;
    }
    if (document.getElementById('gameSyncBlockedOverlay')) return;
    var overlay = document.createElement('div');
    overlay.id = 'gameSyncBlockedOverlay';
    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:2147483647',
      'background:rgba(15,23,42,0.92)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:24px',
      'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
    ].join(';');
    overlay.innerHTML = [
      '<div style="max-width:440px;width:100%;background:#1e293b;color:#f8fafc;border:1px solid rgba(255,255,255,0.14);border-radius:18px;padding:28px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.45);">',
      '<div style="font-size:44px;margin-bottom:10px;">🔒</div>',
      '<h2 style="margin:0 0 10px;font-size:20px;">Quyền truy cập bị tạm khóa</h2>',
      '<p style="margin:0 0 20px;color:#cbd5e1;font-size:14px;line-height:1.5;">' +
        String(message || 'Tài khoản của bạn hiện không có quyền vào game. Vui lòng liên hệ quản trị viên để được hỗ trợ.').replace(/</g, '&lt;') +
      '</p>',
      '<button id="gsReturnHomeBtn" type="button" style="background:#3b82f6;color:#fff;border:none;border-radius:10px;padding:11px 22px;font-size:14px;font-weight:600;cursor:pointer;">Quay về trang chủ</button>',
      '</div>',
    ].join('');
    document.body.appendChild(overlay);
    var btn = document.getElementById('gsReturnHomeBtn');
    if (btn) {
      btn.addEventListener('click', function () {
        rawRemove(CURRENT_USER_KEY);
        window.location.href = 'index.html';
      });
    }
  }

  async function logActivity(eventType, detail, extra) {
    if (!isConfigured()) return false;
    var user = (extra && extra.user) || getCurrentUser();
    if (!user) return false;
    try {
      var cfg = getConfig();
      var memberId = user.id && Number(user.id) > 0 && Number(user.id) < 1000000000000 ? Number(user.id) : null;
      await supabaseRequest(cfg.logsTable, {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          member_id: memberId,
          username: String(user.fullName || 'Khách'),
          game_key: (extra && extra.gameKey) || getGameKey(),
          game_title: (extra && extra.gameTitle) || getGameTitle(),
          event_type: eventType,
          detail: detail ? String(detail).slice(0, 500) : null,
          user_agent: (navigator && navigator.userAgent) ? navigator.userAgent.slice(0, 220) : null,
        }),
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function resolveMemberId(user) {
    if (!user || !isConfigured()) return null;
    if (user.id && Number.isFinite(Number(user.id)) && Number(user.id) > 0 && Number(user.id) < 1000000000000) {
      return Number(user.id);
    }
    try {
      var cfg = getConfig();
      var rows = await supabaseRequest(
        encodeURIComponent(cfg.membersTable) +
          '?username=ilike.' + encodeURIComponent(user.fullName) +
          '&select=id,username,phone,email,is_active,role&limit=5',
        { method: 'GET' }
      );
      if (Array.isArray(rows)) {
        var matched = rows.find(function (r) {
          return String(r.username || '').trim().toLowerCase() === String(user.fullName || '').trim().toLowerCase();
        });
        if (matched) {
          user.id = matched.id;
          user.role = matched.role || 'user';
          user.isActive = matched.is_active !== false;
          rawSet(CURRENT_USER_KEY, JSON.stringify(user));
          return Number(matched.id);
        }
      }
    } catch (_) {}
    return null;
  }

  async function pushKey(storageKey, rawValue, options) {
    if (!isConfigured() || isIgnoredKey(storageKey)) return false;
    var user = getCurrentUser();
    if (!user) return false;
    var memberId = await resolveMemberId(user);
    if (!memberId) return false;

    var opts = options || {};
    var cfg = getConfig();
    var gameKey = getGameKey();
    pendingWrites += 1;
    setStatus('syncing', 'Đang lưu...');

    var payload = JSON.stringify({
      member_id: memberId,
      username: user.fullName,
      game_key: gameKey,
      storage_key: storageKey,
      data_value: safeJsonParse(rawValue),
      raw_value: rawValue,
    });
    var useKeepalive = Boolean(opts.keepalive && payload.length < 60000);

    try {
      await supabaseRequest(
        cfg.dataTable + '?on_conflict=member_id,game_key,storage_key',
        {
          method: 'POST',
          keepalive: useKeepalive,
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: payload,
        }
      );
      if (pendingPushValues[storageKey] === rawValue) {
        delete pendingPushValues[storageKey];
      }
      trackKey(gameKey, storageKey);
      pendingWrites = Math.max(0, pendingWrites - 1);
      if (pendingWrites === 0) setStatus('ok', 'Đã lưu lên tài khoản ✓');
      return true;
    } catch (err) {
      pendingWrites = Math.max(0, pendingWrites - 1);
      setStatus('offline', 'Lưu tạm trên máy');
      if (!opts.retried && !opts.keepalive) {
        setTimeout(function () {
          if (pendingPushValues[storageKey] === rawValue) {
            pushKey(storageKey, rawValue, { retried: true });
          }
        }, 1200);
      } else if (!opts.silent && !opts.keepalive) {
        showMiniToast('Chưa đồng bộ được dữ liệu lên tài khoản. Kiểm tra mạng rồi thử lưu lại.');
      }
      if (window.console && console.warn) {
        console.warn('[GameSync] Lỗi đồng bộ key "' + storageKey + '":', err);
      }
      return false;
    }
  }

  async function deleteKey(storageKey) {
    if (!isConfigured() || isIgnoredKey(storageKey)) return false;
    var user = getCurrentUser();
    if (!user) return false;
    var memberId = await resolveMemberId(user);
    if (!memberId) return false;

    var cfg = getConfig();
    var gameKey = getGameKey();
    try {
      await supabaseRequest(
        cfg.dataTable +
          '?member_id=eq.' + encodeURIComponent(memberId) +
          '&game_key=eq.' + encodeURIComponent(gameKey) +
          '&storage_key=eq.' + encodeURIComponent(storageKey),
        { method: 'DELETE' }
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  function hasPendingPushes() {
    for (var k in pendingPushValues) {
      if (Object.prototype.hasOwnProperty.call(pendingPushValues, k)) return true;
    }
    return false;
  }

  function flushPendingPushes(useKeepalive) {
    var keys = Object.keys(pendingPushValues);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (pushTimers[k]) {
        clearTimeout(pushTimers[k]);
        delete pushTimers[k];
      }
      var val = pendingPushValues[k];
      pushKey(k, val, { keepalive: Boolean(useKeepalive), silent: Boolean(useKeepalive) });
    }
  }

  function schedulePush(storageKey, rawValue) {
    pendingPushValues[storageKey] = rawValue;
    if (pushTimers[storageKey]) {
      clearTimeout(pushTimers[storageKey]);
    }
    pushTimers[storageKey] = setTimeout(function () {
      delete pushTimers[storageKey];
      if (Object.prototype.hasOwnProperty.call(pendingPushValues, storageKey)) {
        pushKey(storageKey, pendingPushValues[storageKey]);
      }
    }, PUSH_DEBOUNCE_MS);
  }

  function scheduleDelete(storageKey) {
    delete pendingPushValues[storageKey];
    if (pushTimers[storageKey]) {
      clearTimeout(pushTimers[storageKey]);
      delete pushTimers[storageKey];
    }
    deleteKey(storageKey);
  }

  async function pullGameData(forceDiffCheck) {
    if (!isConfigured() || isIndexPage()) return false;
    var user = getCurrentUser();
    if (!user) return false;
    var memberId = await resolveMemberId(user);
    if (!memberId) return false;

    var cfg = getConfig();
    var gameKey = getGameKey();
    var rows = await supabaseRequest(
      cfg.dataTable +
        '?member_id=eq.' + encodeURIComponent(memberId) +
        '&game_key=eq.' + encodeURIComponent(gameKey) +
        '&select=storage_key,raw_value,data_value,updated_at',
      { method: 'GET' }
    );
    lastPullAt = Date.now();
    if (!Array.isArray(rows)) return false;

    var changed = false;
    isApplyingRemote = true;
    try {
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var key = row.storage_key;
        if (!key || isIgnoredKey(key)) continue;
        // Không ghi đè nếu máy này đang có thay đổi cục bộ chưa kịp đẩy lên
        if (Object.prototype.hasOwnProperty.call(pendingPushValues, key)) continue;
        var remoteStr =
          typeof row.raw_value === 'string'
            ? row.raw_value
            : typeof row.data_value === 'string'
            ? row.data_value
            : JSON.stringify(row.data_value);
        var localStr = rawGet(key);
        if (localStr !== remoteStr) {
          rawSet(key, remoteStr);
          changed = true;
        }
        trackKey(gameKey, key);
      }
    } finally {
      isApplyingRemote = false;
    }

    if (changed) {
      try {
        window.dispatchEvent(new CustomEvent('gamesync:loaded', { detail: { gameKey: gameKey, count: rows.length } }));
      } catch (_) {}
    }
    return Boolean(changed && (forceDiffCheck !== false));
  }

  async function checkAccess() {
    if (!isConfigured()) return true;
    var user = getCurrentUser();
    if (!user) return true;
    var cfg = getConfig();
    try {
      var rows = await supabaseRequest(
        encodeURIComponent(cfg.membersTable) +
          '?username=ilike.' + encodeURIComponent(user.fullName) +
          '&select=id,username,phone,email,is_active,role&limit=5',
        { method: 'GET' }
      );
      if (Array.isArray(rows)) {
        var matched = rows.find(function (r) {
          return String(r.username || '').trim().toLowerCase() === String(user.fullName || '').trim().toLowerCase();
        });
        if (matched) {
          user.id = matched.id;
          user.role = matched.role || 'user';
          user.isActive = matched.is_active !== false;
          rawSet(CURRENT_USER_KEY, JSON.stringify(user));
          if (matched.is_active === false) {
            setStatus('blocked', 'Tài khoản đã bị khóa');
            logActivity('blocked_access', 'Bị chặn khi vào game ' + getGameKey());
            showBlockedOverlay('Tài khoản "' + user.fullName + '" hiện đang bị tạm khóa bởi quản trị viên. Vui lòng liên hệ Admin để mở lại.');
            return false;
          }
        }
      }
    } catch (_) {}
    return true;
  }

  // Bọc localStorage.setItem & removeItem trên các trang game
  function installStorageInterceptor() {
    if (isIndexPage()) return;

    Storage.prototype.setItem = function (key, value) {
      nativeSetItem.call(this, key, value);
      if (this === window.localStorage && !isApplyingRemote && !isIgnoredKey(key)) {
        var user = getCurrentUser();
        if (user) {
          trackKey(getGameKey(), key);
          schedulePush(key, String(value));
        }
      }
    };

    Storage.prototype.removeItem = function (key) {
      nativeRemoveItem.call(this, key);
      if (this === window.localStorage && !isApplyingRemote && !isIgnoredKey(key)) {
        var user = getCurrentUser();
        if (user) {
          scheduleDelete(key);
        }
      }
    };
  }

  async function initGamePage() {
    if (isIndexPage()) return;
    ensureMobileToolbar();
    var user = getCurrentUser();
    var gameKey = getGameKey();

    if (!user) {
      setStatus('offline', 'Khách (nhấn để đăng nhập)');
      return;
    }

    // Cô lập dữ liệu nếu người dùng vừa đổi tài khoản trên cùng trình duyệt
    var prevMemberKey = rawGet(ACTIVE_MEMBER_KEY);
    var curMemberKey = String(user.id || user.fullName || '');
    var switchedAccount = Boolean(prevMemberKey && prevMemberKey !== curMemberKey);
    if (switchedAccount) {
      clearPreviousUserLocalGameKeys(gameKey);
    }
    rawSet(ACTIVE_MEMBER_KEY, curMemberKey);

    if (!isConfigured()) {
      setStatus('offline', 'Lưu trên trình duyệt');
      return;
    }

    setStatus('syncing', 'Đang kết nối...');
    var allowed = await checkAccess();
    if (!allowed) return;

    // Ghi lịch sử vào game (1 lần mỗi lần mở trang)
    logActivity('enter_game', 'Mở trang ' + gameKey + '.html');

    try {
      var changed = await pullGameData(true);
      var reloadGuard = RELOAD_GUARD_KEY + gameKey + '_' + curMemberKey;
      var alreadyReloaded = sessionStorage.getItem(reloadGuard) === '1';

      if (changed && !alreadyReloaded) {
        sessionStorage.setItem(reloadGuard, '1');
        setStatus('ok', 'Đã tải bản của bạn...');
        window.location.reload();
        return;
      }
      sessionStorage.removeItem(reloadGuard);
      setStatus('ok', 'Đã đồng bộ ✓');
    } catch (_) {
      setStatus('offline', 'Ngoại tuyến (lưu tạm máy)');
    }
  }

  // API công khai cho app.js và các game gọi trực tiếp
  window.GameSync = {
    getConfig: getConfig,
    isConfigured: isConfigured,
    getCurrentUser: getCurrentUser,
    getGameKey: getGameKey,
    getGameTitle: getGameTitle,
    request: supabaseRequest,
    logActivity: logActivity,
    pullGameData: pullGameData,
    pushKey: pushKey,
    flushPendingPushes: flushPendingPushes,
    deleteKey: deleteKey,
    checkAccess: checkAccess,
    listActivityLogs: function (limit) {
      var cfg = getConfig();
      var max = Number(limit) || 200;
      return supabaseRequest(
        cfg.logsTable + '?select=id,member_id,username,game_key,game_title,event_type,detail,created_at&order=created_at.desc&limit=' + max,
        { method: 'GET' }
      );
    },
    listUserGameData: function (memberId) {
      var cfg = getConfig();
      var filter = memberId ? '&member_id=eq.' + encodeURIComponent(memberId) : '';
      return supabaseRequest(
        cfg.dataTable + '?select=id,member_id,username,game_key,storage_key,data_value,raw_value,updated_at' + filter + '&order=updated_at.desc&limit=300',
        { method: 'GET' }
      );
    },
    updateMember: function (memberId, payload) {
      var cfg = getConfig();
      return supabaseRequest(
        encodeURIComponent(cfg.membersTable) + '?id=eq.' + encodeURIComponent(memberId),
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(payload),
        }
      );
    },
    deleteMember: function (memberId) {
      var cfg = getConfig();
      return supabaseRequest(
        encodeURIComponent(cfg.membersTable) + '?id=eq.' + encodeURIComponent(memberId),
        { method: 'DELETE' }
      );
    },
    MEMBERS_CACHE_KEY: MEMBERS_CACHE_KEY,
    CURRENT_USER_KEY: CURRENT_USER_KEY,
  };

  function installLifecycleHooks() {
    if (isIndexPage()) return;

    var handleLeave = function () {
      flushPendingPushes(true);
    };
    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);

    var checkRemoteUpdate = function () {
      if (!isConfigured() || hasPendingPushes()) return;
      var user = getCurrentUser();
      if (!user) return;
      if (Date.now() - lastPullAt < REPULL_COOLDOWN_MS) return;
      var gameKey = getGameKey();
      var curMemberKey = String(user.id || user.fullName || '');
      var reloadGuard = RELOAD_GUARD_KEY + gameKey + '_' + curMemberKey;
      pullGameData(true).then(function (changed) {
        if (changed && !hasPendingPushes()) {
          sessionStorage.setItem(reloadGuard, '1');
          window.location.reload();
        } else {
          sessionStorage.removeItem(reloadGuard);
        }
      }).catch(function () {});
    };

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        handleLeave();
      } else if (document.visibilityState === 'visible') {
        checkRemoteUpdate();
      }
    });

    window.addEventListener('pageshow', function (event) {
      if (event && event.persisted) {
        checkRemoteUpdate();
      }
    });
  }

  installStorageInterceptor();
  installLifecycleHooks();

  if (!isIndexPage()) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initGamePage, { once: true });
    } else {
      initGamePage();
    }
  }
})();
