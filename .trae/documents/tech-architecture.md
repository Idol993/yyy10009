## 1. 架构设计

```mermaid
graph TB
    subgraph "主线程 (UI Thread)"
        "Canvas 渲染引擎"
        "HUD 控制面板"
        "单位管理器"
        "输入处理器"
    end
    subgraph "Web Worker (寻路线程)"
        "JPS 预计算引擎"
        "增量流场计算器"
        "A* 单点寻路器"
    end
    subgraph "SharedArrayBuffer"
        "流场方向数据 Int8Array"
        "流场代价数据 Float32Array"
        "障碍物标记 Uint8Array"
        "JPS 跳点表 Uint32Array"
    end
    "输入处理器" --> "障碍物变更事件"
    "障碍物变更事件" --> "Web Worker (寻路线程)"
    "Web Worker (寻路线程)" --> "SharedArrayBuffer"
    "SharedArrayBuffer" --> "单位管理器"
    "单位管理器" --> "Canvas 渲染引擎"
```

## 2. 技术说明
- 前端：React 18 + TypeScript + Tailwind CSS + Vite
- 渲染：Canvas 2D API（OffscreenCanvas 用于 Worker 渲染可选）
- 寻路计算：Web Worker（Dedicated Worker）
- 数据共享：SharedArrayBuffer + Atomics
- 状态管理：Zustand
- 无后端需求

## 3. 路由定义
| 路由 | 用途 |
|------|------|
| / | 地图模拟器主页（全屏 Canvas + HUD） |
| /console | 寻路控制台（流场可视化 + 性能监控 + 参数调节） |

## 4. 核心算法设计

### 4.1 流场（Flow Field）
- 为每个目标点计算全地图方向场，存储为 Int8Array（8方向编码）
- 代价场存储为 Float32Array，用于多目标合并
- 基于 Dijkstra/EIKonal 传播算法，从目标点向外扩散

### 4.2 增量流场更新
- 障碍物变更时，仅重新计算受影响区域（影响半径 R 内）
- 使用"脏标记"队列追踪变更瓦片
- 双缓冲策略：前台流场供单位读取，后台流场增量更新后原子交换

### 4.3 JPS 预计算
- 对静态障碍物预计算跳点表（Jump Point Table）
- 跳点表存储每个瓦片的水平/垂直跳点距离
- 动态障碍物变更时，局部失效跳点并触发增量重算
- JPS 用于单点 A* 寻路加速，减少扩展节点数 10-50x

### 4.4 性能预算
- 流场计算：<5ms（增量更新）
- 单点 A* + JPS：<2ms
- 单位移动插值：<1ms / 10000单位
- Canvas 渲染：<8ms（视口裁剪 + 实例化渲染）
- 总帧时间：<16ms (60fps)

## 5. 数据模型

### 5.1 SharedArrayBuffer 布局
```
偏移 0         : Uint8Array[4096*4096]  - 障碍物标记 (0=通行, 1=障碍)
偏移 16MB      : Int8Array[4096*4096]   - 流场方向 (0-7 八方向)
偏移 20MB      : Float32Array[4096*4096] - 流场代价
偏移 84MB      : Uint32Array[4096*4096]  - JPS 跳点水平距离
偏移 100MB     : Uint32Array[4096*4096]  - JPS 跳点垂直距离
总计约 116MB
```

### 5.2 消息协议（主线程 ↔ Worker）
```typescript
// 主线程 → Worker
type WorkerRequest =
  | { type: 'INIT'; mapSize: number; }
  | { type: 'SET_OBSTACLE'; x: number; y: number; isObstacle: boolean; }
  | { type: 'COMPUTE_FLOW_FIELD'; targets: Array<{x:number;y:number}>; }
  | { type: 'FIND_PATH'; from: {x:number;y:number}; to: {x:number;y:number}; }
  | { type: 'INCREMENTAL_UPDATE'; dirtyTiles: Array<{x:number;y:number}>; }

// Worker → 主线程
type WorkerResponse =
  | { type: 'FLOW_FIELD_READY'; timestamp: number; }
  | { type: 'PATH_RESULT'; path: Array<{x:number;y:number}>; duration: number; }
  | { type: 'PERFORMANCE_METRICS'; flowComputeTime: number; jpsCacheHitRate: number; }
```
