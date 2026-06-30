# ISO 体系职责与标准印证平台 - 使用说明

## 新增功能 (v1.1)
- **体系版本切换**：顶部导航栏支持 ISO 9001:2015 / 2026 DIS 一键切换
- **子条款导航**：二级菜单支持子条款层次展开（标记 `parentId` 的子条款缩进显示）
- **2026 DIS 新增条款**：14 条 2026 新增条款（气候变化、道德行为、远程办公等），卡片带 🆕 标记
- **ESG 模块**：新增 ESG与合规部、ESG与气候风险管理流程

## 快速启动

### 方式一：本地直接打开
直接用浏览器打开 `index.html` 即可（部分浏览器可能因跨域限制无法加载 data.json）。

### 方式二：本地 HTTP 服务器（推荐）
```bash
cd iso-platform/
python3 -m http.server 8899
```
然后访问 http://localhost:8899

### 方式三：内网部署
将整个 `iso-platform/` 目录部署到任意静态文件服务器（Nginx / Apache / IIS）。

## 数据维护指南

### 添加新部门
在 `data.json` 的 `departments` 数组中新增一条记录：
```json
{ "id": "legal", "name": "法务部", "order": 7, "active": true }
```

### 添加新条款
在 `data.json` 的 `clauses` 数组中新增：
```json
{
  "id": "10.1",
  "standardId": "ISO9001",
  "title": "改进-总则",
  "description": "组织应确定和选择改进机会，并实施任何必要的措施...",
  "order": 13,
  "active": true
}
```

### 添加新流程
在 `data.json` 的 `processes` 数组中新增，nodes 为流程节点：
```json
{
  "id": "audit",
  "name": "内部审核流程",
  "description": "年度内审计划到审核报告全流程",
  "order": 5,
  "active": true,
  "nodes": [
    { "id": "audit-node1", "name": "编制审核计划", "order": 1 },
    { "id": "audit-node2", "name": "实施现场审核", "order": 2 },
    { "id": "audit-node3", "name": "发布审核报告", "order": 3 }
  ]
}
```

### 添加新条目记录
在 `data.json` 的 `records` 数组中新增：
```json
{
  "id": "recXXX",
  "clauseId": "10.1",
  "deptId": "quality",
  "processId": "audit",
  "processNodeId": "audit-node1",
  "policyTitle": "《内部审核管理程序》",
  "policyLink": "https://xxx",
  "responsibility": "质量部负责策划并实施年度内部审核计划...",
  "checkPoints": [
    "内审计划是否按时发布",
    "内审员资质是否有效",
    "不符合项是否跟踪关闭"
  ],
  "evidences": [
    { "type": "link", "name": "年度内审计划", "url": "https://xxx" },
    { "type": "file", "name": "内审检查表.xlsx" }
  ],
  "status": "完备"
}
```

### 临时隐藏某项
将对应条目中的 `"active": true` 改为 `"active": false` 即可。

## 文件结构
```
iso-platform/
├── index.html          # 主页面
├── data.json           # 数据配置（唯一需编辑的文件）
├── css/
│   └── style.css       # 样式
├── js/
│   └── app.js          # 应用逻辑
└── README.md           # 本文档
```

## 状态标识说明
- 🟢 **完备** — 该条款的职责、制度、佐证材料均已完备
- 🟡 **待补充** — 部分材料缺失，需要补充
- ⚪ **不适用** — 该条款不适用于当前部门

## 兼容性
- Chrome / Edge / Safari 最新版本
- 飞书内置浏览器
- 平板可用，手机可查看但建议桌面使用
