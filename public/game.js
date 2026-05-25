const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const backBuffer = document.createElement('canvas');
const backCtx = backBuffer.getContext('2d');

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const width = rect.width - 280;
  const height = rect.height;
  canvas.width = width;
  canvas.height = height;
  backBuffer.width = width;
  backBuffer.height = height;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

const cableModel = new CableEquationModel();
const impedanceController = new DynamicImpedanceController();

let nodes = [];
let edges = [];
let signals = [];
let particles = [];
let nutrients = [];
let gameState = 'idle';
let simulationTime = 0;
let score = 0;
let activatedCount = 0;
let propagationEvents = [];
let replayMode = false;
let replayTime = 0;
let replaySignals = [];
let topologyData = null;

const params = {
  nodeCount: 40,
  speed: 1.0,
  decay: 0.02
};

const RESTING_POTENTIAL = -70;
const THRESHOLD = -55;
const ACTION_POTENTIAL = 40;
const RESTING_DIAMETER = 2;

function generateMyceliumNetwork() {
  cableModel.nodes = [];
  cableModel.segments = [];
  nodes = [];
  edges = [];
  signals = [];
  particles = [];
  nutrients = [];
  activatedCount = 0;
  simulationTime = 0;
  propagationEvents = [];
  
  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  const maxRadius = Math.min(canvas.width, canvas.height) * 0.4;
  const layers = 4;
  
  for (let layer = 0; layer < layers; layer++) {
    const layerRadius = (layer + 1) * maxRadius / layers;
    const nodesInLayer = Math.floor(params.nodeCount * (layer + 1) / (layers * (layers + 1) / 2));
    
    for (let i = 0; i < nodesInLayer; i++) {
      const angle = (i / nodesInLayer) * Math.PI * 2 + Math.random() * 0.3;
      const radius = layerRadius + (Math.random() - 0.5) * 30;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      const diameter = RESTING_DIAMETER + Math.random() * 2;
      
      const cableNode = cableModel.addNode(x, y, diameter);
      const node = {
        x, y,
        voltage: RESTING_POTENTIAL,
        threshold: THRESHOLD,
        activated: false,
        activationTime: -1,
        refractory: 0,
        connections: [],
        diameter,
        cableNode
      };
      nodes.push(node);
    }
  }
  
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const distances = [];
    for (let j = 0; j < nodes.length; j++) {
      if (i !== j) {
        const dist = Math.hypot(node.x - nodes[j].x, node.y - nodes[j].y);
        distances.push({ index: j, dist });
      }
    }
    distances.sort((a, b) => a.dist - b.dist);
    
    const connections = Math.min(2 + Math.floor(Math.random() * 2), distances.length);
    for (let k = 0; k < connections; k++) {
      const j = distances[k].index;
      if (!node.connections.includes(j) && distances[k].dist < 120) {
        node.connections.push(j);
        if (!nodes[j].connections.includes(i)) {
          nodes[j].connections.push(i);
        }
        const segment = cableModel.addSegment(cableModel.nodes[i], cableModel.nodes[j]);
        edges.push({
          from: i,
          to: j,
          length: distances[k].dist,
          signalIntensity: 0,
          segment
        });
      }
    }
  }
  
  for (const edge of edges) {
    const nutrientCount = Math.floor(edge.length / 30);
    for (let i = 0; i < nutrientCount; i++) {
      nutrients.push({
        edge,
        t: Math.random(),
        speed: 0.001 + Math.random() * 0.002,
        active: false,
        activationTime: -1
      });
    }
  }
  
  topologyData = {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    timestamp: Date.now()
  };
}

function stimulateNode(nodeIndex) {
  if (gameState !== 'idle') return;
  
  const node = nodes[nodeIndex];
  if (!node || node.activated) return;
  
  gameState = 'stimulated';
  simulationTime = 0;
  propagationEvents = [];
  
  cableModel.stimulateNode(nodeIndex, 50, 0.1);
  
  node.activated = true;
  node.activationTime = 0;
  node.refractory = 0.5;
  activatedCount = 1;
  
  for (const connIndex of node.connections) {
    const edge = edges.find(e => 
      (e.from === nodeIndex && e.to === connIndex) || 
      (e.to === nodeIndex && e.from === connIndex)
    );
    if (edge) {
      signals.push({
        edge,
        fromNode: nodeIndex,
        toNode: connIndex,
        progress: 0,
        intensity: 1.0,
        startTime: 0,
        speed: params.speed * (0.5 + edge.segment.impedanceMatching * 0.5)
      });
      propagationEvents.push({
        time: 0,
        from_node: nodeIndex,
        to_node: connIndex,
        via_edge: edges.indexOf(edge),
        intensity: 1.0,
        branch_count: node.connections.length,
        type: 'signal_start'
      });
    }
  }
  
  for (let i = 0; i < 20; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 2;
    particles.push({
      x: node.x,
      y: node.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      type: 'electrical'
    });
  }
}

function update(dt) {
  if (gameState !== 'stimulated' && !replayMode) return;
  
  if (replayMode) {
    replayTime += dt;
    updateReplay(dt);
    return;
  }
  
  simulationTime += dt;
  
  cableModel.update(dt);
  
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const cableVoltage = cableModel.getNodeVoltage(i);
    node.voltage = cableVoltage;
    
    if (node.refractory > 0) {
      node.refractory -= dt;
    }
    
    if (!node.activated && node.voltage >= node.threshold && node.refractory <= 0) {
      activateNode(i);
    }
    
    if (node.activated && node.voltage > RESTING_POTENTIAL) {
      node.voltage = Math.max(RESTING_POTENTIAL, node.voltage - dt * 50);
    }
  }
  
  for (let i = signals.length - 1; i >= 0; i--) {
    const signal = signals[i];
    const edge = signal.edge;
    const matchingFactor = edge.segment.impedanceMatching;
    
    signal.progress += dt * 0.5 * signal.speed * matchingFactor;
    signal.intensity *= Math.max(0, 1 - params.decay * dt * 60 * (1 - matchingFactor * 0.5));
    
    edge.signalIntensity = Math.max(edge.signalIntensity, signal.intensity * (1 - Math.abs(signal.progress - 0.5) * 2));
    
    for (const nutrient of nutrients) {
      if (nutrient.edge === edge) {
        const dist = Math.abs(nutrient.t - signal.progress);
        if (dist < 0.1) {
          nutrient.active = true;
          nutrient.activationTime = simulationTime;
          nutrient.speed = Math.min(0.02, nutrient.speed + dt * 0.01);
        }
      }
    }
    
    if (signal.progress >= 1) {
      const targetNode = nodes[signal.toNode];
      if (!targetNode.activated && targetNode.refractory <= 0 && signal.intensity > 0.1) {
        cableModel.stimulateNode(signal.toNode, signal.intensity * 30, 0.05);
        
        for (const connIndex of targetNode.connections) {
          if (connIndex !== signal.fromNode) {
            const nextEdge = edges.find(e => 
              (e.from === signal.toNode && e.to === connIndex) || 
              (e.to === signal.toNode && e.from === connIndex)
            );
            if (nextEdge) {
              const siblingCount = targetNode.connections.length - 1;
              const branchingFactor = Math.min(1, 0.5 + 0.5 / Math.sqrt(siblingCount));
              const angleFactor = Math.cos(Math.min(nextEdge.segment.branchAngle, Math.PI / 2));
              const newIntensity = signal.intensity * 0.95 * branchingFactor * (0.7 + 0.3 * angleFactor);
              
              if (newIntensity > 0.05) {
                signals.push({
                  edge: nextEdge,
                  fromNode: signal.toNode,
                  toNode: connIndex,
                  progress: 0,
                  intensity: newIntensity,
                  startTime: simulationTime,
                  speed: params.speed * (0.5 + nextEdge.segment.impedanceMatching * 0.5)
                });
                propagationEvents.push({
                  time: simulationTime,
                  from_node: signal.toNode,
                  to_node: connIndex,
                  next_to_node: signal.fromNode,
                  via_edge: edges.indexOf(nextEdge),
                  intensity: newIntensity,
                  branch_count: siblingCount,
                  type: 'signal_propagate'
                });
              }
            }
          }
        }
      }
      signals.splice(i, 1);
    }
  }
  
  for (const nutrient of nutrients) {
    if (nutrient.active) {
      nutrient.t += nutrient.speed * dt * 60;
      if (nutrient.t >= 1) {
        nutrient.t = 0;
      }
      if (simulationTime - nutrient.activationTime > 2) {
        nutrient.active = false;
        nutrient.speed = 0.001 + Math.random() * 0.002;
      }
    } else {
      nutrient.t += nutrient.speed * dt * 60;
      if (nutrient.t >= 1) nutrient.t = 0;
    }
  }
  
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= dt * 2;
    if (p.life <= 0) particles.splice(i, 1);
  }
  
  for (const edge of edges) {
    edge.signalIntensity *= Math.pow(0.95, dt * 60);
  }
  
  updateStats();
  
  if (signals.length === 0 && gameState === 'stimulated') {
    setTimeout(() => {
      if (signals.length === 0) {
        endSimulation();
      }
    }, 1000);
  }
}

function activateNode(nodeIndex) {
  const node = nodes[nodeIndex];
  node.activated = true;
  node.activationTime = simulationTime;
  node.refractory = 0.5;
  activatedCount++;
  
  for (let i = 0; i < 10; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.5 + Math.random() * 1;
    particles.push({
      x: node.x,
      y: node.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.8,
      type: 'activation'
    });
  }
}

function updateReplay(dt) {
  for (let i = replaySignals.length - 1; i >= 0; i--) {
    const signal = replaySignals[i];
    signal.progress += dt * 0.5 * params.speed;
    
    if (signal.progress >= 1) {
      replaySignals.splice(i, 1);
    }
  }
  
  const newEvents = propagationEvents.filter(e => 
    e.time <= replayTime && !e._replayed
  );
  
  for (const event of newEvents) {
    event._replayed = true;
    const edge = edges[event.via_edge];
    if (edge) {
      replaySignals.push({
        edge,
        fromNode: event.from_node,
        toNode: event.to_node,
        progress: 0,
        intensity: event.intensity
      });
      const targetNode = nodes[event.to_node];
      if (targetNode && !targetNode.activated) {
        targetNode.activated = true;
        targetNode.activationTime = event.time;
      }
    }
  }
  
  if (replaySignals.length === 0 && replayTime > simulationTime) {
    stopReplay();
  }
}

function startReplay() {
  if (propagationEvents.length === 0) return;
  
  replayMode = true;
  replayTime = 0;
  replaySignals = [];
  
  for (const node of nodes) {
    node.activated = false;
    node.activationTime = -1;
    node.voltage = RESTING_POTENTIAL;
  }
  for (const edge of edges) {
    edge.signalIntensity = 0;
  }
  
  const sourceEvent = propagationEvents.find(e => e.type === 'signal_start');
  if (sourceEvent) {
    nodes[sourceEvent.from_node].activated = true;
    nodes[sourceEvent.from_node].activationTime = 0;
  }
  
  for (const e of propagationEvents) {
    e._replayed = false;
  }
}

function stopReplay() {
  replayMode = false;
  replaySignals = [];
  for (const e of propagationEvents) {
    delete e._replayed;
  }
  for (const node of nodes) {
    if (node.activationTime >= 0) {
      node.activated = true;
    }
  }
}

function draw() {
  backCtx.fillStyle = '#0a0a1a';
  backCtx.fillRect(0, 0, backBuffer.width, backBuffer.height);
  
  drawBackground(backCtx);
  
  for (const edge of edges) {
    drawHypha(backCtx, edge);
  }
  
  for (const nutrient of nutrients) {
    drawNutrient(backCtx, nutrient);
  }
  
  for (const signal of signals) {
    drawSignal(backCtx, signal);
  }
  
  for (const signal of replaySignals) {
    drawReplaySignal(backCtx, signal);
  }
  
  for (const node of nodes) {
    drawNode(backCtx, node);
  }
  
  for (const p of particles) {
    drawParticle(backCtx, p);
  }
  
  ctx.drawImage(backBuffer, 0, 0);
}

function drawBackground(ctx) {
  const gradient = ctx.createRadialGradient(
    backBuffer.width / 2, backBuffer.height / 2, 0,
    backBuffer.width / 2, backBuffer.height / 2, Math.max(backBuffer.width, backBuffer.height) * 0.6
  );
  gradient.addColorStop(0, 'rgba(100, 200, 150, 0.02)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, backBuffer.width, backBuffer.height);
}

function drawHypha(ctx, edge) {
  const n1 = nodes[edge.from];
  const n2 = nodes[edge.to];
  
  ctx.strokeStyle = edge.signalIntensity > 0.1 
    ? `rgba(100, 200, 150, ${0.3 + edge.signalIntensity * 0.7})`
    : 'rgba(100, 150, 120, 0.2)';
  
  ctx.lineWidth = Math.max(1, (n1.diameter + n2.diameter) / 2 * (1 + edge.signalIntensity));
  ctx.lineCap = 'round';
  
  ctx.beginPath();
  ctx.moveTo(n1.x, n1.y);
  ctx.lineTo(n2.x, n2.y);
  ctx.stroke();
  
  if (edge.signalIntensity > 0.3) {
    ctx.strokeStyle = `rgba(150, 255, 200, ${edge.signalIntensity * 0.5})`;
    ctx.lineWidth = Math.max(2, (n1.diameter + n2.diameter) / 2 * (1 + edge.signalIntensity * 2));
    ctx.beginPath();
    ctx.moveTo(n1.x, n1.y);
    ctx.lineTo(n2.x, n2.y);
    ctx.stroke();
  }
}

function drawSignal(ctx, signal) {
  const edge = signal.edge;
  const n1 = nodes[signal.fromNode];
  const n2 = nodes[signal.toNode];
  
  const x = n1.x + (n2.x - n1.x) * signal.progress;
  const y = n1.y + (n2.y - n1.y) * signal.progress;
  
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, 20 * signal.intensity);
  gradient.addColorStop(0, `rgba(150, 255, 200, ${signal.intensity * 0.8})`);
  gradient.addColorStop(0.5, `rgba(100, 200, 150, ${signal.intensity * 0.4})`);
  gradient.addColorStop(1, 'rgba(100, 200, 150, 0)');
  
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, 20 * signal.intensity, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = `rgba(255, 255, 200, ${signal.intensity})`;
  ctx.beginPath();
  ctx.arc(x, y, 4 * signal.intensity, 0, Math.PI * 2);
  ctx.fill();
}

function drawReplaySignal(ctx, signal) {
  const edge = signal.edge;
  const n1 = nodes[signal.fromNode];
  const n2 = nodes[signal.toNode];
  
  const x = n1.x + (n2.x - n1.x) * signal.progress;
  const y = n1.y + (n2.y - n1.y) * signal.progress;
  
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, 25 * signal.intensity);
  gradient.addColorStop(0, `rgba(255, 150, 100, ${signal.intensity * 0.9})`);
  gradient.addColorStop(0.5, `rgba(255, 100, 50, ${signal.intensity * 0.5})`);
  gradient.addColorStop(1, 'rgba(255, 100, 50, 0)');
  
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, 25 * signal.intensity, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = `rgba(255, 200, 150, ${signal.intensity})`;
  ctx.beginPath();
  ctx.arc(x, y, 5 * signal.intensity, 0, Math.PI * 2);
  ctx.fill();
}

function drawNutrient(ctx, nutrient) {
  const edge = nutrient.edge;
  const n1 = nodes[edge.from];
  const n2 = nodes[edge.to];
  
  const x = n1.x + (n2.x - n1.x) * nutrient.t;
  const y = n1.y + (n2.y - n1.y) * nutrient.t;
  
  const size = nutrient.active ? 4 : 2;
  const alpha = nutrient.active ? 0.9 : 0.4;
  
  ctx.fillStyle = nutrient.active 
    ? `rgba(255, 220, 100, ${alpha})` 
    : `rgba(200, 180, 100, ${alpha})`;
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.fill();
  
  if (nutrient.active) {
    ctx.fillStyle = `rgba(255, 255, 200, 0.5)`;
    ctx.beginPath();
    ctx.arc(x, y, size * 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNode(ctx, node) {
  const voltageDisplay = Math.max(-70, Math.min(40, node.voltage));
  const normalizedV = (voltageDisplay + 70) / 110;
  
  let color;
  if (replayMode && node.activated) {
    color = `rgba(255, ${100 + Math.floor(100 * normalizedV)}, 100, 0.9)`;
  } else if (node.activated) {
    color = `rgba(100, ${150 + Math.floor(100 * normalizedV)}, ${150 + Math.floor(100 * normalizedV)}, 0.9)`;
  } else if (node.refractory > 0) {
    color = `rgba(150, 100, 100, 0.6)`;
  } else {
    color = `rgba(100, 150, 120, 0.5)`;
  }
  
  const size = node.diameter * (node.activated ? 1.5 : 1);
  
  if (node.activated) {
    const gradient = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, size * 3);
    gradient.addColorStop(0, replayMode 
      ? `rgba(255, 150, 100, ${0.3 * normalizedV})`
      : `rgba(100, 200, 150, ${0.3 * normalizedV})`);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(node.x, node.y, size * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(node.x, node.y, size, 0, Math.PI * 2);
  ctx.fill();
  
  if (node.activated || replayMode) {
    ctx.strokeStyle = replayMode ? 'rgba(255, 200, 150, 0.8)' : 'rgba(150, 255, 200, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(node.x, node.y, size + 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawParticle(ctx, p) {
  if (p.type === 'electrical') {
    ctx.fillStyle = `rgba(150, 255, 200, ${p.life})`;
  } else {
    ctx.fillStyle = `rgba(255, 255, 150, ${p.life})`;
  }
  ctx.beginPath();
  ctx.arc(p.x, p.y, 2 * p.life, 0, Math.PI * 2);
  ctx.fill();
}

function updateStats() {
  const coverage = Math.round((activatedCount / nodes.length) * 100);
  document.getElementById('score').textContent = Math.round(score);
  document.getElementById('time').textContent = simulationTime.toFixed(2) + 's';
  document.getElementById('coverage').textContent = coverage + '%';
}

function calculateScore() {
  const coverage = activatedCount / nodes.length;
  if (coverage === 0 || simulationTime === 0) return 0;
  const speedBonus = Math.max(0, 1 - simulationTime / 10);
  return Math.round(coverage * 1000 * (1 + speedBonus) / Math.max(0.1, simulationTime * simulationTime));
}

function endSimulation() {
  if (gameState !== 'stimulated') return;
  
  gameState = 'finished';
  score = calculateScore();
  const coverage = Math.round((activatedCount / nodes.length) * 100);
  
  document.getElementById('finalScore').textContent = score;
  document.getElementById('finalTime').textContent = simulationTime.toFixed(2);
  document.getElementById('finalCoverage').textContent = coverage;
  document.getElementById('resultOverlay').classList.remove('hidden');
  
  document.getElementById('recordBtn').disabled = false;
  document.getElementById('replayBtn').disabled = propagationEvents.length === 0;
  
  updateStats();
}

function hideOverlay() {
  document.getElementById('resultOverlay').classList.add('hidden');
}

canvas.addEventListener('click', (e) => {
  if (replayMode) return;
  
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  
  let closestNode = -1;
  let closestDist = Infinity;
  
  for (let i = 0; i < nodes.length; i++) {
    const dist = Math.hypot(x - nodes[i].x, y - nodes[i].y);
    if (dist < closestDist && dist < 20) {
      closestDist = dist;
      closestNode = i;
    }
  }
  
  if (closestNode >= 0) {
    stimulateNode(closestNode);
  }
});

document.getElementById('generateBtn').addEventListener('click', () => {
  gameState = 'idle';
  replayMode = false;
  generateMyceliumNetwork();
  document.getElementById('recordBtn').disabled = true;
  document.getElementById('replayBtn').disabled = true;
});

document.getElementById('resetBtn').addEventListener('click', () => {
  gameState = 'idle';
  replayMode = false;
  signals = [];
  particles = [];
  activatedCount = 0;
  simulationTime = 0;
  score = 0;
  propagationEvents = [];
  for (const node of nodes) {
    node.activated = false;
    node.activationTime = -1;
    node.refractory = 0;
    node.voltage = RESTING_POTENTIAL;
  }
  for (const edge of edges) {
    edge.signalIntensity = 0;
  }
  cableModel.reset();
  updateStats();
  document.getElementById('recordBtn').disabled = true;
  document.getElementById('replayBtn').disabled = true;
});

document.getElementById('saveTopologyBtn').addEventListener('click', async () => {
  if (!topologyData) return;
  
  const topology = {
    name: `拓扑_${new Date().toLocaleTimeString()}`,
    nodeCount: nodes.length,
    edgeCount: edges.length,
    nodes: nodes.map(n => ({ x: n.x, y: n.y, diameter: n.diameter })),
    edges: edges.map(e => ({ from: e.from, to: e.to })),
    timestamp: Date.now()
  };
  
  try {
    const response = await fetch('/api/topologies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(topology)
    });
    if (response.ok) {
      loadTopologies();
    }
  } catch (e) {
    console.error('保存失败:', e);
  }
});

document.getElementById('recordBtn').addEventListener('click', async () => {
  if (gameState !== 'finished') return;
  
  const signalRecord = {
    score,
    simulationTime,
    coverage: activatedCount / nodes.length,
    sourceNode: propagationEvents[0]?.from_node || 0,
    nodeCount: nodes.length,
    edgeCount: edges.length,
    propagationEvents: propagationEvents.map(e => ({
      time: e.time,
      from_node: e.from_node,
      to_node: e.to_node,
      next_to_node: e.next_to_node,
      via_edge: e.via_edge,
      intensity: e.intensity,
      branch_count: e.branch_count,
      type: e.type
    })),
    edgeConductivities: edges.map(e => ({
      edge_index: edges.indexOf(e),
      impedance_matching: e.segment.impedanceMatching,
      transmission_coefficient: e.segment.transmissionCoefficient,
      branch_angle: e.segment.branchAngle
    })),
    parameters: { ...params },
    timestamp: Date.now()
  };
  
  try {
    const response = await fetch('/api/signals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(signalRecord)
    });
    if (response.ok) {
      loadScores();
    }
  } catch (e) {
    console.error('记录失败:', e);
  }
});

document.getElementById('replayBtn').addEventListener('click', () => {
  if (replayMode) {
    stopReplay();
    document.getElementById('replayBtn').textContent = '回放信号传播';
  } else {
    startReplay();
    document.getElementById('replayBtn').textContent = '停止回放';
  }
});

async function loadTopologies() {
  try {
    const response = await fetch('/api/topologies');
    const topologies = await response.json();
    const list = document.getElementById('topologyList');
    list.innerHTML = topologies.slice(0, 5).map(t => `
      <div class="topology-item">
        ${t.name} (${t.nodeCount}节点)
      </div>
    `).join('');
  } catch (e) {
    console.error('加载失败:', e);
  }
}

async function loadScores() {
  try {
    const response = await fetch('/api/scores');
    const scores = await response.json();
    const board = document.getElementById('scoreBoard');
    board.innerHTML = scores.map((s, i) => `
      <div class="score-item">
        <span>${i + 1}. ${Math.round(s.score)}分</span>
        <span>${s.coverage}%</span>
      </div>
    `).join('');
  } catch (e) {
    console.error('加载失败:', e);
  }
}

document.getElementById('nodeCount').addEventListener('input', (e) => {
  params.nodeCount = parseInt(e.target.value);
  document.getElementById('nodeCountVal').textContent = params.nodeCount;
});

document.getElementById('speed').addEventListener('input', (e) => {
  params.speed = parseFloat(e.target.value);
  document.getElementById('speedVal').textContent = params.speed.toFixed(1);
});

document.getElementById('decay').addEventListener('input', (e) => {
  params.decay = parseFloat(e.target.value);
  document.getElementById('decayVal').textContent = params.decay.toFixed(3);
});

let lastTime = 0;
function gameLoop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
  lastTime = timestamp;
  
  update(dt);
  draw();
  
  requestAnimationFrame(gameLoop);
}

generateMyceliumNetwork();
loadTopologies();
loadScores();
requestAnimationFrame(gameLoop);

window.hideOverlay = hideOverlay;
