'use strict';

// A deliberately small teaching ISA. Operands are register indexes unless
// the operation takes a literal or a fixed memory address.
const Trace16 = (() => {
  const word = n => n & 0xffff;
  const hex = n => word(n).toString(16).toUpperCase().padStart(4, '0');
  const sample = [
    ['LI', 1, 65535],
    ['LI', 2, 2],
    ['ADD', 3, 1, 2],
    ['ST', 0, 3],
    ['LD', 4, 0],
    ['SUB', 5, 4, 2]
  ];

  function instruction([op, a, b, c], id) {
    const register = n => Number.isInteger(n) && n >= 0 && n < 8;
    const address = n => Number.isInteger(n) && n >= 0 && n < 16;
    const alu = ['ADD', 'SUB', 'XOR'].includes(op);
    const src = alu ? [b, c] : op === 'ST' ? [b] : [];
    const dest = op === 'ST' ? null : a;
    const addr = op === 'ST' ? a : op === 'LD' ? b : null;
    if ((!alu && !['ST', 'LD', 'LI'].includes(op)) || !src.every(register) ||
        (op !== 'ST' && !register(dest)) || (['LD', 'ST'].includes(op) && !address(addr)) ||
        (op === 'LI' && !Number.isSafeInteger(b))) throw new Error('Bad instruction ' + id);
    const label = op === 'LI' ? 'LI R' + a + ', 0x' + hex(b) :
                  op === 'ST' ? 'ST [' + a + '], R' + b :
                  op === 'LD' ? 'LD R' + a + ', [' + b + ']' :
                  op + ' R' + a + ', R' + b + ', R' + c;
    return { id, op, src, dest, addr, literal: b, label };
  }

  function execute(i, [x, y]) {
    if (i.op === 'ADD') return word(x + y);
    if (i.op === 'SUB') return word(x - y);
    if (i.op === 'XOR') return word(x ^ y);
    if (i.op === 'LI') return word(i.literal);
    return x;  // ST payload, or undefined until LD reaches memory
  }

  function state() {
    return { regs: Array(8).fill(0), mem: Array(16).fill(0) };
  }

  function sequential(program) {
    const { regs, mem } = state();
    for (const i of program.map(instruction)) {
      const value = execute(i, i.src.map(r => regs[r]));
      if (i.op === 'ST') mem[i.addr] = value;
      else regs[i.dest] = i.op === 'LD' ? mem[i.addr] : value;
    }
    return { regs, mem };
  }

  function simulate(program = sample, forwarding = true) {
    const ops = program.map(instruction);
    const { regs, mem } = state();
    const cycles = [];
    let [f, d, x, m, w] = [ops[0], null, null, null, null];
    let next = 1;
    while (f || d || x || m || w) {
      const notes = [];
      // First half of the clock: retire a register result before decode reads.
      if (w && w.dest !== null) {
        regs[w.dest] = w.value;
        notes.push('R' + w.dest + ' receives 0x' + hex(w.value));
      }
      // The memory stage can forward an ALU result from the previous cycle.
      // A load only produces its result at the end of this stage.
      if (x) {
        const args = x.src.map((r, index) => {
          // The younger matching writer takes priority if both target r.
          const producer = forwarding && [m, w].find(i => i && i.dest === r);
          if (!producer) return x.operands[index];
          if (producer === m && m.op === 'LD') throw new Error('Load hazard');
          notes.push('Forward R' + r + ' to ' + x.op);
          return producer.value;
        });
        x.value = execute(x, args);
      }
      if (m && m.op === 'ST') {
        mem[m.addr] = m.value;
        notes.push('Store 0x' + hex(m.value) + ' at [' + m.addr + ']');
      }
      if (m && m.op === 'LD') {
        m.value = mem[m.addr];
        notes.push('Read 0x' + hex(m.value) + ' from [' + m.addr + ']');
      }
      const hazard = [x, m].find(i => i && d && d.src.includes(i.dest) &&
        (!forwarding || (i === x && i.op === 'LD')));
      if (hazard) notes.push(d.op + ' waits for R' + hazard.dest);
      else if (d) d.operands = d.src.map(r => regs[r]);
      const row = ops.map(() => '');
      [f, d, x, m, w].forEach((i, s) => {
        if (i) row[i.id] = hazard && s === 1 ? '!' : 'FDXMW'[s];
      });
      cycles.push({ row, notes, stall: Boolean(hazard), regs: regs.slice(), mem: mem.slice() });
      [f, d, x, m, w] = hazard ? [f, d, null, x, m] : [ops[next++], f, d, x, m];
    }
    return { labels: ops.map(i => i.label), cycles, regs, mem };
  }

  function diagram(trace, selected = -1) {
    const colors = { F: '#24394f', D: '#335571', X: '#57dfc9', M: '#8eafff', W: '#c5d2e2', '!': '#ffb06d' };
    const { labels, cycles } = trace;
    const width = 228 + 54 * cycles.length;
    const height = 90 + 39 * labels.length;
    const stalls = cycles.filter(c => c.stall).length;
    const label = (x, y, text, color = '#a5bbd1', size = 15, align = 'start') =>
      `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${align}">${text}</text>`;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Trace with ${cycles.length} cycles and ${stalls} stalls"><rect width="100%" height="100%" rx="14" fill="#0b1826"/><g font-family="ui-monospace,Consolas,monospace">`;
    svg += label(22, 33, 'INSTRUCTION', '#9db4ca', 14);
    labels.forEach((name, j) => { svg += label(22, 70 + j * 39, name, '#e5eff9', 16); });
    cycles.forEach(({ row }, n) => {
      const x = 233 + 54 * n;
      if (n === selected) svg += `<rect x="${x - 26}" y="12" width="52" height="${height - 56}" rx="5" fill="#374352"/>`;
      svg += label(x, 33, n + 1, n === selected ? '#ffffff' : '#9db4ca', 14, 'middle');
      row.forEach((s, j) => {
        const y = 49 + j * 39;
        if (!s) {
          svg += `<circle cx="${x}" cy="${y+15}" r="1.6" fill="#364659"/>`;
          return;
        }
        svg += `<rect x="${x-23}" y="${y}" width="46" height="30" rx="5" fill="${colors[s]}"/>`;
        svg += label(x, y+21, s, 'FD'.includes(s) ? '#ffffff' : '#0b1826', 17, 'middle');
      });
    });
    svg += label(22, height-17, 'CLOCK TRACE', '#9db4ca', 14);
    svg += label(width-22, height-17, cycles.length + ' cycles · ' + stalls + (stalls === 1 ? ' stall' : ' stalls'), '#57dfc9', 15, 'end');
    return svg + '</g></svg>';
  }

  return { sample, hex, sequential, simulate, diagram };
})();

if (typeof module !== 'undefined') module.exports = Trace16;
