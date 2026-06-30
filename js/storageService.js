/**
 * ISO 体系管控平台 — 数据持久化服务
 * Sprint 1 / O1：将所有写操作结果保存至 localStorage，解决刷新丢失问题
 */
window.StorageService = (function() {
  'use strict';

  var PREFIX = 'iso_';

  var MODULES = {
    findings:   'iso_findings_data',   // findings + capas 耦合存储
    reviews:    'iso_reviews_data',    // managementReviews
    evidence:   'iso_evidence_data',   // { recordId: evidences[] }
    kpi:        'iso_kpi_data'         // kpis（含新增月度数据点）
  };

  function _safe_json_parse(raw) {
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function save(module, data) {
    var key = MODULES[module];
    if (!key) { console.warn('[StorageService] unknown module:', module); return false; }
    try {
      localStorage.setItem(key, JSON.stringify(data));
      console.log('[StorageService] saved', module, '→', JSON.stringify(data).length, 'bytes');
      return true;
    } catch (e) {
      console.error('[StorageService] save failed for', module, ':', e.message);
      return false;
    }
  }

  function load(module) {
    var key = MODULES[module];
    if (!key) { console.warn('[StorageService] unknown module:', module); return null; }
    return _safe_json_parse(localStorage.getItem(key));
  }

  function clearAll() {
    Object.keys(MODULES).forEach(function(m) { localStorage.removeItem(MODULES[m]); });
    console.log('[StorageService] all ISO data cleared');
  }

  /**
   * 数据格式清洗：确保 findings 日期字段统一为 YYYY-MM-DD 字符串
   */
  function sanitizeFindings(findings) {
    if (!Array.isArray(findings)) return [];
    return findings.map(function(f) {
      if (f.foundDate && typeof f.foundDate === 'object') f.foundDate = _date_to_string(f.foundDate);
      if (f.closedDate && typeof f.closedDate === 'object') f.closedDate = _date_to_string(f.closedDate);
      return f;
    });
  }

  function sanitizeCapas(capas) {
    if (!Array.isArray(capas)) return [];
    return capas.map(function(c) {
      if (c.deadline && typeof c.deadline === 'object') c.deadline = _date_to_string(c.deadline);
      if (c.createdDate && typeof c.createdDate === 'object') c.createdDate = _date_to_string(c.createdDate);
      if (c.closedDate && typeof c.closedDate === 'object') c.closedDate = _date_to_string(c.closedDate);
      return c;
    });
  }

  function _date_to_string(d) {
    if (typeof d === 'string') return d;
    if (d instanceof Date) return d.toISOString().slice(0, 10);
    return String(d);
  }

  return { save: save, load: load, clearAll: clearAll, sanitizeFindings: sanitizeFindings, sanitizeCapas: sanitizeCapas };
})();
