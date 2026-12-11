# NanoGossip — Zero-Dependency Node.js SWIM Gossip & Failure Detection Engine

An epidemic gossip membership and failure detection protocol in pure Node.js featuring incarnation-numbered state digests, bidirectional anti-entropy exchange, self-refutation, and `ALIVE` -> `SUSPECT` -> `DEAD` lifecycle transitions.

## Architecture & Modules
- **Gossip Protocol & Cluster (`gossip.js`)**: `GossipNode` incarnation-aware state merger and `GossipCluster` fanout round scheduler with suspicion timeout escalation.
- **Automated Regression Suite (`gossip.test.js`)**: `node:test` verification covering epidemic metadata propagation and decentralized failure detection after node crashes.
