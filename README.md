# 16-bit processor · Pipeline timing lab

A six-instruction program takes **11 cycles with forwarding** and **16 without it** in this teaching model. Both runs end with the same register values and memory. Step through the trace to see why one stall survives.

![Pipeline with forwarding enabled. The subtract instruction stalls at decode in cycle seven while its operand is in flight.](trace.svg)

**F** Fetch · **D** Decode · **X** Execute · **M** Memory · **W** Writeback · **!** Decode stalled

## Explore the trace

Download the repository and open [index.html](index.html) locally. It runs offline with no build step. Drag the clock slider or step forward and back. Toggle **Forward results** to compare the timing.

1. At cycle 5, `ADD` uses two forwarded values. Adding 2 to `0xFFFF` wraps to `0x0001`.
2. At cycle 7, `ST` writes that result to memory. `SUB` needs R4, but `LD` is still in execute. Decode waits for one cycle.
3. At cycle 11, `SUB` writes `0xFFFF` to R5. Disable forwarding and follow the same write to cycle 16.

## Design context

In my original 16-bit processor project, I compared single-cycle and pipelined designs by tracing register and memory writes in simulation waveforms. This independent JavaScript model isolates one question from that work. How much waiting can a bypass path eliminate while preserving the final state?

The [simulator](lab.js) runs each program sequentially for a reference result and in a five-stage, in-order pipeline for a timing trace. It uses eight writable registers, 16 words of data memory and 16-bit wraparound arithmetic. Addresses index words directly.

| Instruction | Meaning |
| --- | --- |
| `LI rd, value` | Write the low 16 bits of a literal to a register |
| `ADD / SUB / XOR rd, ra, rb` | Combine two registers and write to rd |
| `ST [address], rs` | Copy a register to data memory |
| `LD rd, [address]` | Read a word from data memory |

Writeback precedes decode reads within each cycle. A stall holds fetch and decode while older instructions continue. Forwarding routes the newest available operand to execute, including store data. A dependent instruction must still wait for the preceding load to finish memory access. The model assumes separate instruction and data paths, fixed memory latency and no branches.

## Check the model

Run the checks with Node.js, using only its built-in modules.

```sh
node test.js
```

The [tests](test.js) compare final registers and all memory words across **1,000 deterministic programs in each forwarding mode**. Directed cases check wraparound, repeated writes, store timing, a load dependency, incorrect operands and the exact README diagram. Both execution paths share arithmetic and parsing. These checks cover the teaching model only. Hardware timing and FPGA performance require separate measurements.
