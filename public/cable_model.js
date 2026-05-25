class CableEquationModel {
  constructor() {
    this.nodes = [];
    this.segments = [];
    this.solver = new NetworkSolver();
  }

  addNode(x, y, diameter = 2) {
    const node = new CableNode(x, y, diameter);
    node.id = this.nodes.length;
    this.nodes.push(node);
    return node;
  }

  addSegment(node1, node2, specificResistance = 100) {
    const segment = new CableSegment(node1, node2, specificResistance);
    segment.id = this.segments.length;
    this.segments.push(segment);
    node1.segments.push(segment);
    node2.segments.push(segment);
    return segment;
  }

  stimulateNode(nodeId, current, duration = 0.1) {
    if (nodeId >= 0 && nodeId < this.nodes.length) {
      this.nodes[nodeId].injectCurrent(current, duration);
    }
  }

  update(dt) {
    for (const node of this.nodes) {
      node.updateCurrents(dt);
    }
    this.solver.solve(this.nodes, this.segments, dt);
    for (const segment of this.segments) {
      segment.updateState(dt);
    }
  }

  getNodeVoltage(nodeId) {
    if (nodeId >= 0 && nodeId < this.nodes.length) {
      return this.nodes[nodeId].voltage;
    }
    return -70;
  }

  getSegmentCurrent(segmentId) {
    if (segmentId >= 0 && segmentId < this.segments.length) {
      return this.segments[segmentId].current;
    }
    return 0;
  }

  reset() {
    for (const node of this.nodes) {
      node.reset();
    }
    for (const segment of this.segments) {
      segment.reset();
    }
  }
}

class CableNode {
  constructor(x, y, diameter = 2) {
    this.id = -1;
    this.x = x;
    this.y = y;
    this.diameter = diameter;
    this.voltage = -70;
    this.restingPotential = -70;
    this.threshold = -55;
    this.refractory = 0;
    this.activated = false;
    this.activationTime = -1;
    this.segments = [];
    this.capacitance = this.calculateCapacitance();
    this.injectedCurrent = 0;
    this.currentDuration = 0;
    this.leakConductance = 1e-3;
  }

  calculateCapacitance() {
    const area = Math.PI * this.diameter * this.diameter / 4;
    return area * 1e-6;
  }

  injectCurrent(current, duration) {
    this.injectedCurrent = current;
    this.currentDuration = duration;
    if (this.refractory <= 0 && current > 0) {
      const newVoltage = this.voltage + current / this.capacitance * 0.01;
      if (newVoltage >= this.threshold && !this.activated) {
        this.activated = true;
        this.refractory = 0.5;
      }
    }
  }

  updateCurrents(dt) {
    if (this.currentDuration > 0) {
      this.currentDuration -= dt;
      if (this.currentDuration <= 0) {
        this.injectedCurrent = 0;
      }
    }
    if (this.refractory > 0) {
      this.refractory -= dt;
    }
    if (this.injectedCurrent <= 0 && Math.abs(this.voltage - this.restingPotential) < 0.1) {
      this.voltage = this.restingPotential;
    }
  }

  reset() {
    this.voltage = this.restingPotential;
    this.refractory = 0;
    this.activated = false;
    this.activationTime = -1;
    this.injectedCurrent = 0;
    this.currentDuration = 0;
  }

  getSurfaceArea() {
    return Math.PI * this.diameter * this.diameter / 4;
  }
}

class CableSegment {
  constructor(node1, node2, specificResistance = 100) {
    this.id = -1;
    this.node1 = node1;
    this.node2 = node2;
    this.specificResistance = specificResistance;
    this.length = Math.hypot(node2.x - node1.x, node2.y - node1.y);
    this.current = 0;
    this.signalIntensity = 0;
    this.impedance = this.calculateImpedance();
    this.timeConstant = this.calculateTimeConstant();
    this.boundaryConditions = { node1: 1, node2: 1 };
    this.transmissionCoefficient = 1;
    this.reflectionCoefficient = 0;
    this.branchAngle = this.calculateBranchAngle();
    this.impedanceMatching = this.calculateImpedanceMatching();
  }

  calculateImpedance() {
    const avgDiameter = (this.node1.diameter + this.node2.diameter) / 2;
    const crossSection = Math.PI * (avgDiameter / 2) ** 2;
    return (this.specificResistance * this.length) / crossSection;
  }

  calculateTimeConstant() {
    const avgDiameter = (this.node1.diameter + this.node2.diameter) / 2;
    const rm = 10000;
    const cm = 1e-6;
    return rm * cm;
  }

  calculateBranchAngle() {
    const connectedSegments1 = this.node1.segments.filter(s => s !== this);
    const connectedSegments2 = this.node2.segments.filter(s => s !== this);
    let totalAngle = 0;
    let count = 0;
    for (const other of connectedSegments1) {
      const angle1 = this.getDirectionAngle();
      const angle2 = other.getDirectionAngle();
      totalAngle += Math.abs(angle1 - angle2);
      count++;
    }
    for (const other of connectedSegments2) {
      const angle1 = this.getDirectionAngle(true);
      const angle2 = other.getDirectionAngle();
      totalAngle += Math.abs(angle1 - angle2);
      count++;
    }
    return count > 0 ? totalAngle / count : 0;
  }

  getDirectionAngle(reversed = false) {
    const dx = reversed ? this.node1.x - this.node2.x : this.node2.x - this.node1.x;
    const dy = reversed ? this.node1.y - this.node2.y : this.node2.y - this.node1.y;
    return Math.atan2(dy, dx);
  }

  calculateImpedanceMatching() {
    const angleFactor = Math.cos(Math.min(this.branchAngle, Math.PI / 2));
    const diameterRatio = Math.min(this.node1.diameter, this.node2.diameter) / 
                          Math.max(this.node1.diameter, this.node2.diameter);
    const matchQuality = 0.5 + 0.5 * angleFactor * diameterRatio;
    this.transmissionCoefficient = matchQuality;
    this.reflectionCoefficient = 1 - matchQuality;
    return matchQuality;
  }

  updateDynamicImpedance(neighborImpedances) {
    if (neighborImpedances && neighborImpedances.length > 0) {
      const totalNeighborImpedance = neighborImpedances.reduce((a, b) => a + b, 0);
      const impedanceRatio = totalNeighborImpedance / Math.max(this.impedance, 1e-10);
      const theoreticalTC = 2 * impedanceRatio / (1 + impedanceRatio);
      const angleFactor = Math.cos(Math.min(this.branchAngle, Math.PI / 2));
      this.transmissionCoefficient = Math.min(1, theoreticalTC * (0.7 + 0.3 * angleFactor));
      this.reflectionCoefficient = 1 - this.transmissionCoefficient;
    }
    this.impedanceMatching = this.transmissionCoefficient;
  }

  updateState(dt) {
    if (Math.abs(this.current) < 1e-10) {
      this.signalIntensity *= Math.exp(-dt * 2);
    } else {
      this.signalIntensity = Math.min(1, this.signalIntensity + Math.abs(this.current) * dt);
    }
  }

  reset() {
    this.current = 0;
    this.signalIntensity = 0;
  }

  getOtherNode(node) {
    return node === this.node1 ? this.node2 : this.node1;
  }
}

class NetworkSolver {
  constructor() {
    this.voltageVector = [];
    this.conductanceMatrix = [];
    this.currentVector = [];
  }

  solve(nodes, segments, dt) {
    const n = nodes.length;
    if (n === 0) return;

    const G = this.buildConductanceMatrix(nodes, segments, dt);
    const I = this.buildCurrentVector(nodes, segments, dt);
    
    const V = this.solveLinearSystem(G, I);
    
    for (let i = 0; i < n; i++) {
      if (nodes[i].refractory <= 0) {
        const dV = V[i] - nodes[i].voltage;
        const smoothFactor = 0.1;
        nodes[i].voltage += dV * smoothFactor;
        
        if (nodes[i].voltage >= nodes[i].threshold && !nodes[i].activated) {
          nodes[i].activated = true;
          nodes[i].activationTime = Date.now() / 1000;
          nodes[i].refractory = 0.5;
        }
      }
    }
    
    this.calculateSegmentCurrents(nodes, segments, dt);
    this.applyImpedanceMatching(nodes, segments);
  }

  buildConductanceMatrix(nodes, segments, dt) {
    const n = nodes.length;
    const G = Array(n).fill(null).map(() => Array(n).fill(0));
    
    for (let i = 0; i < n; i++) {
      const node = nodes[i];
      G[i][i] = node.capacitance / dt + node.leakConductance;
    }
    
    for (const segment of segments) {
      const i = segment.node1.id;
      const j = segment.node2.id;
      const g = 1 / Math.max(segment.impedance, 1e-10);
      G[i][i] += g;
      G[j][j] += g;
      G[i][j] -= g;
      G[j][i] -= g;
    }
    
    return G;
  }

  buildCurrentVector(nodes, segments, dt) {
    const n = nodes.length;
    const I = Array(n).fill(0);
    
    for (let i = 0; i < n; i++) {
      const node = nodes[i];
      I[i] = node.injectedCurrent + node.capacitance / dt * node.voltage + 
             node.leakConductance * node.restingPotential;
    }
    
    return I;
  }

  solveLinearSystem(G, I) {
    const n = G.length;
    const V = [...I];
    const A = G.map(row => [...row]);
    
    for (let i = 0; i < n; i++) {
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) {
          maxRow = k;
        }
      }
      if (maxRow !== i) {
        [A[i], A[maxRow]] = [A[maxRow], A[i]];
        [V[i], V[maxRow]] = [V[maxRow], V[i]];
      }
      
      const pivot = A[i][i];
      if (Math.abs(pivot) < 1e-10) continue;
      
      for (let j = i + 1; j < n; j++) {
        const factor = A[j][i] / pivot;
        for (let k = i; k < n; k++) {
          A[j][k] -= factor * A[i][k];
        }
        V[j] -= factor * V[i];
      }
    }
    
    for (let i = n - 1; i >= 0; i--) {
      let sum = 0;
      for (let j = i + 1; j < n; j++) {
        sum += A[i][j] * V[j];
      }
      if (Math.abs(A[i][i]) > 1e-10) {
        V[i] = (V[i] - sum) / A[i][i];
      }
    }
    
    return V;
  }

  calculateSegmentCurrents(nodes, segments, dt) {
    for (const segment of segments) {
      const v1 = segment.node1.voltage;
      const v2 = segment.node2.voltage;
      segment.current = (v1 - v2) / Math.max(segment.impedance, 1e-10);
    }
  }

  applyImpedanceMatching(nodes, segments) {
    for (const node of nodes) {
      if (node.segments.length <= 1) continue;
      
      const neighborImpedances = [];
      for (const seg of node.segments) {
        neighborImpedances.push(seg.impedance);
      }
      
      for (const seg of node.segments) {
        seg.updateDynamicImpedance(neighborImpedances.filter(z => z !== seg.impedance));
      }
    }
  }
}

class DynamicImpedanceController {
  constructor() {
    this.adaptationRate = 0.1;
    this.minimumMatching = 0.3;
    this.maximumMatching = 1.0;
  }

  adaptToBranchAngle(segment, targetAngle) {
    const currentAngle = segment.branchAngle;
    const angleError = targetAngle - currentAngle;
    const adaptationFactor = 1 + this.adaptationRate * Math.sign(angleError) * Math.min(Math.abs(angleError), 0.5);
    
    segment.transmissionCoefficient = Math.max(
      this.minimumMatching,
      Math.min(this.maximumMatching, segment.transmissionCoefficient * adaptationFactor)
    );
    segment.reflectionCoefficient = 1 - segment.transmissionCoefficient;
    segment.impedanceMatching = segment.transmissionCoefficient;
  }

  optimizeBranchTransmission(segment) {
    const node = segment.node1;
    const siblings = node.segments.filter(s => s !== segment);
    
    if (siblings.length === 0) return;
    
    const totalImpedance = siblings.reduce((sum, s) => sum + s.impedance, 0);
    const loadImpedance = siblings.length > 0 ? totalImpedance / siblings.length : segment.impedance;
    
    const optimalTC = 2 * loadImpedance / (segment.impedance + loadImpedance);
    const angleBonus = 0.2 * Math.cos(Math.min(segment.branchAngle, Math.PI / 2));
    
    segment.transmissionCoefficient = Math.min(1, Math.max(0.1, optimalTC + angleBonus));
    segment.reflectionCoefficient = 1 - segment.transmissionCoefficient;
    segment.impedanceMatching = segment.transmissionCoefficient;
  }

  getTransmissionEfficiency(segment) {
    return segment.transmissionCoefficient * (1 - segment.reflectionCoefficient);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CableEquationModel,
    CableNode,
    CableSegment,
    NetworkSolver,
    DynamicImpedanceController
  };
}
