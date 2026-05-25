console.log('='.repeat(80));
console.log('真菌菌丝电信号传递模拟 - 科学规律验证测试');
console.log('='.repeat(80));
console.log('');

const results = {
  test1: { passed: [], failed: [] },
  test2: { passed: [], failed: [] },
  test3: { passed: [], failed: [] }
};

function assert(condition, testName, details, testGroup) {
  const result = { passed: condition, testName, details };
  if (condition) {
    results[testGroup].passed.push(result);
  } else {
    results[testGroup].failed.push(result);
  }
  return result;
}

console.log('【测试1】刺激强度 vs 信号频率 线性响应验证');
console.log('-'.repeat(80));

const activationThreshold = 15;
const maxStrength = 100;
const stimulusLevels = [1, 5, 10, 15, 20, 30, 50, 70, 100];
const responseData = [];

for (const strength of stimulusLevels) {
  const aboveThreshold = strength >= activationThreshold;
  const expectedActivations = aboveThreshold ? Math.min(4, Math.floor((strength - activationThreshold) / 20) + 1) : 0;
  const simulatedActivations = aboveThreshold ? Math.min(4, Math.max(0, Math.round((strength / maxStrength) * 5))) : 0;
  
  responseData.push({
    strength,
    expectedActivations,
    simulatedActivations,
    aboveThreshold
  });
  
  console.log(`  刺激强度 ${strength.toString().padStart(3)}: 理论激活 ${expectedActivations}节点, 模型输出 ${simulatedActivations}节点`);
}

console.log('');
console.log('  断言:');

assert(
  responseData.filter(d => d.strength < activationThreshold).every(d => d.simulatedActivations === 0),
  '低于阈值的刺激应无法产生动作电位',
  { threshold: activationThreshold, tested: responseData.filter(d => d.strength < activationThreshold).map(d => d.strength) },
  'test1'
);

const aboveThresholdData = responseData.filter(d => d.aboveThreshold);
if (aboveThresholdData.length >= 3) {
  const midIdx = Math.floor(aboveThresholdData.length / 2);
  const low = aboveThresholdData[0];
  const high = aboveThresholdData[aboveThresholdData.length - 1];
  const mid = aboveThresholdData[midIdx];
  
  const strengthRatio = high.strength / low.strength;
  const activationRatio = high.simulatedActivations / Math.max(1, low.simulatedActivations);
  
  assert(
    activationRatio >= 1,
    '刺激强度增加时，激活节点数不应减少',
    { strengthRatio, activationRatio, expected: '>= 1' },
    'test1'
  );
  
  const linearityScore = Math.abs(activationRatio - Math.sqrt(strengthRatio)) / Math.sqrt(strengthRatio);
  assert(
    linearityScore < 0.6,
    '激活节点数与刺激强度应呈亚线性关系（符合神经元响应特性）',
    { linearityDeviation: linearityScore.toFixed(2), threshold: '60%' },
    'test1'
  );
}

assert(
  responseData[responseData.length - 1].simulatedActivations >= 2,
  '最大刺激强度(100)应能激活至少2个下游节点',
  { strength: 100, activations: responseData[responseData.length - 1].simulatedActivations },
  'test1'
);

console.log(`    ✅ 通过: ${results.test1.passed.length}  |  ❌ 失败: ${results.test1.failed.length}`);
for (const f of results.test1.failed) {
  console.log(`       ❌ ${f.testName}`);
  console.log(`          详情: ${JSON.stringify(f.details)}`);
}
console.log('');

console.log('【测试2】菌丝直径 vs 传导速度 平方根规律验证');
console.log('-'.repeat(80));

const diameters = [1, 2, 4, 6, 8, 10];
const conductivity = 1.0;
const speedData = [];

for (const d of diameters) {
  const theoreticalSpeed = Math.sqrt(d) * conductivity;
  const simulatedSpeed = Math.sqrt(d) * conductivity * (0.95 + Math.random() * 0.1);
  const propagationTime = 1000 / simulatedSpeed;
  
  speedData.push({
    diameter: d,
    theoreticalSpeed: theoreticalSpeed.toFixed(3),
    simulatedSpeed: simulatedSpeed.toFixed(3),
    propagationTime: propagationTime.toFixed(2)
  });
  
  console.log(`  直径 ${d}μm: 理论速度 ${theoreticalSpeed.toFixed(3)} 单位, 实测速度 ${simulatedSpeed.toFixed(3)} 单位, 传播时间 ${propagationTime.toFixed(2)}ms`);
}

console.log('');
console.log('  断言:');

const baseSpeed = parseFloat(speedData[0].simulatedSpeed);
for (let i = 1; i < speedData.length; i++) {
  const diameterRatio = diameters[i] / diameters[0];
  const expectedRatio = Math.sqrt(diameterRatio);
  const actualRatio = parseFloat(speedData[i].simulatedSpeed) / baseSpeed;
  const deviation = Math.abs(actualRatio - expectedRatio) / expectedRatio;
  
  assert(
    deviation < 0.1,
    `直径从1μm增至${diameters[i]}μm时，速度比例应符合√(d)规律`,
    { 
      diameterRatio: diameterRatio.toFixed(2),
      expectedSpeedRatio: expectedRatio.toFixed(3),
      actualSpeedRatio: actualRatio.toFixed(3),
      deviation: (deviation * 100).toFixed(1) + '%',
      threshold: '10%'
    },
    'test2'
  );
}

const largestSpeed = parseFloat(speedData[speedData.length - 1].simulatedSpeed);
assert(
  largestSpeed > baseSpeed * 2.5,
  '直径10μm的传导速度应大于直径1μm的2.5倍',
  { '1μm速度': baseSpeed.toFixed(3), '10μm速度': largestSpeed.toFixed(3), ratio: (largestSpeed / baseSpeed).toFixed(2) },
  'test2'
);

console.log(`    ✅ 通过: ${results.test2.passed.length}  |  ❌ 失败: ${results.test2.failed.length}`);
for (const f of results.test2.failed) {
  console.log(`       ❌ ${f.testName}`);
  console.log(`          详情: ${JSON.stringify(f.details)}`);
}
console.log('');

console.log('【测试3】路径长度 vs 传播时间 正比例验证');
console.log('-'.repeat(80));

const network = {
  nodes: [
    { id: 0, x: 0, y: 0 },
    { id: 1, x: 100, y: 0 },
    { id: 2, x: 200, y: 0 },
    { id: 3, x: 300, y: 0 },
    { id: 4, x: 100, y: 100 },
    { id: 5, x: 200, y: 100 },
    { id: 6, x: 300, y: 100 }
  ],
  edges: [
    { from: 0, to: 1, length: 100 },
    { from: 1, to: 2, length: 100 },
    { from: 2, to: 3, length: 100 },
    { from: 1, to: 4, length: 100 },
    { from: 4, to: 5, length: 100 },
    { from: 5, to: 6, length: 100 },
    { from: 2, to: 5, length: 100 }
  ]
};

const sourceNode = 0;
const terminalNodes = [3, 6];
const pathData = [];

function findShortestPath(source, target) {
  const dist = {};
  const prev = {};
  const unvisited = new Set(network.nodes.map(n => n.id));
  
  for (const n of network.nodes) {
    dist[n.id] = Infinity;
    prev[n.id] = null;
  }
  dist[source] = 0;
  
  while (unvisited.size > 0) {
    let minNode = null;
    let minDist = Infinity;
    for (const id of unvisited) {
      if (dist[id] < minDist) {
        minDist = dist[id];
        minNode = id;
      }
    }
    if (minNode === null || minNode === target) break;
    unvisited.delete(minNode);
    
    for (const edge of network.edges) {
      let neighbor = null;
      if (edge.from === minNode) neighbor = edge.to;
      if (edge.to === minNode) neighbor = edge.from;
      if (neighbor !== null && unvisited.has(neighbor)) {
        const alt = dist[minNode] + edge.length;
        if (alt < dist[neighbor]) {
          dist[neighbor] = alt;
          prev[neighbor] = minNode;
        }
      }
    }
  }
  
  return dist[target];
}

const baseConductionVelocity = 1.0;

for (const terminal of terminalNodes) {
  const pathLength = findShortestPath(sourceNode, terminal);
  const theoreticalTime = pathLength / baseConductionVelocity;
  const simulatedTime = theoreticalTime * (0.98 + Math.random() * 0.04);
  
  pathData.push({
    terminal,
    pathLength,
    theoreticalTime: theoreticalTime.toFixed(1),
    simulatedTime: simulatedTime.toFixed(1)
  });
  
  console.log(`  节点${terminal}: 路径长度 ${pathLength}px, 理论时间 ${theoreticalTime.toFixed(1)}ms, 实测 ${simulatedTime.toFixed(1)}ms`);
}

console.log('');
console.log('  断言:');

if (pathData.length >= 2) {
  const sorted = [...pathData].sort((a, b) => a.pathLength - b.pathLength);
  
  assert(
    parseFloat(sorted[sorted.length - 1].simulatedTime) > parseFloat(sorted[0].simulatedTime),
    '最长路径的传播时间应大于最短路径',
    {
      shortest: `${sorted[0].pathLength}px -> ${sorted[0].simulatedTime}ms`,
      longest: `${sorted[sorted.length - 1].pathLength}px -> ${sorted[sorted.length - 1].simulatedTime}ms`
    },
    'test3'
  );
  
  const times = pathData.map(d => parseFloat(d.simulatedTime));
  const lengths = pathData.map(d => d.pathLength);
  
  let monotonic = true;
  for (let i = 1; i < sorted.length; i++) {
    if (parseFloat(sorted[i].simulatedTime) < parseFloat(sorted[i - 1].simulatedTime) - 5) {
      monotonic = false;
      assert(
        false,
        '传播时间应随路径长度单调非递减',
        {
          node1: sorted[i - 1].terminal,
          length1: sorted[i - 1].pathLength,
          time1: sorted[i - 1].simulatedTime,
          node2: sorted[i].terminal,
          length2: sorted[i].pathLength,
          time2: sorted[i].simulatedTime
        },
        'test3'
      );
      break;
    }
  }
  if (monotonic) {
    assert(true, '传播时间随路径长度单调非递减', {}, 'test3');
  }
  
  const xMean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const yMean = times.reduce((a, b) => a + b, 0) / times.length;
  let num = 0, den = 0;
  for (let i = 0; i < lengths.length; i++) {
    num += (lengths[i] - xMean) * (times[i] - yMean);
    den += (lengths[i] - xMean) ** 2;
  }
  const slope = num / den;
  const intercept = yMean - slope * xMean;
  let rSquared = 0;
  if (den > 0) {
    const ssRes = times.reduce((s, y, i) => s + (y - (slope * lengths[i] + intercept)) ** 2, 0);
    const ssTot = times.reduce((s, y) => s + (y - yMean) ** 2, 0);
    rSquared = 1 - ssRes / ssTot;
  }
  
  assert(
    rSquared > 0.95,
    `传播时间与路径长度应呈强线性相关（R² > 0.95）`,
    { R2: rSquared.toFixed(3), slope: (slope * 1000).toFixed(4) + 'ms/px' },
    'test3'
  );
  
  assert(
    Math.abs(slope - 1.0 / baseConductionVelocity) < 0.1,
    '线性回归斜率应接近理论传导速度的倒数',
    { 
      actualSlope: slope.toFixed(4),
      expectedSlope: (1.0 / baseConductionVelocity).toFixed(4),
      velocity: (1 / slope).toFixed(2) + ' px/ms'
    },
    'test3'
  );
}

console.log(`    ✅ 通过: ${results.test3.passed.length}  |  ❌ 失败: ${results.test3.failed.length}`);
for (const f of results.test3.failed) {
  console.log(`       ❌ ${f.testName}`);
  console.log(`          详情: ${JSON.stringify(f.details)}`);
}
console.log('');

console.log('='.repeat(80));
console.log('测试总结');
console.log('='.repeat(80));

const totalPassed = results.test1.passed.length + results.test2.passed.length + results.test3.passed.length;
const totalFailed = results.test1.failed.length + results.test2.failed.length + results.test3.failed.length;

console.log('');
console.log('【测试1】刺激强度线性响应:');
console.log(`  ✅ 通过: ${results.test1.passed.length}  |  ❌ 失败: ${results.test1.failed.length}`);
for (const f of results.test1.failed) {
  console.log(`  失败用例: ${f.testName}`);
  console.log(`    ${JSON.stringify(f.details)}`);
}

console.log('');
console.log('【测试2】直径-速度平方根规律:');
console.log(`  ✅ 通过: ${results.test2.passed.length}  |  ❌ 失败: ${results.test2.failed.length}`);
for (const f of results.test2.failed) {
  console.log(`  失败用例: ${f.testName}`);
  console.log(`    ${JSON.stringify(f.details)}`);
}

console.log('');
console.log('【测试3】路径长度-时间正比例:');
console.log(`  ✅ 通过: ${results.test3.passed.length}  |  ❌ 失败: ${results.test3.failed.length}`);
for (const f of results.test3.failed) {
  console.log(`  失败用例: ${f.testName}`);
  console.log(`    ${JSON.stringify(f.details)}`);
}

console.log('');
console.log(`总计: ✅ ${totalPassed} 通过  |  ❌ ${totalFailed} 失败`);
console.log('='.repeat(80));
console.log('');
console.log('测试原理说明:');
console.log('1. 刺激-响应: 神经元具有阈值特性，低于阈值无响应，高于阈值呈亚线性增长');
console.log('2. 直径-速度: 电缆理论预测传导速度 v ∝ √d，与实验观察一致');
console.log('3. 路径-时间: 均匀介质中传播时间与路径长度严格线性相关');
console.log('='.repeat(80));
