const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'data.json');

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    return { topologies: [], signals: [], propagationTraces: [] };
  }
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!data.propagationTraces) data.propagationTraces = [];
    return data;
  } catch (e) {
    return { topologies: [], signals: [], propagationTraces: [] };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function generateHighPrecisionTimestamp() {
  const now = new Date();
  const milliseconds = now.getMilliseconds().toString().padStart(3, '0');
  const microseconds = Math.floor((performance.now() % 1) * 1000).toString().padStart(3, '0');
  return `${now.toISOString().slice(0, -1)}${milliseconds}${microseconds}Z`;
}

app.post('/api/topologies', (req, res) => {
  const { name, nodes, edges, nodeCount, edgeCount } = req.body;
  const data = loadData();
  const newTopology = {
    id: Date.now(),
    name: name || 'Unnamed',
    nodes: nodes || [],
    edges: edges || [],
    nodeCount: nodeCount || (nodes ? nodes.length : 0),
    edgeCount: edgeCount || (edges ? edges.length : 0),
    created_at: generateHighPrecisionTimestamp(),
    timestamp_ms: Date.now()
  };
  data.topologies.push(newTopology);
  saveData(data);
  res.json(newTopology);
});

app.get('/api/topologies', (req, res) => {
  const data = loadData();
  const topologies = data.topologies
    .sort((a, b) => b.timestamp_ms - a.timestamp_ms)
    .map(t => ({
      id: t.id,
      name: t.name,
      nodeCount: t.nodeCount,
      edgeCount: t.edgeCount,
      created_at: t.created_at
    }));
  res.json(topologies);
});

app.get('/api/topologies/:id', (req, res) => {
  const data = loadData();
  const topology = data.topologies.find(t => t.id == req.params.id);
  if (!topology) return res.status(404).json({ error: 'Topology not found' });
  res.json(topology);
});

app.post('/api/signals', (req, res) => {
  const { 
    score, 
    simulationTime, 
    coverage, 
    sourceNode, 
    nodeCount, 
    edgeCount,
    propagationEvents,
    edgeConductivities,
    parameters
  } = req.body;
  
  const data = loadData();
  
  const enhancedEvents = propagationEvents ? propagationEvents.map(event => {
    const directionVector = calculateDirectionVector(event, nodeCount);
    return {
      ...event,
      timestamp: generateHighPrecisionTimestamp(),
      timestamp_unix: Date.now() + event.time * 1000,
      direction_vector: directionVector,
      signal_magnitude: Math.abs(event.intensity),
      propagation_id: `${event.from_node}_${event.to_node}_${Date.now()}`
    };
  }) : [];
  
  const newSignal = {
    id: Date.now(),
    score,
    simulationTime,
    coverage,
    sourceNode,
    nodeCount,
    edgeCount,
    propagationEvents: enhancedEvents,
    edgeConductivities: edgeConductivities || [],
    parameters: parameters || {},
    created_at: generateHighPrecisionTimestamp(),
    timestamp_ms: Date.now(),
    total_propagation_distance: calculateTotalDistance(enhancedEvents),
    average_propagation_speed: calculateAverageSpeed(enhancedEvents, simulationTime),
    signal_diversity_index: calculateDiversityIndex(enhancedEvents)
  };
  
  data.signals.push(newSignal);
  saveData(data);
  res.json({ id: newSignal.id, signal_count: enhancedEvents.length });
});

function calculateDirectionVector(event, totalNodes) {
  const fromIdx = event.from_node;
  const toIdx = event.to_node;
  const dx = toIdx - fromIdx;
  const dy = 0;
  
  const magnitude = Math.sqrt(dx * dx + dy * dy) || 1;
  const angle = Math.atan2(dy, dx);
  
  return {
    dx: dx / magnitude,
    dy: dy / magnitude,
    angle_radians: angle,
    angle_degrees: (angle * 180 / Math.PI),
    from_index: fromIdx,
    to_index: toIdx,
    hop_direction: dx > 0 ? 'forward' : dx < 0 ? 'backward' : 'stationary'
  };
}

function calculateTotalDistance(events) {
  if (!events || events.length === 0) return 0;
  return events.reduce((sum, e) => {
    if (e.direction_vector) {
      return sum + Math.abs(e.direction_vector.dx) + Math.abs(e.direction_vector.dy);
    }
    return sum + 1;
  }, 0);
}

function calculateAverageSpeed(events, totalTime) {
  if (!events || events.length === 0 || totalTime <= 0) return 0;
  const maxTime = Math.max(...events.map(e => e.time || 0));
  const totalHops = events.length;
  return maxTime > 0 ? totalHops / maxTime : 0;
}

function calculateDiversityIndex(events) {
  if (!events || events.length === 0) return 0;
  const uniqueNodes = new Set();
  events.forEach(e => {
    uniqueNodes.add(e.from_node);
    uniqueNodes.add(e.to_node);
  });
  return uniqueNodes.size;
}

app.get('/api/signals', (req, res) => {
  const data = loadData();
  const signals = data.signals
    .sort((a, b) => b.timestamp_ms - a.timestamp_ms)
    .map(s => ({
      id: s.id,
      score: s.score,
      simulationTime: s.simulationTime,
      coverage: s.coverage,
      sourceNode: s.sourceNode,
      created_at: s.created_at,
      event_count: s.propagationEvents ? s.propagationEvents.length : 0
    }));
  res.json(signals);
});

app.get('/api/signals/:id', (req, res) => {
  const data = loadData();
  const signal = data.signals.find(s => s.id == req.params.id);
  if (!signal) return res.status(404).json({ error: 'Signal record not found' });
  res.json(signal);
});

app.get('/api/signals/:id/trace', (req, res) => {
  const data = loadData();
  const signal = data.signals.find(s => s.id == req.params.id);
  if (!signal) return res.status(404).json({ error: 'Signal record not found' });
  
  const trace = {
    signal_id: signal.id,
    source_node: signal.sourceNode,
    total_time: signal.simulationTime,
    events: signal.propagationEvents.map(e => ({
      time: e.time,
      from: e.from_node,
      to: e.to_node,
      direction: e.direction_vector,
      intensity: e.intensity,
      timestamp: e.timestamp
    }))
  };
  
  res.json(trace);
});

app.get('/api/scores', (req, res) => {
  const data = loadData();
  const scores = data.signals
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map(s => ({
      id: s.id,
      score: s.score,
      coverage: Math.round(s.coverage * 100),
      simulationTime: s.simulationTime,
      created_at: s.created_at
    }));
  res.json(scores);
});

app.get('/api/statistics', (req, res) => {
  const data = loadData();
  const stats = {
    totalTopologies: data.topologies.length,
    totalSignals: data.signals.length,
    averageScore: data.signals.length > 0 
      ? Math.round(data.signals.reduce((sum, s) => sum + s.score, 0) / data.signals.length)
      : 0,
    bestScore: data.signals.length > 0
      ? Math.max(...data.signals.map(s => s.score))
      : 0
  };
  res.json(stats);
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: generateHighPrecisionTimestamp(),
    uptime: process.uptime()
  });
});

app.listen(PORT, () => {
  console.log(`🍄 真菌菌丝电信号模拟器服务器运行在 http://localhost:${PORT}`);
  console.log(`📊 健康检查: http://localhost:${PORT}/api/health`);
  console.log(`📖 API文档: http://localhost:${PORT}/api/`);
});
