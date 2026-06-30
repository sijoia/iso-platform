/**
 * 审计日志服务 — ISO 9001 §7.5 文件化信息要求
 * 所有用户写操作自动留痕，支持查询/筛选/导出
 */
var AuditLog = {
  STORAGE_KEY: 'iso_audit_log',

  /** 写入日志条目 */
  log: function(action, target, detail) {
    if (typeof detail !== 'object') detail = { note: String(detail || '') };
    if (!detail.user) {
      // 从 DOM 读取当前用户（避免循环依赖）
      var userEl = document.querySelector('.user-name');
      detail.user = userEl ? userEl.textContent.trim() : '未知';
    }
    var entry = {
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      timestamp: new Date().toISOString(),
      user: detail.user,
      action: action,
      target: target || '',
      detail: detail
    };
    try {
      var logs = this._read();
      logs.unshift(entry);
      if (logs.length > 500) logs = logs.slice(0, 500); // 保留最近 500 条
      this._write(logs);
    } catch (e) {
      console.error('[AuditLog] write failed:', e);
    }
    return entry;
  },

  /** 查询日志（支持筛选） */
  getLogs: function(filters) {
    filters = filters || {};
    var logs = this._read();
    if (filters.user) {
      logs = logs.filter(function(l) { return l.user === filters.user; });
    }
    if (filters.action) {
      logs = logs.filter(function(l) { return l.action === filters.action; });
    }
    if (filters.from) {
      logs = logs.filter(function(l) { return l.timestamp >= filters.from; });
    }
    if (filters.to) {
      var toEnd = filters.to + 'T23:59:59';
      logs = logs.filter(function(l) { return l.timestamp <= toEnd; });
    }
    if (filters.keyword) {
      var kw = filters.keyword.toLowerCase();
      logs = logs.filter(function(l) {
        return (l.target + ' ' + (l.detail.note || '') + ' ' + l.user + ' ' + l.action).toLowerCase().indexOf(kw) !== -1;
      });
    }
    return logs;
  },

  /** 获取所有唯一用户列表 */
  getUsers: function() {
    var users = {};
    var logs = this._read();
    logs.forEach(function(l) { users[l.user] = true; });
    return Object.keys(users).sort();
  },

  /** 获取所有动作类型列表 */
  getActionTypes: function() {
    var actions = {};
    var logs = this._read();
    logs.forEach(function(l) { actions[l.action] = true; });
    return Object.keys(actions).sort();
  },

  /** 获取日志总数 */
  getCount: function() {
    return this._read().length;
  },

  /** 导出日志为 JSON */
  exportJSON: function() {
    var logs = this._read();
    var json = JSON.stringify(logs, null, 2);
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'audit_log_' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
  },

  /** 清空日志（危险操作） */
  clearAll: function() {
    if (confirm('⚠️ 确认清空所有审计日志？此操作不可撤销！')) {
      this._write([]);
      return true;
    }
    return false;
  },

  /** 内部：从 localStorage 读取 */
  _read: function() {
    try {
      var raw = localStorage.getItem(this.STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  },

  /** 内部：写入 localStorage */
  _write: function(logs) {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(logs));
  }
};
