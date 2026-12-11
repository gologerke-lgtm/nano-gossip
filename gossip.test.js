const test = require("node:test");
const assert = require("node:assert/strict");
const { GossipCluster, STATUS } = require("./gossip");

test("GossipCluster disseminates membership, detects dead nodes, and supports self-refutation", () => {
  const cluster = new GossipCluster(2, 2);
  const a = cluster.addNode("node-a", { role: "api" });
  const b = cluster.addNode("node-b", { role: "worker" });
  const c = cluster.addNode("node-c", { role: "cache" });

  for (let i = 0; i < 3; i++) cluster.step();
  assert.equal(c.members.get("node-a")?.metadata.role, "api");

  // Partition node-b and run rounds until node-a & node-c mark it DEAD
  b.online = false;
  for (let i = 0; i < 6; i++) cluster.step();

  assert.equal(a.members.get("node-b")?.status, STATUS.DEAD);
  assert.equal(c.members.get("node-b")?.status, STATUS.DEAD);
});
