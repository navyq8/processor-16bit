'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sample, sequential, simulate, diagram } = require('./lab.js');

const trace = simulate(sample);
assert.equal(trace.cycles.length, 11);
assert.equal(trace.cycles[6].stall, true);
assert.equal(trace.cycles.filter(c => c.stall).length, 1);
assert.equal(simulate(sample, false).cycles.length, 16);
assert.deepEqual(trace.regs, [0, 65535, 2, 1, 1, 65535, 0, 0]);
assert.equal(trace.mem[0], 1);
assert.equal(trace.cycles[5].mem[0], 0);
assert.equal(trace.cycles[6].mem[0], 1);
assert.equal(trace.cycles[7].regs[4], 0);
assert.equal(trace.cycles[8].regs[4], 1);
assert.equal(simulate([]).cycles.length, 0);
assert.equal(simulate([['LI', 1, -1]]).cycles.length, 5);
assert.equal(simulate([['LI', 1, 5], ['LI', 1, 3], ['ADD', 2, 1, 1]]).regs[2], 6);
assert.equal(simulate([['LI', 1, 3], ['LD', 1, 0], ['ADD', 2, 1, 1]]).regs[2], 0);
assert.equal(simulate([['LI', 1, 0xff00], ['LI', 2, 0x0ff0], ['XOR', 0, 1, 2]]).regs[0], 0xf0f0);
assert.throws(() => simulate([['LD', 0, 16]]), /Bad instruction/);
assert.throws(() => simulate([['ADD', 3, 1, 8]]), /Bad instruction/);
assert.throws(() => simulate([['NOPE', 0, 0]]), /Bad instruction/);
assert.equal(fs.readFileSync(path.join(__dirname, 'trace.svg'), 'utf8').trim(), diagram(trace));

// Differential checks target pipeline ordering and data hazards. The two
// implementations share instruction parsing and ALU operations.
let seed = 0x16b17;
function draw(limit) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return Math.floor(seed / 4294967296 * limit);
}
function generate() {
  const op = ['LI', 'LI', 'ADD', 'SUB', 'XOR', 'ST', 'LD'][draw(7)];
  if (op === 'LI') return [op, draw(8), draw(65536)];
  if (op === 'ST') return [op, draw(16), draw(8)];
  if (op === 'LD') return [op, draw(8), draw(16)];
  return [op, draw(8), draw(8), draw(8)];
}
for (let i = 0; i < 1000; i++) {
  const program = Array.from({ length: 1 + draw(32) }, generate);
  const expected = sequential(program);
  for (const forwarding of [true, false]) {
    const { regs, mem, cycles } = simulate(program, forwarding);
    assert.deepEqual({ regs, mem }, expected);
    assert.equal(cycles.length, program.length + 4 + cycles.filter(c => c.stall).length);
  }
}
console.log('PASS | 1000 seeded programs × 2 modes | 11 vs 16 sample cycles');
