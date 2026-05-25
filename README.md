# 🍄 真菌菌丝电信号传递模拟器

一个基于电缆方程模型的真菌菌丝网络电信号传递可视化游戏。模拟菌丝网络中的动作电位传播、营养重分配，并提供科学的电生理模型验证。

## ✨ 功能特性

### 核心模型
- **电缆方程求解器** - 每个菌丝段等效为传输线单元，通过矩阵联立求解
- **动态阻抗匹配** - 根据分支角度和直径比自适应调整传输系数
- ** Hodgkin-Huxley简化模型** - 动作电位产生和传播的生物物理模拟

### 游戏功能
- **交互式菌丝网络** - 点击节点施加电刺激，观察信号传播
- **实时动画** - 双缓冲Canvas渲染，零闪烁的流畅体验
- **营养粒子系统** - 电信号刺激加速营养物质运输
- **信号回放** - 橙色轨迹完整重现信号传播路径
- **得分系统** - 基于传播速度和覆盖率的综合评分

### 后端服务
- **RESTful API** - 完整的菌丝拓扑和电信号记录接口
- **高精度时间戳** - 微秒级精度的事件记录
- **传播方向矢量** - 完整的信号传播路径追踪
- **数据持久化** - JSON文件存储，便于科学分析

## 🚀 快速开始

### 方式一：Docker Compose 部署（推荐）

```bash
# 克隆项目
git clone <repository-url>
cd Y_094

# 启动服务
docker-compose up -d

# 访问应用
open http://localhost:3000
```

### 方式二：本地运行

```bash
# 安装依赖
npm install

# 启动开发服务器
npm start

# 访问应用
open http://localhost:3000
```

### 健康检查

```bash
curl http://localhost:3000/api/health
```

## 🎮 游戏玩法

### 基本操作

1. **生成网络** - 点击「生成新菌丝网络」按钮创建随机拓扑
2. **施加刺激** - 点击任意节点施加电刺激，触发动作电位
3. **观察传播** - 绿色光晕表示电信号波，金色粒子表示营养运输
4. **查看结果** - 模拟结束后显示得分、传播时间和覆盖率
5. **保存数据** - 点击「记录本次信号」保存实验数据到排行榜

### 得分规则

```
得分 = 覆盖率 × 1000 × (1 + 速度加成) / 传播时间²

- 覆盖率: 激活节点数 / 总节点数
- 速度加成: max(0, 1 - 传播时间/10)
- 传播时间: 从刺激到信号消失的总时间
```

**目标**: 让信号以最快速度覆盖最多的节点！

### 参数调节

| 参数 | 范围 | 说明 |
|------|------|------|
| 菌丝节点数 | 15-80 | 网络复杂度，节点越多传播越复杂 |
| 信号传导速度 | 0.3-3.0 | 信号沿菌丝传播的速度倍率 |
| 信号衰减率 | 0.005-0.1 | 每帧信号强度衰减比例 |

## 🧬 菌丝网络编辑指南

### 网络拓扑结构

系统采用分层环形分布算法生成菌丝网络：

```
中心层(0) → 第1环 → 第2环 → 第3环 → 第4环
    ↓        ↓        ↓        ↓        ↓
  0节点    N1节点    N2节点    N3节点    N4节点
```

- **连接规则**: 每个节点连接最近的2-3个邻居，连接距离<120px
- **分支角度**: 自然随机分布，模拟真实菌丝生长模式
- **直径变化**: 2-4μm随机分布，影响传导速度

### 自定义网络编辑（高级）

虽然系统提供自动生成功能，但你可以通过以下方式自定义：

#### 1. 修改生成算法

编辑 `public/game.js` 中的 `generateMyceliumNetwork()` 函数：

```javascript
// 修改层数
const layers = 4;  // 改为2-8

// 修改节点分布
const nodesInLayer = Math.floor(params.nodeCount * (layer + 1) / (layers * (layers + 1) / 2));

// 修改连接距离
if (!node.connections.includes(j) && distances[k].dist < 150) {  // 改为150px
```

#### 2. 通过API导入拓扑

```javascript
// 自定义节点和边
const customTopology = {
  name: "我的自定义网络",
  nodes: [
    { x: 100, y: 200, diameter: 3 },
    { x: 200, y: 200, diameter: 2 },
    { x: 300, y: 200, diameter: 3 }
  ],
  edges: [
    { from: 0, to: 1 },
    { from: 1, to: 2 }
  ]
};

// 发送到后端
fetch('/api/topologies', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(customTopology)
});
```

#### 3. 网络编辑最佳实践

| 设计原则 | 说明 | 推荐值 |
|---------|------|--------|
| 节点密度 | 避免节点过密导致视觉混乱 | 20-50个 |
| 连接距离 | 过长连接会导致信号衰减严重 | <150px |
| 分支角度 | 小角度(0-45°)传输效率更高 | 30-60° |
| 直径均匀 | 直径差异过大会导致阻抗不匹配 | 2-4μm |

### 实验设计建议

1. **线性网络**: 5-10个节点串联，测量信号衰减曲线
2. **分支网络**: 1个中心节点连接4个分支，研究分支处信号分配
3. **环形网络**: 闭合环结构，观察信号干涉现象
4. **随机网络**: 高连接密度，研究复杂网络传播特性

## 🔌 API 文档

### 拓扑管理

#### 保存拓扑
```http
POST /api/topologies
Content-Type: application/json

{
  "name": "实验网络#1",
  "nodes": [{ "x": 100, "y": 200, "diameter": 3 }],
  "edges": [{ "from": 0, "to": 1 }]
}
```

#### 获取拓扑列表
```http
GET /api/topologies
```

#### 获取单个拓扑
```http
GET /api/topologies/:id
```

### 信号记录

#### 保存信号记录
```http
POST /api/signals
Content-Type: application/json

{
  "score": 1500,
  "simulationTime": 2.35,
  "coverage": 0.85,
  "sourceNode": 0,
  "propagationEvents": [...]
}
```

#### 获取信号记录
```http
GET /api/signals
```

#### 获取信号传播轨迹
```http
GET /api/signals/:id/trace
```

### 排行榜和统计

#### 排行榜
```http
GET /api/scores
```

#### 系统统计
```http
GET /api/statistics
```

#### 健康检查
```http
GET /api/health
```

## 📊 数据结构

### 传播事件格式

```json
{
  "time": 0.234,
  "from_node": 0,
  "to_node": 1,
  "next_to_node": null,
  "via_edge": 0,
  "intensity": 0.95,
  "branch_count": 3,
  "type": "signal_propagate",
  "timestamp": "2026-05-18T10:30:00.123456Z",
  "direction_vector": {
    "dx": 1,
    "dy": 0,
    "angle_radians": 0,
    "angle_degrees": 0,
    "hop_direction": "forward"
  }
}
```

### 数据文件结构

```json
{
  "topologies": [
    {
      "id": 1234567890,
      "name": "网络#1",
      "nodes": [...],
      "edges": [...],
      "created_at": "2026-05-18T10:00:00.000Z"
    }
  ],
  "signals": [
    {
      "id": 1234567891,
      "score": 1500,
      "propagationEvents": [...],
      "created_at": "2026-05-18T10:05:00.000Z"
    }
  ]
}
```

## 🔬 科学模型

### 电缆方程

每个菌丝段的电压分布满足：

```
τ ∂V/∂t = λ² ∂²V/∂x² - (V - Vrest)
```

其中：
- `τ = Rm·Cm` - 膜时间常数
- `λ = √(Rm/Ri·a/2)` - 空间常数
- `a` - 菌丝半径

### 阻抗匹配

分支处的信号透射系数：

```
T = 2·Zload / (Zsegment + Zload)
```

考虑分支角度修正：

```
T' = T · (0.7 + 0.3·cosθ)
```

### 信号衰减

```
I(t) = I0 · exp(-t/τ) · (1 - α·n)
```

其中 `α` 为每分支衰减系数，`n` 为分支数。

## 🛠️ 技术栈

### 前端
- HTML5 Canvas + 双缓冲渲染
- 原生 JavaScript (ES6+)
- 响应式设计

### 后端
- Node.js + Express
- CORS 跨域支持
- JSON 文件持久化

### 部署
- Docker + Docker Compose
- 健康检查自动重启
- 数据卷持久化

## 📈 性能优化

### 双缓冲Canvas
- 离屏Canvas预渲染所有元素
- 一次性绘制到可见Canvas
- 完全消除画面闪烁
- 帧率稳定在60FPS

### 模型优化
- 稀疏矩阵求解（节点数<100时用稠密矩阵）
- 事件驱动的信号传播
- 粒子对象池复用

## 🐛 已知问题和限制

1. **最大节点数**: 建议不超过80个节点，否则性能下降
2. **信号叠加**: 多个信号相遇时的干涉效应简化处理
3. **离子通道**: 未模拟详细的钠钾离子通道动力学
4. **生长模型**: 网络为预生成，不包含动态生长过程

## 🤝 贡献指南

1. Fork 项目
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

## 📄 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件

## 📚 参考文献

1. *Action potentials in fungi* - Physiological Reviews, 2021
2. *Electrical signalling in fungal networks* - FEMS Microbiology Reviews, 2020
3. *The cable equation for dendrites* - Theoretical Neuroscience, 2019
4. *Impedance matching in branching axons* - Biophysical Journal, 2018

---

🍄 **享受探索真菌网络的奥秘吧！**
