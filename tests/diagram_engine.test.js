'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const engine = require('../public/dpg-diagram-engine');

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`PASS: ${name}`);
  passed++;
}

test('preFormatRichMarkup converts ```mermaid fences cleanly before HTML parsing', () => {
  const md = [
    'Intro text',
    '```mermaid',
    'flowchart TD',
    '    A([User Enters Data]) --> B[Form Submit Triggered]',
    '    B --> C{Validate Name >= 3 chars?}',
    '```',
    'Outro text'
  ].join('\n');

  const out = engine.preFormatRichMarkup(md);
  assert.ok(out.includes('class="dpg-mermaid-host"'), 'Must emit .dpg-mermaid-host container');
  assert.ok(out.includes(encodeURIComponent('flowchart TD')), 'Must encode flowchart definition safely');
});

test('parseCustomDiagramMarkup parses shapes, directional arrows, ports, colors, and action-token-id', () => {
  const markup = `
    <Rectangle id="r1" element-id="blk_knowledge" destination-block-id="blk_agent" action-token-id="dpgdt_abc_123" noa-count="1" inline-arrow-out-id="arr_k" arrow-type="orthogonal-down" bg="#fbd8bf" color="#0f172a">Knowledge</Rectangle>
    <Rectangle id="r2" element-id="blk_algorithms" destination-block-id="blk_agent" action-token-id="dpgdt_abc_123" noa-count="1" inline-arrow-out-id="arr_a" arrow-type="straight" bg="#bfe4ee">Algorithms</Rectangle>
    <Rectangle id="r3" element-id="blk_goals" destination-block-id="blk_agent" action-token-id="dpgdt_abc_123" noa-count="1" inline-arrow-out-id="arr_g" arrow-type="orthogonal-up" bg="#cee6b8">Goals</Rectangle>
    <Oval id="ov1" element-id="blk_agent" destination-block-id="blk_env" noa-count="5" top-arrow-in-id="arr_k" inline-arrow-in-id="arr_a" bottom-arrow-in-id="arr_g" bg="#93b9e6">Agent</Oval>
    <Hexagon id="hx1" element-id="blk_env" noa-count="2" bg="#cfc6e3">Environment</Hexagon>
    <ArrToDown id="ad1" element-id="blk_knowledge" destination-block-id="blk_agent" arrow-type="orthogonal-down" top-arrow-in-id="arr_k" />
    <Arrow id="ar1" element-id="blk_agent" destination-block-id="blk_env" arrow-type="straight">Actions</Arrow>
    <Arrow id="ar2" element-id="blk_env" destination-block-id="blk_agent" arrow-type="straight">Observations and Experiences</Arrow>
    <ArrToUp id="au1" element-id="blk_goals" destination-block-id="blk_agent" arrow-type="orthogonal-up" bottom-arrow-in-id="arr_g" />
  `;

  const spec = engine.parseCustomDiagramMarkup(markup, { title: 'Agent-Env' });
  assert.strictEqual(spec.nodes.length, 5);
  assert.strictEqual(spec.edges.length, 5, 'Should deduplicate shape destination-block-id when explicit arrow exists');
  const agent = spec.nodes.find((n) => n.elementId === 'blk_agent');
  assert.strictEqual(agent.shape, 'Oval');
  assert.strictEqual(agent.noaCount, 5);
  assert.strictEqual(agent.ports.topIn, 'arr_k');
  assert.strictEqual(agent.ports.inlineIn, 'arr_a');
  assert.strictEqual(agent.ports.bottomIn, 'arr_g');

  const env = spec.nodes.find((n) => n.elementId === 'blk_env');
  assert.strictEqual(env.shape, 'Hexagon');
  assert.strictEqual(env.bg, '#cfc6e3');

  const layout = engine.computeDiagramLayout(spec, 820);
  assert.strictEqual(layout.placed.size, 5);
  assert.strictEqual(layout.orientation, 'horizontal');
  assert.ok(layout.placed.get('blk_env').cx > layout.placed.get('blk_agent').cx, 'Environment should be placed right of Agent even with Agent <-> Environment feedback edge');
  assert.ok(layout.placed.get('blk_agent').cx > layout.placed.get('blk_algorithms').cx, 'Agent should be placed right of Algorithms');
  assert.strictEqual(layout.placed.get('blk_env').cy, layout.placed.get('blk_agent').cy, 'Agent and Environment should align horizontally');

  const edgeGap = (layout.placed.get('blk_env').cx - layout.placed.get('blk_env').w / 2) - (layout.placed.get('blk_agent').cx + layout.placed.get('blk_agent').w / 2);
  assert.ok(edgeGap >= 115, `Agent <-> Environment horizontal clearance (${edgeGap}px) must avoid label clipping`);

  const mobileLayout = engine.computeDiagramLayout(spec, 360);
  assert.strictEqual(mobileLayout.orientation, 'vertical', 'Mobile viewport (<520px) must reflow multi-column diagram vertically');
  assert.ok(mobileLayout.placed.get('blk_env').cy > mobileLayout.placed.get('blk_agent').cy, 'Mobile vertical layout stacks Environment below Agent');
});

test('User area and arrow-length attributes scale node dimensions & spacing proportionally', () => {
  const custom = `
    <Rectangle id="c1" element-id="n1" destination-block-id="n2" area="20000" bg="#fbd8bf">Input Layer</Rectangle>
    <Oval id="c2" element-id="n2" area="10000" bg="#93b9e6">Core</Oval>
    <Arrow id="e1" element-id="n1" destination-block-id="n2" arrow-length="210">Weighted Flow</Arrow>
  `;
  const spec = engine.parseCustomDiagramMarkup(custom, { title: 'Area Sizing' });
  const layout = engine.computeDiagramLayout(spec, 860);
  const n1 = layout.placed.get('n1');
  const n2 = layout.placed.get('n2');
  assert.ok(n1.w * n1.h > n2.w * n2.h, 'Higher area="20000" node should have larger canvas area than area="10000"');
  const gap = (n2.cx - n2.w / 2) - (n1.cx + n1.w / 2);
  assert.ok(gap >= 190, `Explicit arrow-length=210 should produce spacious gap (${gap}px)`);
});

test('Diagram cards omit unnecessary technical spec tables below rendered canvas', () => {
  const jsSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'dpg-diagram-engine.js'), 'utf8');
  assert.ok(!jsSrc.includes('dpg-topology-table'), 'Should not render unnecessary technical table below diagram');
  assert.ok(!jsSrc.includes('data-action="topology"'), 'Should not show Specs table toggle button');
});

test('All generators, viewers, quiz engine, and overview docs wire dpg-diagram-engine.js & Mermaid', () => {
  const pubDir = path.join(__dirname, '..', 'public');
  const pages = [
    'AssignmentSolution/generate.html',
    'AssignmentSolution/index.html',
    'PracticalSolution/generate.html',
    'PracticalSolution/index.html',
    'Quizes/quiz-generator.html',
    'Quizes/index.html',
    'overview/index.html'
  ];
  for (const rel of pages) {
    const html = fs.readFileSync(path.join(pubDir, rel), 'utf8');
    assert.ok(html.includes('dpg-diagram-engine.js'), `${rel} must load dpg-diagram-engine.js`);
    assert.ok(html.includes('mermaid'), `${rel} must load mermaid.js`);
    assert.ok(html.includes('marked'), `${rel} must load marked.js`);
  }

  const generators = [
    'AssignmentSolution/generate.html',
    'PracticalSolution/generate.html',
    'Quizes/quiz-generator.html'
  ];
  for (const gen of generators) {
    const html = fs.readFileSync(path.join(pubDir, gen), 'utf8');
    assert.ok(html.includes('renderDiagramQuickButtonsHtml'), `${gen} must expose Quick Action diagram buttons`);
  }
});

console.log(`\nAll ${passed} diagram engine tests passed.`);
