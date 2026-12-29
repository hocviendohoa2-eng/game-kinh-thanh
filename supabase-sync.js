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

  var CURRENT_USER_KEY = 'tinlanh_current_user_v1';
  var MEMBERS_CACHE_KEY = 'tinlanh_registered_members_v1';
  var ACTIVE_MEMBER_KEY = '__gs_active_member_id';
  var SYNC_KEYS_META_PREFIX = '__gs_keys_';
  var RELOAD_GUARD_KEY = '__gs_reloaded_for_';
  var PUSH_DEBOUNCE_MS = 650;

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
  var isApplyingRemote = false;
  var pendingWrites = 0;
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

  // UI badge nhỏ gọn góc dưới phải cho các trang game
  function ensureStatusBadge() {
    if (isIndexPage()) return;
    if (statusEl || !document.body) return;

    var user = getCurrentUser();
    var container = document.createElement('div');
    container.id = 'gameSyncStatusBadge';
    container.style.cssText = [
      'position:fixed',
      'right:12px',
      'bottom:12px',
      'z-index:99990',
      'display:inline-flex',
      'align-items:center',
      'gap:7px',
      'padding:6px 11px',
      'border-radius:999px',
      'background:rgba(15,23,42,0.82)',
      'color:#f8fafc',
      'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
      'font-size:12px',
      'line-height:1',
      'backdrop-filter:blur(8px)',
      '-webkit-backdrop-filter:blur(8px)',
      'border:1px solid rgba(255,255,255,0.16)',
      'box-shadow:0 6px 18px rgba(0,0,0,0.28)',
      'cursor:pointer',
      'user-select:none',
      'transition:opacity 0.2s ease, transform 0.2s ease',
      'opacity:0.86',
    ].join(';');

    var dot = document.createElement('span');
    dot.style.cssText = 'width:8px;height:8px;border-radius:50%;background:#94a3b8;flex-shrink:0;';

    var text = document.createElement('span');
    text.textContent = user ? user.fullName + ' • Đang đồng bộ...' : 'Khách (chưa đăng nhập)';

    container.appendChild(dot);
    container.appendChild(text);
    container.title = 'Nhấn để đồng bộ lại dữ liệu từ tài khoản Supabase';
    container.addEventListener('mouseenter', function () {
      container.style.opacity = '1';
      container.style.transform = 'translateY(-1px)';
    });
    container.addEventListener('mouseleave', function () {
      container.style.opacity = '0.86';
      container.style.transform = 'none';
    });
    container.addEventListener('click', function () {
      if (!getCurrentUser()) {
        window.location.href = 'index.html';
        return;
      }
      setStatus('syncing', 'Đang đồng bộ...');
      pullGameData(true).then(function (changed) {
        if (changed) {
          setStatus('ok', 'Đã cập nhật mới — đang tải lại');
          setTimeout(function () { window.location.reload(); }, 450);
        } else {
          setStatus('ok', 'Đã đồng bộ ✓');
        }
      }).catch(function () {
        setStatus('offline', 'Lưu tạm trên máy');
      });
    });

    document.body.appendChild(container);
    statusEl = container;
    statusDotEl = dot;
    statusTextEl = text;
  }

  function setStatus(state, message) {
    ensureStatusBadge();
    if (!statusEl || !statusTextEl || !statusDotEl) return;
    var user = getCurrentUser();
    var prefix = user ? user.fullName + ' • ' : '';
    statusTextEl.textContent = prefix + message;
    if (state === 'ok') statusDotEl.style.background = '#22c55e';
    else if (state === 'syncing') statusDotEl.style.background = '#f59e0b';
    else if (state === 'error' || state === 'blocked') statusDotEl.style.background = '#ef4444';
    else statusDotEl.style.background = '#94a3b8';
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

  async function pushKey(storageKey, rawValue) {
    if (!isConfigured() || isIgnoredKey(storageKey)) return false;
    var user = getCurrentUser();
    if (!user) return false;
    var memberId = await resolveMemberId(user);
    if (!memberId) return false;

    var cfg = getConfig();
    var gameKey = getGameKey();
    pendingWrites += 1;
    setStatus('syncing', 'Đang lưu...');

    try {
      var parsedValue = safeJsonParse(rawValue);
      await supabaseRequest(
        cfg.dataTable + '?on_conflict=member_id,game_key,storage_key',
        {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            member_id: memberId,
            username: user.fullName,
            game_key: gameKey,
            storage_key: storageKey,
            data_value: parsedValue,
            raw_value: rawValue,
          }),
        }
      );
      trackKey(gameKey, storageKey);
      pendingWrites = Math.max(0, pendingWrites - 1);
      if (pendingWrites === 0) setStatus('ok', 'Đã lưu lên tài khoản ✓');
      return true;
    } catch (_) {
      pendingWrites = Math.max(0, pendingWrites - 1);
      setStatus('offline', 'Lưu tạm trên máy');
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

  function schedulePush(storageKey, rawValue) {
    if (pushTimers[storageKey]) {
      clearTimeout(pushTimers[storageKey]);
    }
    pushTimers[storageKey] = setTimeout(function () {
      delete pushTimers[storageKey];
      pushKey(storageKey, rawValue);
    }, PUSH_DEBOUNCE_MS);
  }

  function scheduleDelete(storageKey) {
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
    if (!Array.isArray(rows)) return false;

    var changed = false;
    isApplyingRemote = true;
    try {
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var key = row.storage_key;
        if (!key || isIgnoredKey(key)) continue;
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

  installStorageInterceptor();

  if (!isIndexPage()) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initGamePage, { once: true });
    } else {
      initGamePage();
    }
  }
})();
