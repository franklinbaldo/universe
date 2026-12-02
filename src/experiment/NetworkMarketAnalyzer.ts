import type {
  CommunicationGraphEdge,
  CommunicationHubStat,
  ISnapshotPayload,
  NetworkMarketReport,
  OrganMarketFlowRow,
  SpatialNetworkNode,
  TapeTopology,
} from '../contracts/scientificContracts';

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? 0.5 * (s[mid - 1] + s[mid]) : s[mid];
}

/**
 * Reconstructs the emergent Inter-Animal Communication Network and aggregates
 * Internal Organ Information Market flows from any live or checkpointed snapshot.
 */
export function analyzeNetworkAndMarket(
  payload: ISnapshotPayload,
  sourceLabel = `Live Universe T${payload.tick}`
): NetworkMarketReport {
  const living = payload.animals.filter((a) => a.alive);
  const animalMap = new Map(living.map((a) => [a.id, a]));

  // 1. Deduplicate undirected communication edges & events across animal logs
  const seenEventKeys = new Set<string>();
  const edgeAcc = new Map<
    string,
    {
      a: number;
      b: number;
      contactCount: number;
      broadcastCount: number;
      events: number;
      totalBits: number;
      semDistSum: number;
      lastTick: number;
    }
  >();

  let totalCommEvents = 0;
  let totalBitsExchanged = 0;
  let totalSemDistSum = 0;

  for (let i = 0; i < living.length; i++) {
    const animal = living[i];
    for (let j = 0; j < animal.recentCommunications.length; j++) {
      const ev = animal.recentCommunications[j];
      const lo = Math.min(ev.fromAnimalId, ev.toAnimalId);
      const hi = Math.max(ev.fromAnimalId, ev.toAnimalId);
      if (lo === hi) continue;

      const dedupKey = `${ev.tick}|${lo}|${hi}|${ev.channel}|${ev.bitsExchanged}`;
      if (seenEventKeys.has(dedupKey)) continue;
      seenEventKeys.add(dedupKey);

      totalCommEvents += 1;
      totalBitsExchanged += ev.bitsExchanged;
      totalSemDistSum += ev.semanticDistance;

      const edgeKey = `${lo}-${hi}`;
      let rec = edgeAcc.get(edgeKey);
      if (!rec) {
        rec = {
          a: lo,
          b: hi,
          contactCount: 0,
          broadcastCount: 0,
          events: 0,
          totalBits: 0,
          semDistSum: 0,
          lastTick: ev.tick,
        };
        edgeAcc.set(edgeKey, rec);
      }
      rec.events += 1;
      rec.totalBits += ev.bitsExchanged;
      rec.semDistSum += ev.semanticDistance;
      if (ev.tick > rec.lastTick) rec.lastTick = ev.tick;
      if (ev.channel === 'collision-contact') rec.contactCount += 1;
      else rec.broadcastCount += 1;
    }
  }

  const allEdges: CommunicationGraphEdge[] = [];
  const adjacency = new Map<number, Set<number>>();
  const nodeBits = new Map<number, number>();
  const nodeEvents = new Map<number, number>();

  for (const a of living) {
    adjacency.set(a.id, new Set<number>());
  }

  let contactEdgeCount = 0;
  let broadcastEdgeCount = 0;

  for (const rec of edgeAcc.values()) {
    const channel: 'collision-contact' | 'spatial-broadcast' =
      rec.contactCount >= rec.broadcastCount ? 'collision-contact' : 'spatial-broadcast';
    if (channel === 'collision-contact') contactEdgeCount += 1;
    else broadcastEdgeCount += 1;

    allEdges.push({
      fromAnimalId: rec.a,
      toAnimalId: rec.b,
      channel,
      events: rec.events,
      totalBits: rec.totalBits,
      meanSemanticDistance: rec.events > 0 ? rec.semDistSum / rec.events : 0,
      lastTick: rec.lastTick,
    });

    if (!adjacency.has(rec.a)) adjacency.set(rec.a, new Set());
    if (!adjacency.has(rec.b)) adjacency.set(rec.b, new Set());
    adjacency.get(rec.a)!.add(rec.b);
    adjacency.get(rec.b)!.add(rec.a);

    nodeBits.set(rec.a, (nodeBits.get(rec.a) ?? 0) + rec.totalBits);
    nodeBits.set(rec.b, (nodeBits.get(rec.b) ?? 0) + rec.totalBits);
    nodeEvents.set(rec.a, (nodeEvents.get(rec.a) ?? 0) + rec.events);
    nodeEvents.set(rec.b, (nodeEvents.get(rec.b) ?? 0) + rec.events);
  }

  // Sort edges by totalBits descending for rendering priority
  allEdges.sort((a, b) => b.totalBits - a.totalBits || b.events - a.events);

  // Graph topological invariants
  const n = living.length;
  const edgeCount = allEdges.length;
  const maxPossibleEdges = n > 1 ? (n * (n - 1)) / 2 : 0;
  const graphDensity = maxPossibleEdges > 0 ? edgeCount / maxPossibleEdges : 0;

  let activeCommunicators = 0;
  let degreeSum = 0;
  let maxDegree = 0;
  for (const a of living) {
    const deg = adjacency.get(a.id)?.size ?? 0;
    if (deg > 0) activeCommunicators += 1;
    degreeSum += deg;
    if (deg > maxDegree) maxDegree = deg;
  }
  const meanDegree = n > 0 ? degreeSum / n : 0;

  // Connected components among living animals
  const visited = new Set<number>();
  let connectedComponentCount = 0;
  let largestComponentSize = 0;

  for (const a of living) {
    if (visited.has(a.id)) continue;
    connectedComponentCount += 1;
    let compSize = 0;
    const queue = [a.id];
    visited.add(a.id);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      compSize += 1;
      const nbrs = adjacency.get(cur);
      if (nbrs) {
        for (const nb of nbrs) {
          if (animalMap.has(nb) && !visited.has(nb)) {
            visited.add(nb);
            queue.push(nb);
          }
        }
      }
    }
    if (compSize > largestComponentSize) largestComponentSize = compSize;
  }

  // Average local clustering coefficient across nodes with degree >= 2
  let clusterSum = 0;
  let clusterEligible = 0;
  for (const a of living) {
    const nbrs = Array.from(adjacency.get(a.id) ?? []).filter((id) => animalMap.has(id));
    const k = nbrs.length;
    if (k < 2) continue;
    clusterEligible += 1;
    let triangles = 0;
    for (let i = 0; i < k; i++) {
      const setI = adjacency.get(nbrs[i]);
      if (!setI) continue;
      for (let j = i + 1; j < k; j++) {
        if (setI.has(nbrs[j])) triangles += 1;
      }
    }
    clusterSum += (2 * triangles) / (k * (k - 1));
  }
  const clusteringCoefficient = clusterEligible > 0 ? clusterSum / clusterEligible : 0;

  // Top information hubs
  const topHubs: CommunicationHubStat[] = living
    .map((a) => ({
      animalId: a.id,
      degree: adjacency.get(a.id)?.size ?? 0,
      totalBits: nodeBits.get(a.id) ?? 0,
      events: nodeEvents.get(a.id) ?? 0,
      topology: (a.machines[0]?.tape.topology ?? 'linear') as TapeTopology,
      predictiveQuality: a.predictiveQuality,
      energySEU: a.energy,
    }))
    .sort((a, b) => b.degree - a.degree || b.totalBits - a.totalBits || b.predictiveQuality - a.predictiveQuality)
    .slice(0, 12);

  const spatialNodes: SpatialNetworkNode[] = living.slice(0, 260).map((a) => ({
    animalId: a.id,
    x: a.position.x,
    z: a.position.z,
    degree: adjacency.get(a.id)?.size ?? 0,
    totalBits: nodeBits.get(a.id) ?? 0,
    topology: (a.machines[0]?.tape.topology ?? 'linear') as TapeTopology,
    predictiveQuality: a.predictiveQuality,
  }));

  // 2. Internal Organ Information Market Aggregation
  const flowAcc = new Map<
    string,
    {
      sellerOrganId: string;
      buyerOrganId: string;
      tradeCount: number;
      totalBits: number;
      totalSEU: number;
    }
  >();

  let totalMarketTrades = 0;
  let totalMarketBits = 0;
  let totalMarketVolumeSEU = 0;
  const clearingPrices: number[] = [];

  for (let i = 0; i < living.length; i++) {
    const a = living[i];
    if (Number.isFinite(a.marketClearingPriceSEU) && a.marketClearingPriceSEU > 0) {
      clearingPrices.push(a.marketClearingPriceSEU);
    }
    for (let j = 0; j < a.recentMarketTrades.length; j++) {
      const tr = a.recentMarketTrades[j];
      totalMarketTrades += 1;
      totalMarketBits += tr.informationGainBits;
      totalMarketVolumeSEU += tr.priceSEU;

      // Normalize animal-prefixed machine IDs (e.g., "a12-m1" -> "M1") so flows aggregate cleanly across population
      const normSeller = tr.sellerOrganId.replace(/^a\d+-/, '').toUpperCase();
      const normBuyer = tr.buyerOrganId.replace(/^a\d+-/, '').toUpperCase();
      const key = `${normSeller}->${normBuyer}`;
      let f = flowAcc.get(key);
      if (!f) {
        f = {
          sellerOrganId: normSeller,
          buyerOrganId: normBuyer,
          tradeCount: 0,
          totalBits: 0,
          totalSEU: 0,
        };
        flowAcc.set(key, f);
      }
      f.tradeCount += 1;
      f.totalBits += tr.informationGainBits;
      f.totalSEU += tr.priceSEU;
    }
  }

  const organFlows: OrganMarketFlowRow[] = Array.from(flowAcc.values())
    .map((f) => ({
      sellerOrganId: f.sellerOrganId,
      buyerOrganId: f.buyerOrganId,
      tradeCount: f.tradeCount,
      totalBits: f.totalBits,
      totalSEU: f.totalSEU,
      meanClearingPriceSEU: f.totalBits > 1e-9 ? f.totalSEU / f.totalBits : 0,
    }))
    .sort((a, b) => b.totalSEU - a.totalSEU || b.totalBits - a.totalBits);

  const vwapClearingPriceSEU =
    totalMarketBits > 1e-9
      ? totalMarketVolumeSEU / totalMarketBits
      : clearingPrices.length > 0
        ? clearingPrices.reduce((s, p) => s + p, 0) / clearingPrices.length
        : 0;

  return {
    provenance: 'provisional-phase8',
    generatedAtIso: new Date().toISOString(),
    sourceLabel,
    universeId: payload.config.id,
    universeName: payload.config.name,
    tick: payload.tick,
    chamberWidth: payload.config.dimensions.width,
    chamberDepth: payload.config.dimensions.depth,
    livingAnimals: n,
    activeCommunicators,
    edgeCount,
    contactEdgeCount,
    broadcastEdgeCount,
    totalCommEvents,
    totalBitsExchanged,
    meanSemanticDistance: totalCommEvents > 0 ? totalSemDistSum / totalCommEvents : 0,
    graphDensity,
    meanDegree,
    maxDegree,
    connectedComponentCount,
    largestComponentSize,
    clusteringCoefficient,
    topHubs,
    spatialNodes,
    edges: allEdges.slice(0, 400),
    totalMarketTrades,
    totalMarketBits,
    totalMarketVolumeSEU,
    vwapClearingPriceSEU,
    minClearingPriceSEU: clearingPrices.length > 0 ? Math.min(...clearingPrices) : 0,
    medianClearingPriceSEU: median(clearingPrices),
    maxClearingPriceSEU: clearingPrices.length > 0 ? Math.max(...clearingPrices) : 0,
    organFlows,
  };
}

export function exportCommunicationEdgesCsv(report: NetworkMarketReport): string {
  const header = 'from_animal_id,to_animal_id,channel,events,total_bits,mean_semantic_distance,last_tick';
  const rows = report.edges.map((e) =>
    [
      e.fromAnimalId,
      e.toAnimalId,
      e.channel,
      e.events,
      e.totalBits,
      e.meanSemanticDistance.toFixed(6),
      e.lastTick,
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function exportNetworkMarketMarkdown(report: NetworkMarketReport): string {
  const lines: string[] = [
    `# Communication Network & Information Market Report`,
    ``,
    `- **Universe**: ${report.universeName} (\`${report.universeId}\`)`,
    `- **Source**: ${report.sourceLabel} (Tick \`${report.tick}\`)`,
    `- **Provenance**: \`${report.provenance}\``,
    ``,
    `## Inter-Animal Communication Network`,
    ``,
    `- **Living Agents**: ${report.livingAnimals} (${report.activeCommunicators} active communicators)`,
    `- **Edges**: ${report.edgeCount} (Contact: ${report.contactEdgeCount}, Broadcast: ${report.broadcastEdgeCount})`,
    `- **Density**: ${(report.graphDensity * 100).toFixed(2)}% · **Mean Degree**: ${report.meanDegree.toFixed(2)} (Max: ${report.maxDegree})`,
    `- **Connected Components**: ${report.connectedComponentCount} (Largest cluster: ${report.largestComponentSize}) · **Clustering**: ${report.clusteringCoefficient.toFixed(4)}`,
    `- **Total Volume**: ${report.totalBitsExchanged.toLocaleString()} bits across ${report.totalCommEvents} events (Mean semantic distance: ${report.meanSemanticDistance.toFixed(4)})`,
    ``,
    `## Internal Organ Information Market`,
    ``,
    `- **Total Recorded Trades**: ${report.totalMarketTrades} (${report.totalMarketBits.toFixed(2)} bits, ${report.totalMarketVolumeSEU.toFixed(4)} SEU)`,
    `- **Clearing Price (SEU/bit)**: VWAP ${report.vwapClearingPriceSEU.toFixed(4)} · Median ${report.medianClearingPriceSEU.toFixed(4)} (Range ${report.minClearingPriceSEU.toFixed(4)} – ${report.maxClearingPriceSEU.toFixed(4)})`,
    ``,
    `| Seller Organ | Buyer Organ | Trades | Total Bits | Total SEU | Mean Price (SEU/b) |`,
    `| --- | --- | ---: | ---: | ---: | ---: |`,
    ...report.organFlows.map(
      (f) =>
        `| ${f.sellerOrganId} | ${f.buyerOrganId} | ${f.tradeCount} | ${f.totalBits.toFixed(3)} | ${f.totalSEU.toFixed(4)} | ${f.meanClearingPriceSEU.toFixed(4)} |`
    ),
  ];
  return lines.join('\n');
}
