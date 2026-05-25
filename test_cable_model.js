const fs = require('fs');
const vm = require('vm');

const cableModelCode = fs.readFileSync('./public/cable_model.js', 'utf8');

const context = {
  console: console,
  module: module,
  require: require
};

vm.createContext(context);
vm.runInContext(cableModelCode, context);

const { CableEquationModel, CableNode, CableSegment, NetworkSolver, DynamicImpedanceController } = context.module.exports;

console.log('='.repeat(80));
console.log('电缆方程模型重构验证测试');
console.log('='.repeat(80));
console.log('');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
    passed++;
  } catch (e) {
    console.log(`❌ ${name}`);
    console.log(`   错误: ${e.message}`);
    failed++;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || '断言失败');
  }
}

console.log('【模块1】核心类实例化测试');
console.log('-'.repeat(80));

test('CableEquationModel 实例化', () => {
  const model = new CableEquationModel();
  assert(model.nodes.length === 0, '节点数组应初始为空');
  assert(model.segments.length === 0, '段数组应初始为空');
  assert(model.solver !== null, '求解器应已初始化');
});

test('CableNode 实例化', () => {
  const node = new CableNode(100, 200, 3);
  assert(node.x === 100, 'x坐标应正确设置');
  assert(node.y === 200, 'y坐标应正确设置');
  assert(node.diameter === 3, '直径应正确设置');
  assert(node.voltage === -70, '静息电位应为-70mV');
  assert(node.threshold === -55, '阈值应为-55mV');
  assert(node.capacitance > 0, '电容应大于0');
});

test('CableSegment 实例化', () => {
  const n1 = new CableNode(0, 0, 2);
  const n2 = new CableNode(100, 0, 2);
  const seg = new CableSegment(n1, n2, 100);
  assert(seg.length === 100, '长度应正确计算');
  assert(seg.impedance > 0, '阻抗应大于0');
  assert(seg.node1 === n1, '节点1引用正确');
  assert(seg.node2 === n2, '节点2引用正确');
});

test('NetworkSolver 实例化', () => {
  const solver = new NetworkSolver();
  assert(Array.isArray(solver.voltageVector), '电压向量应为数组');
  assert(Array.isArray(solver.conductanceMatrix), '电导矩阵应为数组');
});

test('DynamicImpedanceController 实例化', () => {
  const controller = new DynamicImpedanceController();
  assert(controller.adaptationRate > 0, '自适应速率应大于0');
  assert(controller.minimumMatching >= 0, '最小匹配应>=0');
  assert(controller.maximumMatching <= 1, '最大匹配应<=1');
});

console.log('');
console.log('【模块2】网络构建测试');
console.log('-'.repeat(80));

test('添加节点到模型', () => {
  const model = new CableEquationModel();
  const node = model.addNode(50, 50, 2.5);
  assert(model.nodes.length === 1, '应添加1个节点');
  assert(node.id === 0, '节点ID应从0开始');
  assert(node.diameter === 2.5, '直径应正确设置');
});

test('添加菌丝段到模型', () => {
  const model = new CableEquationModel();
  const n1 = model.addNode(0, 0, 2);
  const n2 = model.addNode(100, 0, 2);
  const seg = model.addSegment(n1, n2);
  assert(model.segments.length === 1, '应添加1个段');
  assert(seg.id === 0, '段ID应从0开始');
  assert(n1.segments.includes(seg), '节点1应包含该段');
  assert(n2.segments.includes(seg), '节点2应包含该段');
});

test('构建小型线性网络', () => {
  const model = new CableEquationModel();
  const nodes = [];
  for (let i = 0; i < 5; i++) {
    nodes.push(model.addNode(i * 100, 0, 2));
  }
  for (let i = 0; i < 4; i++) {
    model.addSegment(nodes[i], nodes[i + 1]);
  }
  assert(model.nodes.length === 5, '应有5个节点');
  assert(model.segments.length === 4, '应有4个段');
});

console.log('');
console.log('【模块3】电缆方程求解器测试');
console.log('-'.repeat(80));

test('构建电导矩阵', () => {
  const model = new CableEquationModel();
  const n1 = model.addNode(0, 0, 2);
  const n2 = model.addNode(100, 0, 2);
  model.addSegment(n1, n2);
  
  const solver = new NetworkSolver();
  const G = solver.buildConductanceMatrix(model.nodes, model.segments, 0.01);
  
  assert(G.length === 2, '矩阵大小应等于节点数');
  assert(G[0].length === 2, '矩阵应为方阵');
  assert(G[0][0] > 0, '对角元素应为正');
  assert(G[1][1] > 0, '对角元素应为正');
  assert(G[0][1] < 0, '非对角元素应为负');
  assert(Math.abs(G[0][1] - G[1][0]) < 1e-10, '矩阵应对称');
});

test('构建电流向量', () => {
  const model = new CableEquationModel();
  const n1 = model.addNode(0, 0, 2);
  const n2 = model.addNode(100, 0, 2);
  model.addSegment(n1, n2);
  
  const solver = new NetworkSolver();
  const I = solver.buildCurrentVector(model.nodes, model.segments, 0.01);
  
  assert(I.length === 2, '电流向量大小应等于节点数');
});

test('求解线性系统（2节点）', () => {
  const solver = new NetworkSolver();
  const G = [
    [2, -1],
    [-1, 2]
  ];
  const I = [1, 1];
  
  const V = solver.solveLinearSystem(G, I);
  
  assert(V.length === 2, '解向量大小应正确');
  const residual1 = Math.abs(G[0][0] * V[0] + G[0][1] * V[1] - I[0]);
  const residual2 = Math.abs(G[1][0] * V[0] + G[1][1] * V[1] - I[1]);
  assert(residual1 < 1e-6, '第一个方程残差应小于1e-6');
  assert(residual2 < 1e-6, '第二个方程残差应小于1e-6');
});

test('完整网络求解测试', () => {
  const model = new CableEquationModel();
  const n1 = model.addNode(0, 0, 2);
  const n2 = model.addNode(100, 0, 2);
  model.addSegment(n1, n2);
  
  const initialV1 = n1.voltage;
  const initialV2 = n2.voltage;
  
  model.update(0.01);
  
  assert(typeof n1.voltage === 'number', '节点1电压应为数字');
  assert(typeof n2.voltage === 'number', '节点2电压应为数字');
});

console.log('');
console.log('【模块4】阻抗匹配机制测试');
console.log('-'.repeat(80));

test('分支角度计算', () => {
  const model = new CableEquationModel();
  const center = model.addNode(100, 100, 3);
  const n1 = model.addNode(0, 100, 2);
  const n2 = model.addNode(200, 100, 2);
  const n3 = model.addNode(100, 0, 2);
  
  const seg1 = model.addSegment(center, n1);
  const seg2 = model.addSegment(center, n2);
  const seg3 = model.addSegment(center, n3);
  
  assert(typeof seg1.branchAngle === 'number', '分支角度应为数字');
  assert(seg1.branchAngle >= 0, '分支角度应>=0');
});

test('初始阻抗匹配计算', () => {
  const n1 = new CableNode(0, 0, 2);
  const n2 = new CableNode(100, 0, 2);
  const seg = new CableSegment(n1, n2);
  
  assert(typeof seg.impedanceMatching === 'number', '阻抗匹配应为数字');
  assert(seg.impedanceMatching > 0 && seg.impedanceMatching <= 1, '阻抗匹配应在(0,1]范围内');
  assert(typeof seg.transmissionCoefficient === 'number', '传输系数应为数字');
  assert(typeof seg.reflectionCoefficient === 'number', '反射系数应为数字');
  assert(Math.abs(seg.transmissionCoefficient + seg.reflectionCoefficient - 1) < 1e-10, '传输+反射=1');
});

test('动态阻抗更新', () => {
  const n1 = new CableNode(0, 0, 2);
  const n2 = new CableNode(100, 0, 2);
  const seg = new CableSegment(n1, n2);
  
  const originalTC = seg.transmissionCoefficient;
  seg.updateDynamicImpedance([seg.impedance * 0.5, seg.impedance * 2]);
  const newTC = seg.transmissionCoefficient;
  
  assert(typeof newTC === 'number', '更新后传输系数应为数字');
  assert(newTC > 0 && newTC <= 1, '更新后传输系数应在有效范围');
});

test('控制器优化分支传输', () => {
  const controller = new DynamicImpedanceController();
  const n1 = new CableNode(0, 0, 3);
  const n2 = new CableNode(100, 0, 2);
  const n3 = new CableNode(100, 100, 2);
  const n4 = new CableNode(100, -100, 2);
  
  const seg1 = new CableSegment(n1, n2);
  const seg2 = new CableSegment(n1, n3);
  const seg3 = new CableSegment(n1, n4);
  
  controller.optimizeBranchTransmission(seg1);
  
  assert(seg1.transmissionCoefficient > 0, '优化后传输系数应>0');
  assert(seg1.impedanceMatching > 0, '优化后阻抗匹配应>0');
});

console.log('');
console.log('【模块5】信号传播测试');
console.log('-'.repeat(80));

test('节点电流注入', () => {
  const node = new CableNode(0, 0, 2);
  const originalV = node.voltage;
  node.injectCurrent(50, 0.1);
  assert(node.injectedCurrent === 50, '注入电流应正确设置');
  assert(node.currentDuration === 0.1, '持续时间应正确设置');
});

test('节点电流更新', () => {
  const node = new CableNode(0, 0, 2);
  node.injectCurrent(50, 0.1);
  node.updateCurrents(0.05);
  assert(Math.abs(node.currentDuration - 0.05) < 1e-10, '持续时间应减少');
});

test('刺激后不应期', () => {
  const node = new CableNode(0, 0, 2);
  node.injectCurrent(100, 0.1);
  node.updateCurrents(0.01);
  assert(node.refractory > 0, '刺激后应进入不应期');
  assert(node.activated === true, '节点应被激活');
});

test('段状态更新', () => {
  const n1 = new CableNode(0, 0, 2);
  const n2 = new CableNode(100, 0, 2);
  const seg = new CableSegment(n1, n2);
  seg.current = 1e-9;
  
  const originalIntensity = seg.signalIntensity;
  seg.updateState(0.01);
  
  assert(typeof seg.signalIntensity === 'number', '信号强度应为数字');
});

test('模型重置', () => {
  const model = new CableEquationModel();
  const n1 = model.addNode(0, 0, 2);
  const n2 = model.addNode(100, 0, 2);
  const seg = model.addSegment(n1, n2);
  
  n1.voltage = -50;
  n1.activated = true;
  seg.signalIntensity = 0.8;
  seg.current = 1e-9;
  
  model.reset();
  
  assert(n1.voltage === -70, '电压应重置为静息电位');
  assert(n1.activated === false, '激活状态应重置');
  assert(seg.signalIntensity === 0, '信号强度应重置');
  assert(seg.current === 0, '电流应重置');
});

console.log('');
console.log('【模块6】分支衰减优化验证');
console.log('-'.repeat(80));

test('单分支低衰减', () => {
  const model = new CableEquationModel();
  const n0 = model.addNode(0, 100, 3);
  const n1 = model.addNode(100, 100, 2);
  const seg = model.addSegment(n0, n1);
  
  const branchingFactor = Math.min(1, 0.5 + 0.5 / Math.sqrt(1));
  assert(branchingFactor >= 0.85, '单分支时分支因子应>=0.85');
  assert(seg.impedanceMatching >= 0.5, '单分支阻抗匹配应>=0.5');
});

test('多分支能量分配', () => {
  const model = new CableEquationModel();
  const center = model.addNode(100, 100, 4);
  const branches = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const bn = model.addNode(100 + Math.cos(angle) * 100, 100 + Math.sin(angle) * 100, 2);
    branches.push(model.addSegment(center, bn));
  }
  
  const totalImpedance = branches.reduce((sum, b) => sum + b.impedance, 0);
  const avgImpedance = totalImpedance / branches.length;
  
  for (const seg of branches) {
    assert(seg.impedanceMatching > 0.3, `${seg.id}号分支阻抗匹配应>0.3`);
  }
});

console.log('');
console.log('【模块7】电压钳位机制验证');
console.log('-'.repeat(80));

test('静息电位稳定', () => {
  const node = new CableNode(0, 0, 2);
  const originalV = node.voltage;
  
  node.voltage = -69.95;
  node.updateCurrents(0.01);
  
  assert(node.voltage === -70, '接近静息电位时应被钳位');
});

test('静息电位不自发振荡', () => {
  const model = new CableEquationModel();
  const nodes = [];
  for (let i = 0; i < 3; i++) {
    nodes.push(model.addNode(i * 100, 0, 2));
  }
  for (let i = 0; i < 2; i++) {
    model.addSegment(nodes[i], nodes[i + 1]);
  }
  
  const initialVoltages = nodes.map(n => n.voltage);
  
  for (let i = 0; i < 100; i++) {
    model.update(0.01);
  }
  
  for (let i = 0; i < nodes.length; i++) {
    assert(Math.abs(nodes[i].voltage - initialVoltages[i]) < 1, 
           `节点${i}电压漂移应<1mV，实际${Math.abs(nodes[i].voltage - initialVoltages[i]).toFixed(2)}mV`);
  }
});

console.log('');
console.log('='.repeat(80));
console.log(`测试完成: ✅ ${passed} 通过  |  ❌ ${failed} 失败`);
console.log('='.repeat(80));

if (failed > 0) {
  process.exit(1);
}
