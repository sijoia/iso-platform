/**
 * ISO 体系管控平台 - 主应用逻辑
 * v3.2 — Sprint 1 + 审计日志全操作留痕
 */
const { createApp } = Vue;
const app = createApp({
  data() {
    return {
      meta: { platformName: 'ISO9001质量体系标准印证平台', version: '3.2.0' },
      departments: [], clauses: [], processes: [], records: [], navItems: [], policies: [],
      uiTexts: {
        searchPlaceholder: '搜索条款、部门、制度、检查要点...',
        loading: '加载中...', noResults: '未找到匹配的记录',
        defaultView: '请从左侧选择浏览方式，或使用搜索框查找',
        sectionTitles: { policy: '📄 制度依据：', responsibility: '📝 职责要求', checkPoints: '🔍 检查要点', evidences: '📎 佐证材料' }
      }, standardVersions: [],
      currentNav: 'dept', currentSubId: null, currentVersion: '2026', searchQuery: '', loading: true, loadError: '',

      // 审核模块数据
      auditNavItems: [
        { id: 'calendar', label: '审核日历', icon: '📅' },
        { id: 'audit', label: '内审管理', icon: '🔍' },
        { id: 'review', label: '管理评审', icon: '📊' },
        { id: 'kpi', label: 'KPI 仪表盘', icon: '📈' },
        { id: 'logs', label: '审计日志', icon: '📜' }
      ],
      auditCalendar: [], checklists: [], findings: [], capas: [], managementReviews: [], kpis: [],
      loadingAudit: true,
      currentUser: '张工',
      staffMembers: [],   // 从 auditData.json.meta.staffMembers 动态加载

      // 双视角角色切换
      auditRole: 'staff',
      reviewRole: 'staff',
      kpiRole: 'staff',

      // 审计管理筛选
      auditDeptFilter: '',
      auditClauseFilter: '',

      // 交互状态
      expandedEvent: null,
      expandedReview: null,
      expandedKpi: null,
      showAuditUpload: null,
      showAuditExtend: null,
      auditUploadPath: '',
      auditExtendDate: '',
      auditExtendReason: '',

      // 检查表模态窗
      showChecklistModal: false,
      activeChecklist: null,

      // 证据管理 data
      showEvmGuide: false,
      evmFilter: 'all',
      showEvidenceEditor: false,
      editingRecord: null,
      editingEvidences: [],
      evmHasChanges: false,
      existingFileCount: 10,

      // 审计日志
      logFilterUser: '',
      logFilterAction: '',
      logFilterFrom: '',
      logFilterTo: '',
      logFilterKeyword: '',
      logExpandedId: null,

      // 制度管理
      policyFilterCategory: '',
      policySearchQuery: '',
      showPolicyEditor: false,
      editingPolicy: null,
      newPolicy: { name: '', link: '', category: '通用管理', version: '' },
    };
  },

  computed: {
    // ==================== 视图路由 ====================
    view() {
      if (this.loadError) return 'loadError';
      if (this.loading || this.loadingAudit) return 'loading';
      if (this.currentNav === 'calendar') return 'calendar';
      if (this.currentNav === 'audit') return 'audit';
      if (this.currentNav === 'review') return 'review';
      if (this.currentNav === 'kpi') return 'kpi';
      if (this.currentNav === 'logs') return 'audit-logs';
      if (this.currentNav === 'evidence') return 'evidence';
      if (this.currentNav === 'policies') return 'policies';
      if (this.displayCards.length === 0) return 'empty';
      return 'cards';
    },
    isAuditMode() {
      return ['calendar', 'audit', 'review', 'kpi', 'logs'].includes(this.currentNav);
    },

    // ==================== 内审管理 — 员工端 ====================
    auditStaffFindings() {
      return this.findings.filter(f => f.assignedTo === this.currentUser && f.status !== 'closed');
    },
    auditStaffTodo() {
      const today = new Date(); today.setHours(0,0,0,0);
      const weekLater = new Date(today); weekLater.setDate(weekLater.getDate() + 7);
      let open = 0, expiring = 0, overdue = 0, inProgress = 0;
      this.auditStaffFindings.forEach(f => {
        const capa = this.getCapa(f.capaId);
        if (!capa) { open++; return; }
        const dl = new Date(capa.deadline);
        if (capa.status === 'overdue' || dl < today) { overdue++; }
        else if (dl <= weekLater) { expiring++; }
        else if (capa.status === 'in_progress') { inProgress++; }
        else { open++; }
      });
      return { open, expiring, overdue, inProgress };
    },
    auditStaffStatusLabel() {
      const self = this;
      return function(f) {
        if (f.status === 'closed') return '已关闭';
        const capa = self.getCapa(f.capaId);
        if (!capa) return '待处理';
        const today = new Date(); today.setHours(0,0,0,0);
        const dl = new Date(capa.deadline);
        if (capa.status === 'overdue' || dl < today) return '已逾期';
        if (capa.status === 'in_progress') return '进行中';
        return '待处理';
      };
    },

    // ==================== 内审管理 — 管理者端 ====================
    auditManagerStats() {
      const total = this.findings.length;
      const capaTotal = this.capas.length;
      const closed = this.findings.filter(f => f.status === 'closed').length;
      const closeRate = total ? Math.round(closed / total * 100) : 0;
      const closedFindings = this.findings.filter(f => f.status === 'closed' && f.closedDate);
      let totalDays = 0;
      closedFindings.forEach(f => {
        const fd = new Date(f.foundDate);
        const cd = new Date(f.closedDate);
        totalDays += Math.round((cd - fd) / (1000*60*60*24));
      });
      const avgCloseDays = closedFindings.length ? Math.round(totalDays / closedFindings.length) : 0;
      return { total, capaTotal, closeRate, avgCloseDays };
    },
    auditDonutSegments() {
      const statuses = { open: 0, capa_in_progress: 0, pending_verification: 0, closed: 0 };
      this.findings.forEach(f => { statuses[f.status] = (statuses[f.status] || 0) + 1; });
      const total = this.findings.length;
      const colors = { open: '#e24b4a', capa_in_progress: '#faad14', pending_verification: '#378add', closed: '#52c41a' };
      const circ = 2 * Math.PI * 70;
      let cumulative = 0;
      const segments = [];
      ['open','capa_in_progress','pending_verification','closed'].forEach(key => {
        const count = statuses[key];
        if (count === 0) return;
        const dashLen = (count / total) * circ;
        segments.push({ key, color: colors[key], dashArray: dashLen + ' ' + (circ - dashLen), dashOffset: -cumulative, count });
        cumulative += dashLen;
      });
      return segments;
    },
    auditDonutLegend() {
      const statuses = { open: 0, capa_in_progress: 0, pending_verification: 0, closed: 0 };
      this.findings.forEach(f => { statuses[f.status] = (statuses[f.status] || 0) + 1; });
      return [
        { label: '待处理', color: '#e24b4a', count: statuses.open },
        { label: 'CAPA执行中', color: '#faad14', count: statuses.capa_in_progress },
        { label: '待验证', color: '#378add', count: statuses.pending_verification },
        { label: '已关闭', color: '#52c41a', count: statuses.closed }
      ];
    },
    auditTrendData() {
      var now = new Date();
      var months = [];
      for (var i = 5; i >= 0; i--) {
        var m = new Date(now.getFullYear(), now.getMonth() - i, 1);
        var key = m.toISOString().slice(0, 7);
        var opened = this.findings.filter(function(f) { return f.foundDate && f.foundDate.slice(0,7) === key; }).length;
        var closed = this.findings.filter(function(f) { return f.closedDate && f.closedDate.slice(0,7) === key; }).length;
        months.push({ label: (m.getMonth()+1)+'月', key: key, opened: opened, closed: closed });
      }
      return months;
    },
    auditTrendMonths() {
      return this.auditTrendData.map(function(d) { return d.label; });
    },
    auditTrendNewDots() {
      var maxVal = 1;
      this.auditTrendData.forEach(function(d) { if (d.opened > maxVal) maxVal = d.opened; if (d.closed > maxVal) maxVal = d.closed; });
      var self = this;
      return this.auditTrendData.map(function(d, i) {
        return { x: 55 + i * 65, y: 180 - (maxVal ? (d.opened / Math.max(maxVal, 10)) * 150 : 0) };
      });
    },
    auditTrendNewPoints() {
      return this.auditTrendNewDots.map(function(d) { return d.x + ',' + d.y; }).join(' ');
    },
    auditTrendCloseDots() {
      var maxVal = 1;
      this.auditTrendData.forEach(function(d) { if (d.opened > maxVal) maxVal = d.opened; if (d.closed > maxVal) maxVal = d.closed; });
      return this.auditTrendData.map(function(d, i) {
        return { x: 55 + i * 65, y: 180 - (maxVal ? (d.closed / Math.max(maxVal, 10)) * 150 : 0) };
      });
    },
    auditTrendClosePoints() {
      return this.auditTrendCloseDots.map(function(d) { return d.x + ',' + d.y; }).join(' ');
    },
    auditFilteredFindings() {
      let items = [...this.findings];
      if (this.auditDeptFilter) items = items.filter(f => f.deptId === this.auditDeptFilter);
      if (this.auditClauseFilter) items = items.filter(f => f.clauseId === this.auditClauseFilter);
      return items;
    },

    // ==================== 管理评审 — 员工端 ====================
    reviewStaffResolutions() {
      const res = [];
      this.managementReviews.forEach(mr => {
        if (!mr.decisions) return;
        mr.decisions.forEach(d => {
          if (d.assignedTo === this.currentUser && d.progress !== 'completed') {
            res.push({ ...d, reviewPeriod: mr.period, reviewId: mr.id });
          }
        });
      });
      return res;
    },
    reviewStaffReviewName() {
      const self = this;
      return function(res) {
        const mr = self.managementReviews.find(m => m.id === res.reviewId);
        return mr ? mr.period : '';
      };
    },
    progressLabel() {
      return function(p) {
        return { not_started: '未开始', in_progress: '进行中', overdue: '已逾期', completed: '已完成' }[p] || p;
      };
    },

    // ==================== 管理评审 — 管理者端 ====================
    reviewManagerStats() {
      const planned = this.managementReviews.length;
      const completed = this.managementReviews.filter(mr => mr.status === 'completed').length;
      const inProgress = this.managementReviews.filter(mr => mr.status === 'in_progress').length;
      let totalResolutions = 0;
      this.managementReviews.forEach(mr => { if (mr.decisions) totalResolutions += mr.decisions.length; });
      return { planned, completed, inProgress, totalResolutions };
    },
    reviewCloseRateBars() {
      return this.managementReviews.map(mr => {
        const total = mr.decisions ? mr.decisions.length : 0;
        const completed = mr.decisions ? mr.decisions.filter(d => d.progress === 'completed').length : 0;
        const rate = total ? Math.round(completed / total * 100) : 100;
        return { id: mr.id, period: mr.period, rate };
      });
    },
    reviewManagerReviews() {
      return this.managementReviews;
    },
    reviewKanbanColumns() {
      return [
        { key: 'not_started', label: '未开始' },
        { key: 'in_progress', label: '进行中' },
        { key: 'overdue', label: '已逾期' },
        { key: 'completed', label: '已完成' }
      ];
    },

    // ==================== KPI — 员工端 ====================
    currentUserDept() {
      var sm = this.staffMembers.find(function(s) { return s.name === this.currentUser; }.bind(this));
      var deptId = sm ? sm.deptId : 'quality_committee';
      var dept = this.departments.find(function(d) { return d.id === deptId; });
      return dept ? dept.name : deptId;
    },
    currentUserDeptId() {
      var sm = this.staffMembers.find(function(s) { return s.name === this.currentUser; }.bind(this));
      return sm ? sm.deptId : 'quality_committee';
    },
    kpiStaffCards() {
      return this.kpis.filter(k => k.deptId === this.currentUserDeptId()).map(k => this.enrichKpi(k));
    },
    kpiManagerCards() {
      return this.kpis.map(k => this.enrichKpi(k));
    },
    kpiManagerStats() {
      const cards = this.kpiManagerCards;
      const totalRate = cards.length ? Math.round(cards.reduce((s, c) => s + c.rate, 0) / cards.length) : 0;
      const green = cards.filter(c => c.alertLevel === 'green').length;
      const yellow = cards.filter(c => c.alertLevel === 'yellow').length;
      const red = cards.filter(c => c.alertLevel === 'red').length;
      return { overallRate: totalRate, greenCount: green, yellowCount: yellow, redCount: red };
    },
    kpiAlertList() {
      return this.kpiManagerCards.filter(c => c.alertLevel === 'red' || c.alertLevel === 'yellow').map(c => ({
        id: c.id, name: c.name, alertLevel: c.alertLevel,
        currentValue: c.currentValue, target: c.target, unit: c.unit,
        gap: Math.abs(Math.round((c.currentValue - c.target) * 10) / 10),
        reason: c.alertLevel === 'red' ? '未达标' : (c.trendDir === 'down' ? '较上月下降' + c.trendPct + '%' : '接近警戒线')
      }));
    },

    // ==================== 证据管理 ====================
    evidenceStats() {
      let total = 0, real = 0, placeholder = 0, missing = 0;
      this.records.forEach(r => {
        total++;
        const evs = r.evidences || [];
        if (!evs.length) { missing++; return; }
        const statuses = evs.map(e => this.getEvidenceStatus(e));
        if (statuses.every(s => s === 'real' || s === 'external')) real++;
        else if (statuses.every(s => s === 'placeholder' || s === 'missing')) placeholder++;
        else real++;
      });
      return { total, real, placeholder, missing };
    },
    filteredEvidenceRecords() {
      const enriched = this.records.map(r => {
        const dept = this.departments.find(d => d.id === r.deptId);
        const clause = this.clauses.find(c => c.id === r.clauseId);
        return { ...r, deptName: dept ? dept.name : r.deptId, clauseTitle: clause ? clause.title : '' };
      });
      if (this.evmFilter === 'placeholder') return enriched.filter(r => {
        const evs = r.evidences || [];
        return !evs.length || evs.some(e => ['placeholder','missing'].includes(this.getEvidenceStatus(e)));
      });
      if (this.evmFilter === 'real') return enriched.filter(r => {
        const evs = r.evidences || [];
        return evs.length && evs.every(e => ['real','external'].includes(this.getEvidenceStatus(e)));
      });
      if (this.evmFilter === 'missing') return enriched.filter(r => !(r.evidences && r.evidences.length));
      return enriched;
    },
    activeClauses() {
      return this.clauses.filter(c => { if (c.active === false) return false; if (this.currentVersion === '2026') return true; return !c.isNewIn2026; });
    },
    subItems() {
      switch (this.currentNav) {
        case 'dept':
          return this.departments.filter(d => d.active !== false).sort((a,b) => a.order - b.order).map(d => ({ ...d, title: d.name }));
        case 'clause':
          return this.activeClauses.sort((a,b) => a.order - b.order).map(c => ({ ...c, name: c.id + ' ' + c.title }));
        case 'process': {
          const items = [];
          this.processes.filter(p => p.active !== false && this.isProcessVisible(p)).sort((a,b) => a.order - b.order).forEach(p => {
            items.push({ ...p, name: p.name, isNode: false });
            if (this.currentSubId === p.id && p.nodes) p.nodes.sort((a,b) => a.order - b.order).forEach(n => items.push({ ...n, id: n.id, name: n.name, isNode: true }));
          });
          return items;
        }
        default: return [];
      }
    },
    filteredSubItems() { return this.subItems; },
    activeStandardFilter() { if (this.searchQuery || this.isAuditMode) return ''; return this.currentVersion === '2026' ? 'ISO 9001:2026 DIS' : 'ISO 9001:2015'; },
    displayCards() {
      let records = [...this.records];
      if (this.currentVersion === '2015') records = records.filter(rec => !rec.isNewIn2026);
      if (!this.searchQuery && this.currentSubId) {
        records = records.filter(rec => {
          switch (this.currentNav) { case 'dept': return rec.deptId === this.currentSubId; case 'clause': return rec.clauseId === this.currentSubId; case 'process': return rec.processId === this.currentSubId; default: return true; }
        });
      }
      if (this.searchQuery) { const q = this.searchQuery.toLowerCase().trim(); records = records.filter(rec => this.matchRecord(rec, q)); }
      if (this.currentVersion === '2015') records = records.filter(rec => !rec.isNewIn2026);
      else if (!this.searchQuery && this.currentNav === 'clause' && this.currentSubId) {
        const clause = this.clauses.find(c => c.id === this.currentSubId);
        if (clause && !clause.parentId) { const childIds = this.clauses.filter(c => c.parentId === this.currentSubId).map(c => c.id); if (childIds.length) { records = records.filter(rec => rec.clauseId === this.currentSubId || childIds.includes(rec.clauseId)); return records.map(rec => this.enrichRecord(rec)); } }
      }
      return records.map(rec => this.enrichRecord(rec));
    },
  },

  methods: {
    // ==================== 数据加载 ====================
    async loadData() {
      try {
        const resp = await fetch('data.json'); if (!resp.ok) throw new Error('data:' + resp.status);
        const data = await resp.json();
        this.meta = data.meta || this.meta; this.departments = data.departments || []; this.clauses = data.clauses || [];
        this.processes = data.processes || []; this.records = data.records || [];
        // 从 localStorage 合并已保存的证据数据
        var savedEvidence = StorageService ? StorageService.load('evidence') : null;
        if (savedEvidence) {
          var merged = 0;
          this.records.forEach(function(rec) {
            if (rec.id && savedEvidence[rec.id]) { rec.evidences = savedEvidence[rec.id]; merged++; }
          });
          if (merged) console.log('[Data] evidence merged from localStorage:', merged, 'records');
        }
        this.navItems = data.navItems || [];
        this.policies = data.policies || [];
        // 从 localStorage 合并已编辑的制度数据
        var savedPolicies = StorageService ? StorageService.load('policies') : null;
        if (savedPolicies && Array.isArray(savedPolicies) && savedPolicies.length) {
          this.policies = savedPolicies;
          console.log('[Data] policies merged from localStorage:', this.policies.length);
        }
        if (data.uiTexts) { this.uiTexts = { ...this.uiTexts, ...data.uiTexts }; if (data.uiTexts.sectionTitles) this.uiTexts.sectionTitles = { ...this.uiTexts.sectionTitles, ...data.uiTexts.sectionTitles }; }
        this.standardVersions = data.standardVersions || [];
        if (this.standardVersions.length) { const dv = this.standardVersions.find(v => v.default); if (dv) this.currentVersion = dv.id; }
        this.loading = false;
      } catch (err) { console.error('data load fail:', err); this.loading = false; this.loadError = '无法加载 data.json（' + err.message + '）<br><br><b>请确认服务器已从 iso-platform 目录启动：</b><br><code>python3 server.py</code> 或 <br><code>python3 -m http.server 8899 --bind 0.0.0.0</code>'; }
    },
    async loadAuditData() {
      try {
        var resp = await fetch('auditData.json');
        if (!resp.ok) throw new Error('audit:' + resp.status);
        var data = await resp.json();

        // 种子数据始终从 JSON 读取（日历/检查表不变）
        this.auditCalendar = data.auditCalendar || [];
        this.checklists = data.checklists || [];

        // findings/capas: 优先从 localStorage 加载，为空则用 JSON 种子
        var savedFindings = StorageService ? StorageService.load('findings') : null;
        if (savedFindings && savedFindings.findings && savedFindings.findings.length) {
          this.findings = StorageService.sanitizeFindings(savedFindings.findings);
          this.capas = StorageService.sanitizeCapas(savedFindings.capas || []);
          console.log('[Audit] findings loaded from localStorage:', this.findings.length, 'items');
        } else {
          this.findings = data.findings || [];
          this.capas = data.capas || [];
          console.log('[Audit] findings loaded from JSON seed:', this.findings.length, 'items');
        }

        // managementReviews: 优先 localStorage
        var savedReviews = StorageService ? StorageService.load('reviews') : null;
        if (savedReviews && savedReviews.length) {
          this.managementReviews = savedReviews;
          console.log('[Audit] reviews loaded from localStorage:', savedReviews.length, 'items');
        } else {
          this.managementReviews = data.managementReviews || [];
        }

        // KPIs: 优先 localStorage
        var savedKpi = StorageService ? StorageService.load('kpi') : null;
        if (savedKpi && savedKpi.length) {
          this.kpis = savedKpi;
          console.log('[Audit] KPIs loaded from localStorage:', savedKpi.length, 'items');
        } else {
          this.kpis = data.kpis || [];
        }

        // 导航 + 用户
        this.auditNavItems = data.auditNavItems || this.auditNavItems;
        if (data.meta) {
          if (data.meta.currentUser) this.currentUser = data.meta.currentUser;
          this.staffMembers = (data.meta.staffMembers || []).map(function(s) {
            if (typeof s === 'string') {
              var deptMap = { '张工': 'quality_committee', '李工': 'watch_band', '王工': 'marketing', '赵工': 'supply_chain', '质量管理委员会主任': 'quality_committee', '总部供应链部总监': 'supply_chain' };
              return { name: s, deptId: deptMap[s] || 'quality_committee' };
            }
            return s;
          });
        }
        this.loadingAudit = false;
        if (typeof AuditLog !== 'undefined') AuditLog.log('system_init', 'platform',
          { user: '系统', note: '平台启动 v3.2.0，当前用户：' + this.currentUser });
      } catch (err) { console.error('audit load fail:', err); this.loadingAudit = false; this.loadError = '无法加载 auditData.json（' + err.message + '）<br><br><b>请确认服务器已从 iso-platform 目录启动：</b><br><code>python3 server.py</code> 或 <br><code>python3 -m http.server 8899 --bind 0.0.0.0</code>'; }
    },

    // ==================== 数据持久化 ====================
    syncAuditToStorage() {
      if (typeof StorageService === 'undefined') return;
      StorageService.save('findings', { findings: this.findings, capas: this.capas });
    },
    syncReviewsToStorage() {
      if (typeof StorageService === 'undefined') return;
      StorageService.save('reviews', this.managementReviews);
    },
    syncKpiToStorage() {
      if (typeof StorageService === 'undefined') return;
      StorageService.save('kpi', this.kpis);
    },
    syncEvidenceToStorage() {
      if (typeof StorageService === 'undefined') return;
      var evidenceMap = {};
      this.records.forEach(function(rec) {
        if (rec.id && rec.evidences && rec.evidences.length) evidenceMap[rec.id] = rec.evidences;
      });
      StorageService.save('evidence', evidenceMap);
    },
    syncPoliciesToStorage() {
      if (typeof StorageService === 'undefined') return;
      StorageService.save('policies', this.policies);
    },

    // ==================== 制度管理 ====================
    get policyCategories() {
      var cats = new Set();
      this.policies.forEach(function(p) { if (p.category) cats.add(p.category); });
      return ['全部'].concat(Array.from(cats).sort());
    },
    filteredPolicies() {
      var self = this;
      var list = this.policies.filter(function(p) { return p.status !== 'deleted'; });
      if (self.policyFilterCategory && self.policyFilterCategory !== '全部') {
        list = list.filter(function(p) { return p.category === self.policyFilterCategory; });
      }
      if (self.policySearchQuery) {
        var q = self.policySearchQuery.toLowerCase();
        list = list.filter(function(p) {
          return (p.name || '').toLowerCase().indexOf(q) > -1 ||
                 (p.title || '').toLowerCase().indexOf(q) > -1 ||
                 (p.relatedClauses || []).join(',').toLowerCase().indexOf(q) > -1;
        });
      }
      return list;
    },
    policyStats() {
      var total = 0, withLink = 0, noLink = 0, categories = {};
      this.policies.forEach(function(p) {
        if (p.status === 'deleted') return;
        total++;
        if (p.link && p.link.trim() && p.link !== 'https://www.feishu.cn') withLink++; else noLink++;
        var c = p.category || '未分类';
        categories[c] = (categories[c] || 0) + 1;
      });
      return { total: total, withLink: withLink, noLink: noLink, categories: categories };
    },
    getPolicyById(id) {
      for (var i = 0; i < this.policies.length; i++) {
        if (this.policies[i].id === id) return this.policies[i];
      }
      return null;
    },
    getPolicyLink(policyTitle) {
      // 从注册表查找制度链接，回退到记录中的 policyLink
      for (var i = 0; i < this.policies.length; i++) {
        if (this.policies[i].title === policyTitle) {
          var link = this.policies[i].link;
          if (link && link.trim() && link !== 'https://www.feishu.cn') return link;
          break;
        }
      }
      // 回退：从 records 中查找
      for (var j = 0; j < this.records.length; j++) {
        if (this.records[j].policyTitle === policyTitle) {
          var rlink = this.records[j].policyLink;
          if (rlink && rlink.trim() && rlink !== 'https://www.feishu.cn') return rlink;
          break;
        }
      }
      return '';
    },
    hasValidPolicyLink(policyTitle) {
      return !!this.getPolicyLink(policyTitle);
    },
    openPolicyEditor(policy) {
      if (policy) {
        this.editingPolicy = JSON.parse(JSON.stringify(policy));
      } else {
        this.editingPolicy = { id: '', name: '', title: '', link: '', category: '通用管理', version: '', status: 'active', relatedClauses: [], relatedDeptIds: [] };
      }
      this.showPolicyEditor = true;
    },
    savePolicyEdit() {
      var p = this.editingPolicy;
      if (!p.name || !p.name.trim()) { alert('请输入制度名称'); return; }
      p.title = '《' + p.name + '》';
      if (!p.link || !p.link.trim()) p.link = '';

      if (p.id) {
        // 编辑现有
        for (var i = 0; i < this.policies.length; i++) {
          if (this.policies[i].id === p.id) {
            this.policies[i] = JSON.parse(JSON.stringify(p));
            break;
          }
        }
        // 同步更新 records 中的引用
        this.syncPolicyToRecords(p);
      } else {
        // 新增
        p.id = 'POL-' + String(this.policies.length + 1).padStart(3, '0');
        p.status = p.status || 'active';
        p.relatedClauses = p.relatedClauses || [];
        p.relatedDeptIds = p.relatedDeptIds || [];
        this.policies.push(JSON.parse(JSON.stringify(p)));
      }

      this.showPolicyEditor = false;
      this.editingPolicy = null;
      this.syncPoliciesToStorage();
      if (typeof AuditLog !== 'undefined') AuditLog.log('edit_policy', p.name, { action: p.id ? 'update' : 'create' });
    },
    deletePolicy(id) {
      if (!confirm('确认删除此制度？关联条款将保留名称但移除链接。')) return;
      var name = '';
      for (var i = 0; i < this.policies.length; i++) {
        if (this.policies[i].id === id) { name = this.policies[i].name; this.policies[i].status = 'deleted'; break; }
      }
      this.syncPoliciesToStorage();
      if (typeof AuditLog !== 'undefined') AuditLog.log('delete_policy', name, {});
    },
    syncPolicyToRecords(policy) {
      // 更新所有引用此制度的记录的 policyLink
      for (var i = 0; i < this.records.length; i++) {
        if (this.records[i].policyTitle === policy.title) {
          this.records[i].policyLink = policy.link;
        }
      }
    },
    closePolicyEditor() {
      this.showPolicyEditor = false;
      this.editingPolicy = null;
    },

    // ==================== 导航 ====================
    switchVersion(verId) { if (this.currentVersion === verId) return; this.currentVersion = verId; this.currentSubId = null; this.searchQuery = ''; this.scrollTop(); },
    isProcessVisible(p) { if (!p.versionIntroduced) return true; if (this.currentVersion === '2026') return true; return p.versionIntroduced !== '2026'; },
    switchNav(navId) { this.currentNav = navId; this.currentSubId = null; this.searchQuery = ''; this.scrollTop(); },
    selectSub(subId) { this.currentSubId = subId; this.searchQuery = ''; this.scrollTop(); },
    onSearchInput() { if (this.searchQuery) this.currentSubId = null; },

    getItemDisplayLabel(item) {
      if (this.currentNav === 'clause') return item.name || item.title || '';
      const label = item.name || item.title || '';
      return item.order ? Math.floor(item.order) + '. ' + label : label;
    },
    getSubmenuTitle() { return { dept: '部门列表', clause: '条款列表', process: '流程列表' }[this.currentNav] || '列表'; },
    getAuditSubmenuTitle() {
      return { calendar: '审核日历', audit: '内审管理', review: '管理评审', kpi: 'KPI 仪表盘' }[this.currentNav] || '审核管理';
    },

    // ==================== 通用工具 ====================
    formatDate(d) { if (!d) return ''; const parts = d.split('-'); return parts[0] + '年' + parts[1] + '月' + parts[2] + '日'; },
    getEventTypeLabel(t) { return { internal_audit: '内审', management_review: '管理评审', compliance_check: '合规检查' }[t] || t; },
    getStatusLabel(s) { return { planned: '计划中', in_progress: '进行中', completed: '已完成', overdue: '超期' }[s] || s; },
    getFindingTypeLabel(t) { return { nonconformity: '不符合项', observation: '观察项', opportunity: '改进机会' }[t] || t; },
    getFindingStatusLabel(s) { return { open: '待处理', capa_in_progress: 'CAPA执行中', pending_verification: '待验证', closed: '已关闭' }[s] || s; },
    getSeverityLabel(s) { return { major: '严重', minor: '一般', observation: '观察' }[s] || s; },
    getFindingColor(f) { if (f.severity === 'major') return '#e24b4a'; if (f.severity === 'minor') return '#faad14'; return '#378add'; },
    getClauseLabel(clauseId) { const c = this.clauses.find(c => c.id === clauseId); return c ? c.id + ' ' + c.title : clauseId; },
    getCapa(capaId) { return this.capas.find(c => c.id === capaId); },

    // ==================== 审计日志 computed ====================
    auditLogs() {
      var filters = {};
      if (this.logFilterUser) filters.user = this.logFilterUser;
      if (this.logFilterAction) filters.action = this.logFilterAction;
      if (this.logFilterFrom) filters.from = this.logFilterFrom;
      if (this.logFilterTo) filters.to = this.logFilterTo;
      if (this.logFilterKeyword) filters.keyword = this.logFilterKeyword;
      return AuditLog ? AuditLog.getLogs(filters) : [];
    },
    logUsers() { return AuditLog ? AuditLog.getUsers() : []; },
    logActionTypes() { return AuditLog ? AuditLog.getActionTypes() : []; },
    logCount() { return AuditLog ? AuditLog.getCount() : 0; },

    actionLabelMap() {
      return {
        user_login: '👤 用户登录', system_init: '🚀 系统启动', evidence_save: '💾 证据编辑保存',
        finding_close: '✅ 关闭不符合项', evidence_upload: '📎 上传证据', extend_request: '⏰ 申请延期',
        finding_create: '🔴 创建不符合项', checklist_toggle: '📋 检查项判定'
      };
    },

    // ==================== 内审管理 — 日期判断 ====================
    isFindingOverdue(f) {
      const capa = this.getCapa(f.capaId);
      if (!capa) return false;
      if (capa.status === 'overdue') return true;
      const today = new Date(); today.setHours(0,0,0,0);
      const dl = new Date(capa.deadline);
      return dl < today && f.status !== 'closed';
    },
    isFindingExpiring(f) {
      const capa = this.getCapa(f.capaId);
      if (!capa || capa.status === 'overdue' || capa.status === 'closed') return false;
      const today = new Date(); today.setHours(0,0,0,0);
      const weekLater = new Date(today); weekLater.setDate(weekLater.getDate() + 7);
      const dl = new Date(capa.deadline);
      return dl >= today && dl <= weekLater;
    },
    getFindingDeadline(f) {
      const capa = this.getCapa(f.capaId);
      return capa ? capa.deadline : '未设定';
    },
    getDaysUntilDeadline(f) {
      const capa = this.getCapa(f.capaId);
      if (!capa || !capa.deadline) return '—';
      const today = new Date(); today.setHours(0,0,0,0);
      const dl = new Date(capa.deadline);
      const days = Math.round((dl - today) / (1000*60*60*24));
      if (days < 0) return '已逾期' + Math.abs(days) + '天';
      if (days === 0) return '今天到期';
      return days + '天';
    },

    // ==================== 内审管理 — 交互 ====================
    auditCloseFinding(f) {
      if (confirm('确认关闭不符合项 "' + f.description.substring(0,30) + '..." 吗？')) {
        f.status = 'closed';
        var today = new Date().toISOString().slice(0,10);
        f.closedDate = today;
        var capa = this.getCapa(f.capaId);
        if (capa) { capa.status = 'closed'; capa.closedDate = today; capa.verificationResult = '管理员手动关闭'; }
        this.syncAuditToStorage();
        if (typeof AuditLog !== 'undefined') AuditLog.log('finding_close', f.id,
          { user: this.currentUser, note: '关闭不符合项 #' + f.id + '：' + f.description.substring(0,40) });
      }
    },
    auditSubmitEvidence(f) {
      if (!this.auditUploadPath.trim()) return;
      if (!f.evidences) f.evidences = [];
      var evName = this.auditUploadPath.split('/').pop();
      f.evidences.push({ type: 'file', name: evName, url: this.auditUploadPath, note: '员工上传' });
      this.auditUploadPath = '';
      this.syncAuditToStorage();
      if (typeof AuditLog !== 'undefined') AuditLog.log('evidence_upload', f.id,
        { user: this.currentUser, note: '上传证据「' + evName + '」至不符合项 #' + f.id });
      alert('证据已添加！');
    },
    auditSubmitExtend(f) {
      if (!this.auditExtendDate || !this.auditExtendReason.trim()) return;
      var capa = this.getCapa(f.capaId);
      var extDate = this.auditExtendDate, extReason = this.auditExtendReason;
      if (capa) { capa.deadline = extDate; capa.escalationNote = '延期申请：' + extReason; }
      this.auditExtendDate = ''; this.auditExtendReason = '';
      this.syncAuditToStorage();
      if (typeof AuditLog !== 'undefined') AuditLog.log('extend_request', f.id,
        { user: this.currentUser, note: '延期至 ' + extDate + '，原因：' + extReason });
      alert('延期申请已提交！');
    },

    // ==================== 管理评审 — 交互 ====================
    toggleReviewExpand(id) {
      this.expandedReview = this.expandedReview === id ? null : id;
    },

    // ==================== KPI — 增强与交互 ====================
    enrichKpi(kpi) {
      const data = kpi.data || [];
      const current = data.length ? data[data.length-1].value : 0;
      const prev = data.length > 1 ? data[data.length-2].value : current;
      const target = kpi.target || 100;
      const isInverse = kpi.inverse || false;

      // 达成率
      let rate;
      if (target === 0) rate = isInverse ? 100 : (current > 0 ? 100 : 100);
      else if (isInverse) rate = current <= target ? 100 : Math.max(0, Math.round((1 - (current-target)/target) * 100));
      else rate = Math.min(100, Math.round(current / target * 100));

      // 趋势
      const diff = Math.round((current - prev) * 100) / 100;
      let trendDir, trendArrow, trendPct;
      if (diff > 0) { trendDir = 'up'; trendArrow = isInverse ? '↓' : '↑'; trendPct = '+' + diff; }
      else if (diff < 0) { trendDir = 'down'; trendArrow = isInverse ? '↑' : '↓'; trendPct = '' + diff; }
      else { trendDir = 'flat'; trendArrow = '→'; trendPct = '0'; }

      // 预警级别
      let alertLevel;
      if (isInverse) {
        if (current <= target) alertLevel = 'green';
        else if (current <= target * 1.1) alertLevel = 'yellow';
        else alertLevel = 'red';
      } else {
        if (rate >= 95) alertLevel = 'green';
        else if (rate >= 80) alertLevel = 'yellow';
        else alertLevel = 'red';
      }

      // 公式
      let formula = '';
      if (kpi.name === '来料检验合格率') formula = '合格批次 / 总来料批次 × 100%';
      else if (kpi.name === '产品一次合格率') formula = '一次通过数 / 总产出数 × 100%';
      else if (kpi.name === '售后服务满意度') formula = '满意+非常满意 / 总评价数 × 100%';
      else if (kpi.name === '交付准时率') formula = '准时交付订单 / 总订单数 × 100%';
      else if (kpi.name === 'CAPA 按期关闭率') formula = '按期关闭CAPA数 / 总CAPA数 × 100%';
      else if (kpi.name === '重大质量事故') formula = '累计重大质量事故起数（越低越好）';

      return { ...kpi, currentValue: current, rate, trendDir, trendArrow, trendPct, alertLevel, formula };
    },
    toggleKpiExpand(id) {
      this.expandedKpi = this.expandedKpi === id ? null : id;
    },

    // ==================== 用户切换 ====================
    switchUser(userName) {
      var prev = this.currentUser;
      this.currentUser = userName;
      if (typeof AuditLog !== 'undefined') AuditLog.log('user_login', 'user',
        { user: userName, note: '身份从「' + prev + '」切换至「' + userName + '」' });
    },

    // ==================== 检查表 ====================
    getChecklistForEvent(ev) {
      return this.checklists.filter(function(chk) { return chk.auditId === ev.id; });
    },
    openChecklist(ev) {
      var chks = this.getChecklistForEvent(ev);
      if (!chks.length) { alert('该审核事件暂无关联检查表'); return; }
      this.activeChecklist = { event: ev, checklists: chks };
      this.showChecklistModal = true;
    },
    closeChecklist() {
      this.showChecklistModal = false;
      this.activeChecklist = null;
    },
    getCheckItemResultLabel(r) {
      return { conforming: '✅ 通过', nonconforming: '❌ 不通过', observation: '⚠️ 观察项', pending: '⏳ 待审核', na: '— 不适用' }[r] || r;
    },
    toggleCheckItemResult(item) {
      var cycle = ['pending', 'conforming', 'nonconforming', 'observation', 'na'];
      var idx = cycle.indexOf(item.result);
      item.result = cycle[(idx + 1) % cycle.length];
      this.syncAuditToStorage();
      if (typeof AuditLog !== 'undefined') AuditLog.log('checklist_toggle', item.id,
        { user: this.currentUser, note: '检查项「' + item.question.substring(0,40) + '」→ ' + item.result });
    },
    quickCreateFinding(chkItem, chk) {
      var ev = this.activeChecklist ? this.activeChecklist.event : null;
      if (!ev) return;
      var newId = 'fnd' + String(this.findings.length + 1).padStart(3, '0');
      var capaId = 'capa' + String(this.capas.length + 1).padStart(3, '0');
      var finding = {
        id: newId, auditId: ev.id, clauseId: chk.clauseId || '0', deptId: chk.deptId || 'quality_committee',
        type: 'nonconformity', severity: 'minor', priority: '一般',
        description: chkItem.question, rootCause: '检查表发现问题，待分析',
        status: 'open', capaId: capaId, assignedTo: this.currentUser,
        foundDate: new Date().toISOString().slice(0,10), closedDate: null, evidences: []
      };
      var capa = {
        id: capaId, findingId: newId,
        action: '针对检查项"'+chkItem.question.substring(0,20)+'..."制定纠正措施',
        responsible: this.currentUser,
        deadline: new Date(new Date().setDate(new Date().getDate()+30)).toISOString().slice(0,10),
        status: 'open', verificationResult: null,
        createdDate: new Date().toISOString().slice(0,10), closedDate: null
      };
      this.findings.push(finding);
      this.capas.push(capa);
      chkItem.result = 'nonconforming';
      this.syncAuditToStorage();
      if (typeof AuditLog !== 'undefined') AuditLog.log('finding_create', newId,
        { user: this.currentUser, note: '从检查表创建不符合项 #' + newId + ' + CAPA #' + capaId + '：' + chkItem.question });
      alert('已创建不符合项：' + newId + '，关联CAPA：' + capaId);
    },

    // ==================== 日历模块 ====================
    getCalendarFollowUps(ev) {
      if (ev.followUps && ev.followUps.length) return ev.followUps;
      return [];
    },
    getFollowUpStats(ev) {
      const fus = this.getCalendarFollowUps(ev);
      return { total: fus.length, overdue: fus.filter(f => f.status === 'overdue').length, inProgress: fus.filter(f => f.status !== 'overdue').length };
    },
    toggleFollowUp(eventId) { this.expandedEvent = this.expandedEvent === eventId ? null : eventId; },
    getAuditScopeLabel(ev) { if (ev.scopeDeptIds && ev.scopeDeptIds.length) return ev.scopeDeptIds.map(id => this.getDeptName(id)).join('; '); return ev.scope; },
    auditStats: function() {
      let inProgress = 0, openFollowUps = 0, overdue = 0;
      this.auditCalendar.forEach(ev => {
        if (ev.status === 'in_progress') inProgress++;
        const fus = this.getCalendarFollowUps(ev);
        openFollowUps += fus.length;
        overdue += fus.filter(f => f.status === 'overdue').length;
      });
      return { inProgress, openFollowUps, overdue };
    },
    pendingTasks: function() {
      const tasks = [];
      this.auditCalendar.forEach(ev => {
        const fus = this.getCalendarFollowUps(ev);
        fus.forEach(f => { if (!tasks.find(t => t.capaId === f.capaId)) tasks.push({ ...f, eventDate: ev.plannedDate }); });
      });
      tasks.sort((a, b) => { if (a.status === 'overdue' && b.status !== 'overdue') return -1; if (a.status !== 'overdue' && b.status === 'overdue') return 1; return (a.deadline || '').localeCompare(b.deadline || ''); });
      return tasks;
    },
    getRelatedFindings(clauseId, deptId) {
      if (!this.findings.length) return [];
      return this.findings.filter(f => f.clauseId === clauseId || f.deptId === deptId).slice(0, 3);
    },

    // ==================== 知识浏览方法 ====================
    matchRecord(rec, q) {
      const fields = [rec.clauseId, rec.policyTitle, rec.responsibility, this.getDeptName(rec.deptId), this.getClauseTitle(rec.clauseId), ...(rec.checkPoints || []), ...(rec.evidences || []).map(e => e.name)];
      return fields.some(f => f && f.toLowerCase().includes(q));
    },
    enrichRecord(rec) {
      const dept = this.departments.find(d => d.id === rec.deptId);
      const clause = this.clauses.find(c => c.id === rec.clauseId);
      const process = this.processes.find(p => p.id === rec.processId);
      return { ...rec, deptName: dept ? dept.name : rec.deptId, clauseTitle: clause ? clause.title : '', processName: process ? process.name : '', processNodes: process ? process.nodes : [], isNewIn2026: rec.isNewIn2026 || (clause && clause.isNewIn2026) || false };
    },
    getDeptName(deptId) { const d = this.departments.find(d => d.id === deptId); if (d) return d.isVirtual ? d.name + ' (虚设)' : d.name; return deptId; },
    getClauseTitle(clauseId) { const c = this.clauses.find(c => c.id === clauseId); return c ? c.title : ''; },
    highlightText(text) { if (!text || !this.searchQuery || this.searchQuery.trim() === '') return text; const q = this.searchQuery.trim(), e = q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); return String(text).replace(new RegExp('('+e+')','gi'),'<span class="highlight">$1</span>'); },
    getStatusClass(status) { if (!status) return 'na'; if (status === '完备') return 'complete'; if (status === '待补充') return 'pending'; return 'na'; },
    getCardBorderColor(card) { if (card.status === '完备') return '#52c41a'; if (card.status === '待补充') return '#faad14'; return '#d9d9d9'; },
    scrollTop() { this.$nextTick(() => { const el = this.$refs.contentArea; if (el) el.scrollTop = 0; }); },

    // ==================== 证据管理方法 ====================
    getEvidenceStatus(input) {
      // input: evidence object (with manualStatus, url) or plain URL string
      const ev = (typeof input === 'object' && input !== null) ? input : null;
      const url = ev ? (ev.url || '') : (typeof input === 'string' ? input : '');
      if (!url || url === '#') return 'missing';
      // Manual override takes priority
      if (ev && ev.manualStatus && ['real','placeholder','missing','external'].includes(ev.manualStatus)) {
        return ev.manualStatus;
      }
      if (url.includes('feishu.cn')) return 'placeholder';
      if (url.startsWith('docs/') || url.startsWith('./')) return 'real';
      if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost')) return 'real';
      return 'external';
    },
    getEvidenceStatusIcon(input) {
      const s = this.getEvidenceStatus(input);
      return { real: '✅', placeholder: '⚠️', missing: '❌', external: '🌐' }[s] || '❓';
    },
    getEvidenceStatusLabel(input) {
      const s = this.getEvidenceStatus(input);
      return { real: '真实文件', placeholder: '占位待替换', missing: '缺失', external: '外部链接' }[s] || '未知';
    },
    getRecordEvidenceHealth(rec) {
      const evs = rec.evidences || [];
      if (!evs.length) return 'none';
      const realCount = evs.filter(e => this.getEvidenceStatus(e) === 'real' || this.getEvidenceStatus(e) === 'external').length;
      if (realCount === evs.length) return 'complete';
      if (realCount === 0) return 'empty';
      return 'partial';
    },
    getRecordHealthLabel(rec) {
      const h = this.getRecordEvidenceHealth(rec);
      return { complete: '✅ 完整', partial: '⚠️ 部分', empty: '❌ 占位', none: '— 无佐证' }[h] || h;
    },

    // ==================== 审计日志视图 — 交互 ====================
    formatLogTime(iso) {
      if (!iso) return '';
      var d = new Date(iso);
      var pad = function(n) { return String(n).padStart(2, '0'); };
      return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    },
    getActionLabel(action) {
      return this.actionLabelMap[action] || action;
    },
    toggleLogExpand(id) {
      this.logExpandedId = this.logExpandedId === id ? null : id;
    },
    resetLogFilters() {
      this.logFilterUser = '';
      this.logFilterAction = '';
      this.logFilterFrom = '';
      this.logFilterTo = '';
      this.logFilterKeyword = '';
    },
    exportLogJSON() {
      if (typeof AuditLog !== 'undefined') AuditLog.exportJSON();
    },
    clearAllAuditLogs() {
      if (typeof AuditLog !== 'undefined') AuditLog.clearAll();
    },

    // ==================== 证据管理 ====================
    openEvidenceEditor(rec) {
      this.editingRecord = rec;
      this.editingEvidences = JSON.parse(JSON.stringify(rec.evidences || []));
      this.showEvidenceEditor = true;
    },
    closeEvidenceEditor() { this.showEvidenceEditor = false; this.editingRecord = null; this.editingEvidences = []; },
    saveEvidenceEdit() {
      var rec = this.records.find(function(r) { return r.id === this.editingRecord.id; }.bind(this));
      var recId = this.editingRecord ? this.editingRecord.id : '?';
      var evCount = this.editingEvidences.filter(function(ev) { return ev.name.trim() || ev.url.trim(); }).length;
      if (rec) {
        rec.evidences = JSON.parse(JSON.stringify(this.editingEvidences.filter(function(ev) { return ev.name.trim() || ev.url.trim(); })));
        this.evmHasChanges = true;
        this.syncEvidenceToStorage();
      }
      this.closeEvidenceEditor();
      if (typeof AuditLog !== 'undefined') AuditLog.log('evidence_save', recId,
        { user: this.currentUser, note: '编辑佐证材料「' + recId + '」，共 ' + evCount + ' 项' });
    },
    exportEvidenceReport() {
      const missing = this.records.filter(r => {
        const evs = r.evidences || [];
        return !evs.length || evs.some(e => this.getEvidenceStatus(e) === 'placeholder' || this.getEvidenceStatus(e) === 'missing');
      }).map(r => ({
        id: r.id, clauseId: r.clauseId, deptId: r.deptId, policyTitle: r.policyTitle,
        missingCount: (r.evidences || []).filter(e => this.getEvidenceStatus(e) === 'placeholder' || this.getEvidenceStatus(e) === 'missing').length,
        neededFiles: (r.evidences || []).filter(e => this.getEvidenceStatus(e) === 'placeholder' || this.getEvidenceStatus(e) === 'missing').map(e => e.name)
      }));
      const blob = new Blob([JSON.stringify({ generatedAt: new Date().toISOString(), totalMissing: missing.length, records: missing }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = '证据待补充清单_' + new Date().toISOString().slice(0,10) + '.json';
      a.click();
    },
  },

  mounted() {
    this.loadData(); this.loadAuditData();
    window._vueMounted = true;
    var loader = document.getElementById('app-loading');
    if (loader) loader.style.display = 'none';
  },
});

// 只记录错误到控制台，绝不操作 Vue 管理的 DOM
app.config.errorHandler = function(err, instance, info) {
  console.error('[Vue Error]', err, '| info:', info);
};
app.config.warnHandler = function(msg, instance, trace) {
  console.warn('[Vue Warn]', msg);
};

app.mount('#app');
