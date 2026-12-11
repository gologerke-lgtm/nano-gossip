const STATUS = {
  ALIVE: "ALIVE",
  SUSPECT: "SUSPECT",
  DEAD: "DEAD",
};

class GossipNode {
  constructor(id, metadata = {}) {
    this.id = id;
    this.online = true;
    this.incarnation = 1;
    this.members = new Map(); // nodeId -> { id, status, incarnation, metadata, updatedAt }
    this.members.set(id, {
      id,
      status: STATUS.ALIVE,
      incarnation: 1,
      metadata,
      updatedAt: 0,
    });
  }

  setMetadata(metadata, tick = 0) {
    this.incarnation += 1;
    const self = this.members.get(this.id);
    this.members.set(this.id, {
      ...self,
      status: STATUS.ALIVE,
      incarnation: this.incarnation,
      metadata: { ...self.metadata, ...metadata },
      updatedAt: tick,
    });
  }

  mergeDigest(remoteMembers, tick = 0) {
    if (!this.online) return;
    for (const [id, remote] of remoteMembers.entries()) {
      const local = this.members.get(id);

      // Self-refutation: if someone suspects us, bump incarnation and broadcast ALIVE
      if (id === this.id && remote.status === STATUS.SUSPECT && remote.incarnation >= this.incarnation) {
        this.incarnation = remote.incarnation + 1;
        this.members.set(this.id, {
          id: this.id,
          status: STATUS.ALIVE,
          incarnation: this.incarnation,
          metadata: local.metadata,
          updatedAt: tick,
        });
        continue;
      }

      if (!local) {
        this.members.set(id, { ...remote });
        continue;
      }

      const rank = { [STATUS.ALIVE]: 1, [STATUS.SUSPECT]: 2, [STATUS.DEAD]: 3 };
      const newerIncarnation = remote.incarnation > local.incarnation;
      const higherSeveritySameInc =
        remote.incarnation === local.incarnation && rank[remote.status] > rank[local.status];

      if (newerIncarnation || higherSeveritySameInc) {
        this.members.set(id, { ...remote, updatedAt: tick });
      }
    }
  }
}

class GossipCluster {
  constructor(fanout = 2, suspectTimeoutTicks = 2) {
    this.nodes = new Map();
    this.fanout = fanout;
    this.suspectTimeoutTicks = suspectTimeoutTicks;
    this.tickCount = 0;
  }

  addNode(id, metadata = {}) {
    const node = new GossipNode(id, metadata);
    // Seed with one existing alive peer if available
    const existing = Array.from(this.nodes.values()).find((n) => n.online);
    if (existing) {
      node.mergeDigest(existing.members, this.tickCount);
      existing.mergeDigest(node.members, this.tickCount);
    }
    this.nodes.set(id, node);
    return node;
  }

  step() {
    this.tickCount += 1;
    const allNodes = Array.from(this.nodes.values());

    for (const sender of allNodes) {
      if (!sender.online) continue;

      // Promote aged SUSPECT entries to DEAD
      for (const [id, entry] of sender.members.entries()) {
        if (entry.status === STATUS.SUSPECT && this.tickCount - entry.updatedAt >= this.suspectTimeoutTicks) {
          sender.members.set(id, { ...entry, status: STATUS.DEAD, updatedAt: this.tickCount });
        }
      }

      const candidates = allNodes.filter((n) => n.id !== sender.id);
      for (let i = 0; i < Math.min(this.fanout, candidates.length); i++) {
        const target = candidates[(this.tickCount + i + sender.id.charCodeAt(sender.id.length - 1)) % candidates.length];

        if (target.online) {
          // Bidirectional state exchange
          target.mergeDigest(sender.members, this.tickCount);
          sender.mergeDigest(target.members, this.tickCount);
        } else {
          const known = sender.members.get(target.id);
          if (known && known.status === STATUS.ALIVE) {
            sender.members.set(target.id, {
              ...known,
              status: STATUS.SUSPECT,
              updatedAt: this.tickCount,
            });
          }
        }
      }
    }
    return this.tickCount;
  }
}

if (require.main === module) {
  const cluster = new GossipCluster(2, 2);
  const n1 = cluster.addNode("edge-nbo-1", { region: "af-south" });
  const n2 = cluster.addNode("edge-nbo-2", { region: "af-south" });
  const n3 = cluster.addNode("edge-fra-1", { region: "eu-central" });
  const n4 = cluster.addNode("edge-iad-1", { region: "us-east" });

  n1.setMetadata({ load: 0.42 }, cluster.tickCount);
  for (let i = 0; i < 3; i++) cluster.step();

  // Crash edge-fra-1 and disseminate failure across cluster
  n3.online = false;
  for (let i = 0; i < 5; i++) cluster.step();

  console.log("Cluster Membership View from edge-iad-1 after crash dissemination:");
  console.table(Array.from(n4.members.values()));
}

module.exports = { GossipCluster, GossipNode, STATUS };
