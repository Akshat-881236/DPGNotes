/**
 * DPGNotes Computer Graphics Block Diagram & Mermaid Rendering Engine (dpg-diagram-engine.js)
 *
 * Features:
 * 1. Markdown & Mermaid Auto-Formatting:
 *    - Transforms ```mermaid ... ``` fences, <pre><code class="language-mermaid">...</code></pre>,
 *      and <div class="mermaid">...</div> into crisp styled Mermaid diagrams (using Mermaid.js + Marked.js).
 *    - Converts generic fenced Markdown code blocks (```js, ```python, ```html, etc.) cleanly.
 * 2. Custom DPGNotes Block Diagram Language (HTML5 2D Canvas `ctx` Computer Graphics):
 *    - Tags: <dpg-diagram>/<block-diagram>, <Rectangle>, <Oval>, <Hexagon>, <Diamond>, <Circle>,
 *            <Parallelogram>, <Cylinder>, <Arrow>, <ArrToDown>, <ArrToUp> (also <dpg-rectangle>, etc.).
 *    - Attributes: id, element-id, destination-block-id, action-token-id, arrow-type, noa-count,
 *                  top-arrow-in-id, top-arrow-out-id, inline-arrow-in-id, inline-arrow-out-id,
 *                  bottom-arrow-in-id, bottom-arrow-out-id, bg/fill/background-color, color/font-color,
 *                  border-color/stroke, label, row, col, x, y.
 *    - HiDPI Computer Graphics rendering via Canvas 2D Context (`ctx`) with responsive ResizeObserver scaling.
 * 3. Firestore & Backend Action-Token Authentication (`diagram_tag_tokens`).
 */
(function (global) {
  'use strict';
  if (global.DPGDiagramEngine) return;

  const MARKED_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.1/marked.min.js';
  const MERMAID_CDN = 'https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js';

  const SHAPE_TAGS = new Set([
    'rectangle', 'dpg-rectangle',
    'oval', 'dpg-oval',
    'hexagon', 'dpg-hexagon',
    'diamond', 'dpg-diamond',
    'circle', 'dpg-circle',
    'parallelogram', 'dpg-parallelogram',
    'cylinder', 'dpg-cylinder'
  ]);

  const ARROW_TAGS = new Set([
    'arrow', 'dpg-arrow',
    'arrtodown', 'dpg-arr-to-down', 'arr-to-down',
    'arrtoup', 'dpg-arr-to-up', 'arr-to-up'
  ]);

  const CONTAINER_TAGS = new Set(['dpg-diagram', 'block-diagram', 'blockdiagram']);

  const TOKEN_CACHE = new Map();
  let mermaidInitDone = false;
  let mermaidPromise = null;
  let mountDebounceTimer = null;
  let styleInjected = false;

  function getApiBaseUrl() {
    if (typeof global.API_BASE_URL === 'string' && global.API_BASE_URL && global.API_BASE_URL !== 'undefined') {
      return global.API_BASE_URL.replace(/\/+$/, '');
    }
    if (typeof global.RENDER_BACKEND_URL === 'string' && global.RENDER_BACKEND_URL) {
      return global.RENDER_BACKEND_URL.replace(/\/+$/, '');
    }
    if (typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      return 'http://localhost:5000';
    }
    return 'https://dpgnotes.onrender.com';
  }

  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function decodeHtmlEntities(str) {
    return String(str || '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#039;/g, "'")
      .replace(/&amp;/g, '&');
  }

  function injectDiagramStyles() {
    if (styleInjected || typeof document === 'undefined' || !document.head) return;
    if (document.getElementById('dpgDiagramEngineCss')) {
      styleInjected = true;
      return;
    }
    styleInjected = true;
    const style = document.createElement('style');
    style.id = 'dpgDiagramEngineCss';
    style.textContent = `
      .dpg-diagram-card {
        margin: 1.15rem 0;
        border-radius: 14px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: #f4efe0;
        color: #0f172a;
        overflow: hidden;
        box-shadow: 0 8px 26px rgba(2, 6, 23, 0.18);
        font-family: 'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif;
      }
      .dpg-diagram-card.dpg-theme-dark {
        background: #0f172a;
        color: #f8fafc;
        border-color: rgba(99, 102, 241, 0.35);
      }
      .dpg-diagram-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        padding: 8px 14px;
        background: rgba(15, 23, 42, 0.92);
        color: #e2e8f0;
        border-bottom: 1px solid rgba(148, 163, 184, 0.2);
        font-size: 0.78rem;
      }
      .dpg-diagram-title {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-weight: 700;
        color: #f8fafc;
      }
      .dpg-diagram-actions {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .dpg-diag-btn {
        background: rgba(255, 255, 255, 0.08);
        color: #e2e8f0;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 6px;
        padding: 3px 9px;
        font-size: 0.72rem;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        transition: all 0.16s ease;
      }
      .dpg-diag-btn:hover {
        background: rgba(99, 102, 241, 0.28);
        border-color: rgba(129, 140, 248, 0.6);
        color: #ffffff;
      }
      .dpg-token-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 0.69rem;
        font-weight: 700;
        background: rgba(148, 163, 184, 0.18);
        color: #cbd5e1;
        border: 1px solid rgba(148, 163, 184, 0.28);
      }
      .dpg-token-badge.verified {
        background: rgba(16, 185, 129, 0.18);
        color: #6ee7b7;
        border-color: rgba(16, 185, 129, 0.45);
      }
      .dpg-token-badge.unverified {
        background: rgba(245, 158, 11, 0.18);
        color: #fde68a;
        border-color: rgba(245, 158, 11, 0.45);
      }
      .dpg-diagram-stage {
        position: relative;
        width: 100%;
        padding: 16px;
        display: flex;
        justify-content: center;
        align-items: center;
        overflow-x: auto;
        box-sizing: border-box;
      }
      .dpg-diagram-stage canvas {
        display: block;
        max-width: 100%;
        height: auto;
        margin: 0 auto;
      }
      .dpg-mermaid-render-box {
        width: 100%;
        display: flex;
        justify-content: center;
        overflow-x: auto;
      }
      .dpg-mermaid-render-box svg {
        max-width: 100% !important;
        height: auto !important;
      }
      .dpg-topology-drawer {
        display: none;
        padding: 10px 14px;
        background: #0b1120;
        color: #cbd5e1;
        border-top: 1px solid rgba(148, 163, 184, 0.2);
        font-size: 0.74rem;
        max-width: 100%;
        box-sizing: border-box;
        overflow-x: auto;
      }
      .dpg-topology-drawer.open {
        display: block;
      }
      .dpg-topology-table {
        width: 100%;
        border-collapse: collapse;
        font-family: 'Fira Code', monospace;
        font-size: 0.72rem;
      }
      .dpg-topology-table th, .dpg-topology-table td {
        padding: 5px 8px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.14);
        text-align: left;
      }
      .dpg-topology-table th {
        color: #93c5fd;
        font-weight: 700;
      }
      .dpg-palette-divider {
        width: 100%;
        margin: 4px 0 2px 0;
        padding-top: 5px;
        border-top: 1px dashed rgba(148, 163, 184, 0.22);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px;
      }
      .dpg-palette-group-label {
        font-size: 0.68rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #38bdf8;
        margin-right: 4px;
      }
      .dpg-palette-diag-btn {
        font-size: 0.73rem !important;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
    `;
    document.head.appendChild(style);
  }

  function loadScriptOnce(src, globalCheck) {
    if (globalCheck()) return Promise.resolve(true);
    return new Promise((resolve) => {
      if (typeof document === 'undefined') return resolve(false);
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(Boolean(globalCheck())), { once: true });
        setTimeout(() => resolve(Boolean(globalCheck())), 2500);
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve(Boolean(globalCheck()));
      s.onerror = () => resolve(false);
      (document.head || document.documentElement).appendChild(s);
    });
  }

  async function ensureMermaidReady() {
    if (mermaidPromise) return mermaidPromise;
    mermaidPromise = (async () => {
      await loadScriptOnce(MARKED_CDN, () => typeof global.marked !== 'undefined');
      const loaded = await loadScriptOnce(MERMAID_CDN, () => typeof global.mermaid !== 'undefined');
      if (loaded && global.mermaid && !mermaidInitDone) {
        mermaidInitDone = true;
        try {
          global.mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'loose',
            theme: 'base',
            flowchart: { curve: 'basis', nodeSpacing: 38, rankSpacing: 46, htmlLabels: true, useMaxWidth: true },
            themeVariables: {
              darkMode: true,
              background: '#f4efe0',
              primaryColor: '#111827',
              primaryTextColor: '#f8fafc',
              primaryBorderColor: '#93c5fd',
              lineColor: '#94a3b8',
              secondaryColor: '#1e293b',
              tertiaryColor: '#0f172a',
              edgeLabelBackground: '#475569',
              textColor: '#f8fafc',
              fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
              fontSize: '14px'
            }
          });
        } catch (e) {
          console.warn('[DPGDiagramEngine] Mermaid init notice:', e);
        }
      }
      return Boolean(global.mermaid);
    })();
    return mermaidPromise;
  }

  function parseTagAttributes(attrString) {
    const attrs = {};
    if (!attrString) return attrs;
    const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m;
    while ((m = re.exec(attrString)) !== null) {
      const k = m[1].toLowerCase();
      const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : 'true'));
      attrs[k] = decodeHtmlEntities(val);
    }
    return attrs;
  }

  function parseStyleProp(styleStr, propName) {
    if (!styleStr) return '';
    const m = styleStr.match(new RegExp(`(?:^|;)\\s*${propName}\\s*:\\s*([^;]+)`, 'i'));
    return m ? m[1].trim() : '';
  }

  function normalizeShapeType(tagLower) {
    const clean = tagLower.replace(/^dpg-/, '');
    if (clean === 'arrtodown' || clean === 'arr-to-down') return 'ArrToDown';
    if (clean === 'arrtoup' || clean === 'arr-to-up') return 'ArrToUp';
    if (clean === 'arrow') return 'Arrow';
    if (clean === 'oval') return 'Oval';
    if (clean === 'hexagon') return 'Hexagon';
    if (clean === 'diamond') return 'Diamond';
    if (clean === 'circle') return 'Circle';
    if (clean === 'parallelogram') return 'Parallelogram';
    if (clean === 'cylinder') return 'Cylinder';
    return 'Rectangle';
  }

  /**
   * Parses custom DPGNotes diagram tags from raw HTML/markup string safely (handling self-closing <Rectangle .../>).
   */
  function parseCustomDiagramMarkup(innerMarkup, containerAttrs = {}) {
    const nodes = [];
    const edges = [];
    const tagRe = /<\s*([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?)(?:\/\s*>|>([\s\S]*?)<\s*\/\s*\1\s*>)/gi;
    let m;
    let orderIdx = 0;

    while ((m = tagRe.exec(innerMarkup)) !== null) {
      const rawTag = m[1];
      const tagLower = rawTag.toLowerCase();
      const attrs = parseTagAttributes(m[2] || '');
      const bodyText = (m[3] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const typeName = normalizeShapeType(tagLower);

      const elementId = attrs['element-id'] || attrs.id || `el_${++orderIdx}`;
      const actionTokenId = attrs['action-token-id'] || '';
      const destId = attrs['destination-block-id'] || attrs.to || '';
      const arrowType = attrs['arrow-type'] || (typeName === 'ArrToDown' ? 'orthogonal-down' : typeName === 'ArrToUp' ? 'orthogonal-up' : 'straight');
      const noaCount = Number(attrs['noa-count'] || attrs.noa || 0);
      const label = (attrs.label || bodyText || (ARROW_TAGS.has(tagLower) ? '' : elementId)).trim();

      const bg = attrs.bg || attrs['background-color'] || attrs.fill || parseStyleProp(attrs.style, 'background-color') || parseStyleProp(attrs.style, 'background') || '';
      const fontColor = attrs.color || attrs['font-color'] || parseStyleProp(attrs.style, 'color') || '';
      const borderColor = attrs['border-color'] || attrs.stroke || parseStyleProp(attrs.style, 'border-color') || '';

      const baseItem = {
        tagName: rawTag,
        shape: typeName,
        id: attrs.id || elementId,
        elementId,
        destinationBlockId: destId,
        actionTokenId,
        arrowType,
        noaCount,
        ports: {
          topIn: attrs['top-arrow-in-id'] || '',
          topOut: attrs['top-arrow-out-id'] || '',
          inlineIn: attrs['inline-arrow-in-id'] || '',
          inlineOut: attrs['inline-arrow-out-id'] || '',
          bottomIn: attrs['bottom-arrow-in-id'] || '',
          bottomOut: attrs['bottom-arrow-out-id'] || ''
        },
        label,
        bg,
        fontColor,
        borderColor,
        row: attrs.row !== undefined ? Number(attrs.row) : null,
        col: attrs.col !== undefined ? Number(attrs.col) : null,
        x: attrs.x !== undefined ? Number(attrs.x) : null,
        y: attrs.y !== undefined ? Number(attrs.y) : null,
        width: attrs.width !== undefined ? Number(attrs.width) : null,
        height: attrs.height !== undefined ? Number(attrs.height) : null
      };

      if (ARROW_TAGS.has(tagLower)) {
        const fromId = attrs['source-block-id'] || attrs['from-block-id'] || attrs.from || attrs['element-id'] || '';
        edges.push({
          ...baseItem,
          fromId,
          toId: destId,
          explicitEdge: true
        });
      } else if (SHAPE_TAGS.has(tagLower)) {
        nodes.push(baseItem);
        if (destId) {
          edges.push({
            id: `${baseItem.id}_auto_edge`,
            tagName: typeName === 'ArrToDown' ? 'ArrToDown' : typeName === 'ArrToUp' ? 'ArrToUp' : 'Arrow',
            shape: 'Arrow',
            elementId: `${elementId}_out`,
            fromId: elementId,
            toId: destId,
            destinationBlockId: destId,
            actionTokenId,
            arrowType: attrs['arrow-type'] || 'straight',
            noaCount: 1,
            ports: baseItem.ports,
            label: attrs['arrow-label'] || '',
            borderColor: borderColor || '#6b7280',
            fontColor: fontColor || '#0f172a',
            explicitEdge: false
          });
        }
      }
    }

    // Resolve port-based implicit connections if any node lists top/bottom/inline out -> another node's in ID
    const portReceivers = new Map();
    nodes.forEach((n) => {
      ['topIn', 'inlineIn', 'bottomIn'].forEach((pk) => {
        if (n.ports[pk]) portReceivers.set(n.ports[pk], { nodeId: n.elementId, port: pk });
      });
    });

    const existingEdgePairs = new Set(edges.map((e) => `${e.fromId}->${e.toId}::${e.arrowType}`));
    nodes.forEach((n) => {
      ['topOut', 'inlineOut', 'bottomOut'].forEach((pk) => {
        const outToken = n.ports[pk];
        if (!outToken) return;
        const target = portReceivers.get(outToken);
        if (target && target.nodeId !== n.elementId) {
          const inferredType = target.port === 'topIn' ? 'orthogonal-down' : target.port === 'bottomIn' ? 'orthogonal-up' : 'straight';
          const pairKey = `${n.elementId}->${target.nodeId}::${inferredType}`;
          if (!existingEdgePairs.has(pairKey)) {
            existingEdgePairs.add(pairKey);
            edges.push({
              id: `port_${outToken}`,
              tagName: target.port === 'topIn' ? 'ArrToDown' : target.port === 'bottomIn' ? 'ArrToUp' : 'Arrow',
              shape: 'Arrow',
              elementId: outToken,
              fromId: n.elementId,
              toId: target.nodeId,
              destinationBlockId: target.nodeId,
              actionTokenId: n.actionTokenId,
              arrowType: inferredType,
              ports: { [pk]: outToken, [target.port]: outToken },
              label: '',
              explicitEdge: false
            });
          }
        }
      });
    });

    // Also link explicit edges referencing port IDs or node IDs
    const nodeIds = new Set(nodes.map((n) => n.elementId));
    edges.forEach((e) => {
      if (!e.fromId || !nodeIds.has(e.fromId)) {
        const owner = nodes.find((n) => Object.values(n.ports).includes(e.elementId) || n.id === e.fromId);
        if (owner) e.fromId = owner.elementId;
      }
      if (!e.toId || !nodeIds.has(e.toId)) {
        const receiver = portReceivers.get(e.destinationBlockId) || portReceivers.get(e.elementId);
        if (receiver) e.toId = receiver.nodeId;
      }
    });

    // Deduplicate: explicit <Arrow>/<ArrToDown>/<ArrToUp> overrides auto-edges from the same shape -> target pair
    const explicitPairs = new Set(edges.filter((e) => e.explicitEdge).map((e) => `${e.fromId}->${e.toId}`));
    const dedupedEdges = edges.filter((e) => e.explicitEdge || !explicitPairs.has(`${e.fromId}->${e.toId}`));

    return {
      id: containerAttrs.id || `dpg_diag_${Math.random().toString(36).slice(2, 8)}`,
      title: containerAttrs.title || 'DPGNotes Block Diagram',
      bg: containerAttrs.bg || containerAttrs['background-color'] || '#f4efe0',
      fontColor: containerAttrs.color || containerAttrs['font-color'] || '#0f172a',
      direction: (containerAttrs.direction || containerAttrs.dir || 'LR').toUpperCase(),
      actionTokenId: containerAttrs['action-token-id'] || '',
      nodes,
      edges: dedupedEdges
    };
  }

  /**
   * Pre-processes raw HTML/Markdown text inside formatSolutionContent() BEFORE HTML parsing flattens custom tags.
   */
  function preFormatRichMarkup(rawContent) {
    if (!rawContent || typeof rawContent !== 'string') return rawContent;
    let content = rawContent;
    const mermaidStash = [];
    const stashMermaid = (code) => {
      const encoded = encodeURIComponent(String(code || '').trim());
      const token = `___DPG_MERMAID_HOST_${mermaidStash.length}___`;
      mermaidStash.push(`<div class="dpg-mermaid-host" data-mermaid="${encoded}"></div>`);
      return token;
    };

    // 1. Protect and convert ```mermaid ... ``` fences (from README / Markdown editors)
    content = content.replace(/```mermaid[ \t]*\r?\n([\s\S]*?)```/gi, function (_, code) {
      return stashMermaid(code);
    });

    // 1b. Convert <pre><code class="language-mermaid">...</code></pre> or <div class="mermaid">...</div>
    content = content.replace(/<pre[^>]*>\s*<code[^>]*class=["'][^"']*\blanguage-mermaid\b[^"']*["'][^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, function (_, code) {
      return stashMermaid(decodeHtmlEntities(code));
    });
    content = content.replace(/<div\b[^>]*class=["'](?:[^"']*\s)?mermaid(?:\s[^"']*)?["'][^>]*>([\s\S]*?)<\/div>/gi, function (_, code) {
      return stashMermaid(decodeHtmlEntities(code));
    });

    // 2. Convert standard Markdown code fences ```lang ... ``` (excluding already converted mermaid)
    content = content.replace(/```([a-zA-Z0-9_+-]*)[ \t]*\r?\n([\s\S]*?)```/g, function (_, lang, codeBody) {
      const cleanLang = (lang || 'text').toLowerCase().trim();
      return `<pre class="language-${escapeHtml(cleanLang)}"><code class="language-${escapeHtml(cleanLang)}">${escapeHtml(codeBody.trim())}</code></pre>`;
    });

    // 3. Transform <dpg-diagram>...</dpg-diagram> or <block-diagram>...</block-diagram> blocks
    content = content.replace(/<\s*(dpg-diagram|block-diagram|BlockDiagram)\b([^>]*)>([\s\S]*?)<\s*\/\s*\1\s*>/gi, function (_, _tag, attrStr, inner) {
      const spec = parseCustomDiagramMarkup(inner, parseTagAttributes(attrStr));
      const encoded = encodeURIComponent(JSON.stringify(spec));
      return `<div class="dpg-canvas-diagram-host" data-diagram-spec="${encoded}"></div>`;
    });

    // 4. Auto-group contiguous bare custom diagram tags written outside a <dpg-diagram> wrapper
    const bareTagGroupRe = /((?:<\s*(?:Rectangle|dpg-rectangle|Oval|dpg-oval|Hexagon|dpg-hexagon|Diamond|dpg-diamond|Circle|dpg-circle|Parallelogram|dpg-parallelogram|Cylinder|dpg-cylinder|Arrow|dpg-arrow|ArrToDown|dpg-arr-to-down|ArrToUp|dpg-arr-to-up)\b[^>]*(?:\/\s*>|>[\s\S]*?<\/\s*(?:Rectangle|dpg-rectangle|Oval|dpg-oval|Hexagon|dpg-hexagon|Diamond|dpg-diamond|Circle|dpg-circle|Parallelogram|dpg-parallelogram|Cylinder|dpg-cylinder|Arrow|dpg-arrow|ArrToDown|dpg-arr-to-down|ArrToUp|dpg-arr-to-up)\s*>)\s*)+)/gi;
    content = content.replace(bareTagGroupRe, function (groupMarkup) {
      const spec = parseCustomDiagramMarkup(groupMarkup, { title: 'Custom Block Diagram' });
      if (!spec.nodes.length && !spec.edges.length) return groupMarkup;
      const encoded = encodeURIComponent(JSON.stringify(spec));
      return `<div class="dpg-canvas-diagram-host" data-diagram-spec="${encoded}"></div>`;
    });

    mermaidStash.forEach((html, idx) => {
      content = content.replace(`___DPG_MERMAID_HOST_${idx}___`, html);
    });

    return content;
  }

  function pickContrastTextColor(bgHex) {
    if (!bgHex || typeof bgHex !== 'string') return '#0f172a';
    const hex = bgHex.trim().replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return '#0f172a';
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 135 ? '#0f172a' : '#f8fafc';
  }

  /**
   * Auto-layout solver calculating grid columns & rows for nodes when explicit x/y are omitted.
   */
  function computeDiagramLayout(spec, logicalW) {
    const nodes = spec.nodes || [];
    const edges = spec.edges || [];
    const nodeMap = new Map();
    nodes.forEach((n) => nodeMap.set(n.elementId, n));

    const hasExplicitCoords = nodes.some((n) => n.x !== null && n.y !== null && isFinite(n.x) && isFinite(n.y));
    const colMap = new Map();
    const rowMap = new Map();

    if (!hasExplicitCoords && nodes.length > 0) {
      const inDegree = new Map();
      const adj = new Map();
      nodes.forEach((n) => {
        inDegree.set(n.elementId, 0);
        adj.set(n.elementId, []);
      });
      edges.forEach((e) => {
        if (nodeMap.has(e.fromId) && nodeMap.has(e.toId) && e.fromId !== e.toId) {
          adj.get(e.fromId).push(e.toId);
          inDegree.set(e.toId, (inDegree.get(e.toId) || 0) + 1);
        }
      });

      // Break cycles via DFS back-edge detection so bidirectional feedback edges (e.g. Environment -> Agent) never collapse columns
      const dfsState = new Map(); // 0=unvisited, 1=visiting, 2=done
      const backEdges = new Set();
      const roots = nodes.filter((n) => (inDegree.get(n.elementId) || 0) === 0).map((n) => n.elementId);
      const startOrder = roots.length ? [...roots, ...nodes.map((n) => n.elementId)] : nodes.map((n) => n.elementId);

      function dfsCycleBreak(u) {
        dfsState.set(u, 1);
        for (const v of adj.get(u) || []) {
          const st = dfsState.get(v) || 0;
          if (st === 1) {
            backEdges.add(`${u}->${v}`);
          } else if (st === 0) {
            dfsCycleBreak(v);
          }
        }
        dfsState.set(u, 2);
      }
      startOrder.forEach((id) => {
        if ((dfsState.get(id) || 0) === 0) dfsCycleBreak(id);
      });

      const queue = [];
      nodes.forEach((n) => {
        if (n.col !== null && isFinite(n.col)) {
          colMap.set(n.elementId, n.col);
        } else if ((inDegree.get(n.elementId) || 0) === 0) {
          colMap.set(n.elementId, 0);
          queue.push(n.elementId);
        }
      });
      if (queue.length === 0) {
        colMap.set(nodes[0].elementId, 0);
        queue.push(nodes[0].elementId);
      }

      while (queue.length > 0) {
        const cur = queue.shift();
        const curCol = colMap.get(cur) || 0;
        for (const nxt of adj.get(cur) || []) {
          if (backEdges.has(`${cur}->${nxt}`)) continue;
          const candidate = curCol + 1;
          if (nodeMap.get(nxt).col === null && (!colMap.has(nxt) || candidate > colMap.get(nxt))) {
            colMap.set(nxt, candidate);
            queue.push(nxt);
          }
        }
      }

      nodes.forEach((n) => {
        if (!colMap.has(n.elementId)) colMap.set(n.elementId, 0);
      });

      const colBuckets = new Map();
      nodes.forEach((n) => {
        const c = colMap.get(n.elementId) || 0;
        if (!colBuckets.has(c)) colBuckets.set(c, []);
        colBuckets.get(c).push(n);
      });
      colBuckets.forEach((bucket) => {
        bucket.forEach((n, idx) => {
          rowMap.set(n.elementId, n.row !== null && isFinite(n.row) ? n.row : idx);
        });
      });
    }

    const numCols = Math.max(1, ...Array.from(colMap.values(), (v) => v + 1));
    const maxRowsInAnyCol = Math.max(1, ...Array.from(colBucketsCount(nodes, colMap, rowMap)));
    const padX = 48;
    const padY = 48;
    const minRowStep = 94;
    const logicalH = hasExplicitCoords
      ? Math.max(320, ...nodes.map((n) => (n.y <= 100 ? (n.y / 100) * 420 : n.y) + 80))
      : Math.max(240, padY * 2 + maxRowsInAnyCol * minRowStep);

    const usableW = Math.max(320, logicalW - padX * 2);
    const colStep = numCols > 1 ? usableW / numCols : usableW;

    const placed = new Map();
    nodes.forEach((n, idx) => {
      const defW = n.shape === 'Oval' ? 168 : n.shape === 'Hexagon' ? 178 : n.shape === 'Circle' ? 92 : n.shape === 'Diamond' ? 148 : 138;
      const defH = n.shape === 'Oval' ? 88 : n.shape === 'Hexagon' ? 90 : n.shape === 'Circle' ? 92 : n.shape === 'Diamond' ? 84 : 52;
      const w = Math.min(n.width || defW, Math.max(96, colStep * 0.72));
      const h = n.height || defH;

      let cx, cy;
      if (hasExplicitCoords && n.x !== null && n.y !== null) {
        cx = n.x <= 100 ? (n.x / 100) * logicalW : n.x;
        cy = n.y <= 100 ? (n.y / 100) * logicalH : n.y;
      } else {
        const c = colMap.get(n.elementId) || 0;
        const peers = nodes.filter((p) => (colMap.get(p.elementId) || 0) === c);
        const r = Math.max(0, peers.indexOf(n));
        cx = padX + colStep * (c + 0.5);
        const bandH = (logicalH - padY * 2) / Math.max(1, peers.length);
        cy = padY + bandH * (r + 0.5);
      }

      const defaultBgMap = {
        Rectangle: '#fbd8bf',
        Oval: '#93b9e6',
        Hexagon: '#cfc6e3',
        Diamond: '#fde68a',
        Circle: '#bfe4ee',
        Parallelogram: '#cee6b8',
        Cylinder: '#e2e8f0'
      };
      const fill = n.bg || defaultBgMap[n.shape] || '#e2e8f0';
      const fontColor = n.fontColor || pickContrastTextColor(fill);
      const stroke = n.borderColor || '#6b7280';

      placed.set(n.elementId, {
        ...n,
        cx,
        cy,
        w,
        h,
        fill,
        fontColor,
        stroke,
        index: idx
      });
    });

    return { placed, logicalW, logicalH };
  }

  function colBucketsCount(nodes, colMap, rowMap) {
    const counts = new Map();
    nodes.forEach((n) => {
      const c = colMap.get(n.elementId) || 0;
      counts.set(c, Math.max(counts.get(c) || 0, (rowMap.get(n.elementId) || 0) + 1));
    });
    return counts.size ? counts.values() : [1];
  }

  function getShapePortPoint(node, side, offset = 0) {
    const hw = node.w / 2;
    const hh = node.h / 2;
    if (side === 'top') return { x: node.cx + offset, y: node.cy - hh };
    if (side === 'bottom') return { x: node.cx + offset, y: node.cy + hh };
    if (side === 'left') return { x: node.cx - hw, y: node.cy + offset };
    if (side === 'right') return { x: node.cx + hw, y: node.cy + offset };
    return { x: node.cx, y: node.cy };
  }

  function drawWrappedLabel(ctx, text, cx, cy, maxW, color, fontSize = 14) {
    if (!text) return;
    ctx.save();
    ctx.fillStyle = color || '#0f172a';
    ctx.font = `600 ${fontSize}px 'Outfit', 'Georgia', serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const words = String(text).split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? current + ' ' + word : word;
      if (ctx.measureText(test).width > maxW - 14 && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    const lineH = fontSize + 4;
    const totalH = (lines.length - 1) * lineH;
    const startY = cy - totalH / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, cx, startY + i * lineH));
    ctx.restore();
  }

  /**
   * Draws individual geometric primitives onto HTML5 Canvas 2D Context (`ctx`).
   */
  function drawShapePrimitive(ctx, node) {
    const { cx, cy, w, h, fill, stroke, shape } = node;
    const x = cx - w / 2;
    const y = cy - h / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.2;
    ctx.beginPath();

    if (shape === 'Oval') {
      ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else if (shape === 'Circle') {
      const r = Math.min(w, h) / 2;
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
    } else if (shape === 'Hexagon') {
      const inset = Math.min(26, w * 0.16);
      ctx.moveTo(x + inset, y);
      ctx.lineTo(x + w - inset, y);
      ctx.lineTo(x + w, cy);
      ctx.lineTo(x + w - inset, y + h);
      ctx.lineTo(x + inset, y + h);
      ctx.lineTo(x, cy);
      ctx.closePath();
    } else if (shape === 'Diamond') {
      ctx.moveTo(cx, y);
      ctx.lineTo(x + w, cy);
      ctx.lineTo(cx, y + h);
      ctx.lineTo(x, cy);
      ctx.closePath();
    } else if (shape === 'Parallelogram') {
      const skew = Math.min(20, w * 0.14);
      ctx.moveTo(x + skew, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - skew, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else if (shape === 'Cylinder') {
      const rx = w / 2;
      const ry = Math.min(12, h * 0.18);
      ctx.ellipse(cx, y + ry, rx, ry, 0, Math.PI, 0, false);
      ctx.lineTo(x + w, y + h - ry);
      ctx.ellipse(cx, y + h - ry, rx, ry, 0, 0, Math.PI, false);
      ctx.lineTo(x, y + ry);
      ctx.closePath();
    } else {
      const radius = 3;
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, radius);
      } else {
        ctx.rect(x, y, w, h);
      }
    }

    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    if (shape === 'Cylinder') {
      ctx.beginPath();
      ctx.ellipse(cx, y + Math.min(12, h * 0.18), w / 2, Math.min(12, h * 0.18), 0, 0, Math.PI, false);
      ctx.stroke();
    }
    ctx.restore();

    drawWrappedLabel(ctx, node.label, cx, cy, w, node.fontColor, w < 115 ? 12 : 14);
  }

  function drawArrowHead(ctx, tipX, tipY, angleRad, color, size = 10) {
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(angleRad);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, -size * 0.48);
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, size * 0.48);
    ctx.strokeStyle = color || '#6b7280';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  function drawConnectorEdge(ctx, edge, fromNode, toNode, siblingIndex = 0, siblingCount = 1, diagramFontColor = '#0f172a') {
    if (!fromNode || !toNode) return;
    const strokeColor = edge.borderColor || '#6b7280';
    const type = String(edge.arrowType || 'straight').toLowerCase();

    let pStart, pEnd, midPoints = [], endAngle = 0, labelPos = null;
    const trackOffset = siblingCount > 1 ? (siblingIndex === 0 ? -12 : 12) : 0;

    if (type === 'orthogonal-down' || edge.tagName === 'ArrToDown') {
      pStart = getShapePortPoint(fromNode, 'right', 0);
      pEnd = getShapePortPoint(toNode, 'top', 0);
      midPoints = [{ x: pEnd.x, y: pStart.y }];
      endAngle = Math.PI / 2;
      labelPos = { x: (pStart.x + pEnd.x) / 2, y: pStart.y - 12 };
    } else if (type === 'orthogonal-up' || edge.tagName === 'ArrToUp') {
      pStart = getShapePortPoint(fromNode, 'right', 0);
      pEnd = getShapePortPoint(toNode, 'bottom', 0);
      midPoints = [{ x: pEnd.x, y: pStart.y }];
      endAngle = -Math.PI / 2;
      labelPos = { x: (pStart.x + pEnd.x) / 2, y: pStart.y + 14 };
    } else if (Math.abs(fromNode.cx - toNode.cx) >= Math.abs(fromNode.cy - toNode.cy)) {
      const goingRight = toNode.cx >= fromNode.cx;
      pStart = getShapePortPoint(fromNode, goingRight ? 'right' : 'left', trackOffset);
      pEnd = getShapePortPoint(toNode, goingRight ? 'left' : 'right', trackOffset);
      endAngle = goingRight ? 0 : Math.PI;
      labelPos = {
        x: (pStart.x + pEnd.x) / 2,
        y: trackOffset < 0 ? pStart.y - 26 : trackOffset > 0 ? pStart.y + 34 : pStart.y - 16
      };
    } else {
      const goingDown = toNode.cy >= fromNode.cy;
      pStart = getShapePortPoint(fromNode, goingDown ? 'bottom' : 'top', trackOffset);
      pEnd = getShapePortPoint(toNode, goingDown ? 'top' : 'bottom', trackOffset);
      endAngle = goingDown ? Math.PI / 2 : -Math.PI / 2;
      labelPos = { x: pStart.x + (trackOffset < 0 ? -42 : 48), y: (pStart.y + pEnd.y) / 2 };
    }

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (type === 'dashed') ctx.setLineDash([6, 5]);

    ctx.beginPath();
    ctx.moveTo(pStart.x, pStart.y);
    if (type === 'curved') {
      const ctrlX = (pStart.x + pEnd.x) / 2;
      const ctrlY = (pStart.y + pEnd.y) / 2 - 36;
      ctx.quadraticCurveTo(ctrlX, ctrlY, pEnd.x, pEnd.y);
      endAngle = Math.atan2(pEnd.y - ctrlY, pEnd.x - ctrlX);
    } else {
      midPoints.forEach((pt) => ctx.lineTo(pt.x, pt.y));
      ctx.lineTo(pEnd.x, pEnd.y);
    }
    ctx.stroke();
    ctx.restore();

    drawArrowHead(ctx, pEnd.x, pEnd.y, endAngle, strokeColor, 10);
    if (type === 'bidirectional') {
      drawArrowHead(ctx, pStart.x, pStart.y, endAngle + Math.PI, strokeColor, 10);
    }

    if (edge.label && labelPos) {
      drawWrappedLabel(ctx, edge.label, labelPos.x, labelPos.y, 136, edge.fontColor || diagramFontColor || '#0f172a', 13);
    }
  }

  /**
   * Renders a full parsed diagram spec onto a <canvas> element via 2D `ctx`.
   */
  function renderDiagramToCanvas(canvas, spec, hostWidth) {
    const logicalW = Math.max(320, Math.min(860, hostWidth - 34));
    const layout = computeDiagramLayout(spec, logicalW);
    const dpr = Math.max(1, Math.min(3, global.devicePixelRatio || 1));

    canvas.width = Math.round(layout.logicalW * dpr);
    canvas.height = Math.round(layout.logicalH * dpr);
    canvas.style.width = `${layout.logicalW}px`;
    canvas.style.height = `${layout.logicalH}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Canvas backdrop
    ctx.fillStyle = spec.bg || '#f4efe0';
    ctx.fillRect(0, 0, layout.logicalW, layout.logicalH);

    // Group edges sharing unordered pair so parallel bidirectional arrows separate cleanly
    const pairGroups = new Map();
    (spec.edges || []).forEach((e) => {
      if (!layout.placed.has(e.fromId) || !layout.placed.has(e.toId)) return;
      const pairKey = [e.fromId, e.toId].sort().join('<->');
      if (!pairGroups.has(pairKey)) pairGroups.set(pairKey, []);
      pairGroups.get(pairKey).push(e);
    });

    pairGroups.forEach((groupEdges) => {
      groupEdges.forEach((e, idx) => {
        drawConnectorEdge(ctx, e, layout.placed.get(e.fromId), layout.placed.get(e.toId), idx, groupEdges.length, spec.fontColor);
      });
    });

    // Draw shapes on top
    layout.placed.forEach((node) => {
      drawShapePrimitive(ctx, node);
    });

    ctx.restore();
  }

  /**
   * Firestore + Backend Token Verification Engine
   */
  async function verifyActionTokens(tokenIds) {
    const cleanIds = [...new Set((tokenIds || []).map((x) => String(x || '').trim()).filter(Boolean))];
    const results = {};
    const missing = [];
    for (const id of cleanIds) {
      if (TOKEN_CACHE.has(id)) {
        results[id] = TOKEN_CACHE.get(id);
      } else {
        missing.push(id);
      }
    }
    if (missing.length === 0) return results;

    // 1. Check Firestore directly if client Firestore handles exist
    const db = global.solDb || global.dpgDb || null;
    const stillMissing = [];
    if (db && typeof global.solDoc === 'function' && typeof global.solGetDoc === 'function') {
      await Promise.all(missing.map(async (tid) => {
        try {
          const snap = await global.solGetDoc(global.solDoc(db, 'diagram_tag_tokens', tid));
          if (snap && snap.exists()) {
            const ok = snap.data().status !== 'revoked';
            TOKEN_CACHE.set(tid, ok);
            results[tid] = ok;
          } else {
            stillMissing.push(tid);
          }
        } catch (_) {
          stillMissing.push(tid);
        }
      }));
    } else {
      stillMissing.push(...missing);
    }

    // 2. Verify remaining tokens via Render backend endpoint
    if (stillMissing.length > 0) {
      try {
        const res = await fetch(getApiBaseUrl() + '/api/diagram-tags/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tokenIds: stillMissing })
        });
        if (res.ok) {
          const json = await res.json();
          const vMap = (json && json.validMap) || {};
          stillMissing.forEach((tid) => {
            const valid = Boolean(vMap[tid]);
            TOKEN_CACHE.set(tid, valid);
            results[tid] = valid;
          });
        }
      } catch (_) {}
    }

    return results;
  }

  function issueDiagramTagToken(meta = {}) {
    const uid = (typeof localStorage !== 'undefined' && localStorage.getItem('dpgActiveUserUid')) || 'guest';
    const uidPrefix = String(uid).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'anon';
    const tokenId = `dpgdt_${uidPrefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    TOKEN_CACHE.set(tokenId, true);

    const payload = {
      tokenId,
      contributorUid: uid,
      tagType: meta.tagType || 'Rectangle',
      elementId: meta.elementId || '',
      destinationBlockId: meta.destinationBlockId || '',
      noaCount: Number(meta.noaCount || 0),
      arrowPorts: meta.arrowPorts || {},
      sourcePage: typeof location !== 'undefined' ? location.pathname : '/',
      status: 'verified',
      createdAtIso: new Date().toISOString()
    };

    const db = global.solDb || global.dpgDb || null;
    if (db && typeof global.solDoc === 'function' && typeof global.solSetDoc === 'function' && uid !== 'guest') {
      try {
        Promise.resolve(global.solSetDoc(global.solDoc(db, 'diagram_tag_tokens', tokenId), payload, { merge: true })).catch(() => {});
      } catch (_) {}
    }

    fetch(getApiBaseUrl() + '/api/diagram-tags/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify(payload)
    }).catch(() => {});

    return tokenId;
  }

  function mountCanvasHost(hostEl) {
    if (!hostEl || hostEl.getAttribute('data-dpg-mounted') === '1') return;
    let spec;
    try {
      spec = JSON.parse(decodeURIComponent(hostEl.getAttribute('data-diagram-spec') || ''));
    } catch (_) {
      return;
    }
    if (!spec || !Array.isArray(spec.nodes)) return;
    hostEl.setAttribute('data-dpg-mounted', '1');

    const card = document.createElement('div');
    card.className = 'dpg-diagram-card';
    card.style.background = spec.bg || '#f4efe0';

    const tokens = [
      spec.actionTokenId,
      ...spec.nodes.map((n) => n.actionTokenId),
      ...(spec.edges || []).map((e) => e.actionTokenId)
    ].filter(Boolean);

    const topoRows = spec.nodes.map((n) => {
      const actualEdges = (spec.edges || []).filter((e) => e.fromId === n.elementId || e.toId === n.elementId).length;
      const portsSummary = Object.entries(n.ports || {})
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ') || '—';
      return `
        <tr>
          <td>${escapeHtml(n.shape)}</td>
          <td>${escapeHtml(n.elementId)}</td>
          <td>${escapeHtml(n.destinationBlockId || '—')}</td>
          <td>${n.noaCount || actualEdges} (live: ${actualEdges})</td>
          <td>${escapeHtml(portsSummary)}</td>
          <td>${escapeHtml(n.actionTokenId || '—')}</td>
        </tr>
      `;
    }).join('');

    const badgeId = `dpgTokBadge_${Math.random().toString(36).slice(2, 8)}`;
    card.innerHTML = `
      <div class="dpg-diagram-toolbar">
        <div class="dpg-diagram-title">
          <i class="ri-shape-2-line" style="color:#38bdf8;"></i>
          <span>${escapeHtml(spec.title || 'DPGNotes Block Diagram')}</span>
          <span id="${badgeId}" class="dpg-token-badge">${tokens.length ? 'Verifying Tag...' : 'Draft Block'}</span>
        </div>
        <div class="dpg-diagram-actions">
          <button type="button" class="dpg-diag-btn" data-action="topology"><i class="ri-node-tree"></i> Specs (${spec.nodes.length})</button>
          <button type="button" class="dpg-diag-btn" data-action="png"><i class="ri-download-2-line"></i> PNG</button>
        </div>
      </div>
      <div class="dpg-diagram-stage">
        <canvas></canvas>
      </div>
      <div class="dpg-topology-drawer">
        <table class="dpg-topology-table">
          <thead>
            <tr>
              <th>Tag</th>
              <th>element-id</th>
              <th>destination-block-id</th>
              <th>noa-count</th>
              <th>Arrow Ports</th>
              <th>action-token-id</th>
            </tr>
          </thead>
          <tbody>${topoRows || '<tr><td colspan="6">No nodes parsed.</td></tr>'}</tbody>
        </table>
      </div>
    `;

    hostEl.innerHTML = '';
    hostEl.appendChild(card);

    const stage = card.querySelector('.dpg-diagram-stage');
    const canvas = card.querySelector('canvas');
    const drawer = card.querySelector('.dpg-topology-drawer');

    const redraw = () => {
      const w = stage.clientWidth || card.clientWidth || 720;
      renderDiagramToCanvas(canvas, spec, w);
    };
    redraw();

    if (typeof global.ResizeObserver === 'function') {
      const ro = new global.ResizeObserver(() => redraw());
      ro.observe(stage);
    }

    card.querySelector('[data-action="topology"]').addEventListener('click', () => {
      drawer.classList.toggle('open');
    });
    card.querySelector('[data-action="png"]').addEventListener('click', () => {
      const a = document.createElement('a');
      a.download = `${(spec.id || 'dpg-diagram').replace(/[^a-z0-9_-]/gi, '_')}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    });

    if (tokens.length > 0) {
      verifyActionTokens(tokens).then((validMap) => {
        const bEl = document.getElementById(badgeId);
        if (!bEl) return;
        const verifiedCount = tokens.filter((t) => validMap[t]).length;
        if (verifiedCount > 0) {
          bEl.className = 'dpg-token-badge verified';
          bEl.innerHTML = `<i class="ri-shield-check-fill"></i> Verified (${verifiedCount}/${tokens.length})`;
        } else {
          bEl.className = 'dpg-token-badge unverified';
          bEl.innerHTML = `<i class="ri-shield-line"></i> Unregistered Tag`;
        }
      });
    }
  }

  async function mountMermaidHost(hostEl) {
    if (!hostEl || hostEl.getAttribute('data-dpg-mounted') === '1') return;
    const code = decodeURIComponent(hostEl.getAttribute('data-mermaid') || '').trim();
    if (!code) return;
    hostEl.setAttribute('data-dpg-mounted', '1');

    const card = document.createElement('div');
    card.className = 'dpg-diagram-card';
    const renderBoxId = `dpgMermaid_${Math.random().toString(36).slice(2, 9)}`;
    card.innerHTML = `
      <div class="dpg-diagram-toolbar">
        <div class="dpg-diagram-title">
          <i class="ri-flow-chart" style="color:#60a5fa;"></i>
          <span>Mermaid Flowchart</span>
          <span class="dpg-token-badge verified"><i class="ri-markdown-line"></i> Auto-Formatted</span>
        </div>
        <div class="dpg-diagram-actions">
          <button type="button" class="dpg-diag-btn" data-action="copy"><i class="ri-file-copy-line"></i> Source</button>
        </div>
      </div>
      <div class="dpg-diagram-stage">
        <div id="${renderBoxId}" class="dpg-mermaid-render-box">
          <span style="font-size:0.82rem; color:#475569;">Rendering flowchart...</span>
        </div>
      </div>
    `;
    hostEl.innerHTML = '';
    hostEl.appendChild(card);

    card.querySelector('[data-action="copy"]').addEventListener('click', () => {
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
    });

    const ok = await ensureMermaidReady();
    const target = document.getElementById(renderBoxId);
    if (!target) return;

    if (ok && global.mermaid) {
      try {
        const uid = `mmd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const rendered = await global.mermaid.render(uid, code);
        target.innerHTML = rendered.svg;
        return;
      } catch (err) {
        console.warn('[DPGDiagramEngine] Mermaid SVG render fallback:', err);
      }
    }

    target.innerHTML = `<pre style="background:#0f172a; color:#f8fafc; padding:12px; border-radius:8px; width:100%; overflow:auto; margin:0;"><code>${escapeHtml(code)}</code></pre>`;
  }

  function mountAll(rootEl) {
    if (typeof document === 'undefined') return;
    injectDiagramStyles();
    const scope = rootEl && rootEl.querySelectorAll ? rootEl : document;

    // 1. Mount pre-parsed canvas hosts
    scope.querySelectorAll('.dpg-canvas-diagram-host:not([data-dpg-mounted="1"])').forEach(mountCanvasHost);

    // 2. Mount raw <dpg-diagram> / <block-diagram> placed directly inside standalone HTML pages
    scope.querySelectorAll('dpg-diagram:not([data-dpg-mounted="1"]), block-diagram:not([data-dpg-mounted="1"])').forEach((rawNode) => {
      const attrs = {};
      Array.from(rawNode.attributes || []).forEach((a) => {
        attrs[a.name.toLowerCase()] = a.value;
      });
      const spec = parseCustomDiagramMarkup(rawNode.innerHTML, attrs);
      rawNode.setAttribute('data-dpg-mounted', '1');
      const host = document.createElement('div');
      host.className = 'dpg-canvas-diagram-host';
      host.setAttribute('data-diagram-spec', encodeURIComponent(JSON.stringify(spec)));
      rawNode.replaceWith(host);
      mountCanvasHost(host);
    });

    // 3. Mount Mermaid hosts & raw .mermaid blocks
    scope.querySelectorAll('.dpg-mermaid-host:not([data-dpg-mounted="1"])').forEach(mountMermaidHost);
    scope.querySelectorAll('pre > code.language-mermaid').forEach((codeEl) => {
      const pre = codeEl.parentElement;
      if (!pre || pre.getAttribute('data-dpg-mounted') === '1') return;
      pre.setAttribute('data-dpg-mounted', '1');
      const host = document.createElement('div');
      host.className = 'dpg-mermaid-host';
      host.setAttribute('data-mermaid', encodeURIComponent(codeEl.textContent.trim()));
      pre.replaceWith(host);
      mountMermaidHost(host);
    });
  }

  /**
   * Quick Action Tag Generator for Generators (Assignment, Practical, Quiz)
   */
  function insertQuickDiagramTag(textareaId, tagKind, contextId) {
    const el = document.getElementById(textareaId);
    if (!el) return;
    const val = el.value || '';
    const existingIds = [...val.matchAll(/element-id=["']([^"']+)["']/gi)].map((m) => m[1]);
    const prevBlockId = existingIds.length ? existingIds[existingIds.length - 1] : 'blk_agent';
    const uniq = Math.random().toString(36).slice(2, 6);
    const kind = String(tagKind || 'Rectangle');
    const slug = kind.toLowerCase().replace(/[^a-z0-9]/g, '');
    const elementId = `blk_${slug}_${uniq}`;
    const arrowId = `arr_${uniq}`;

    const tokenId = issueDiagramTagToken({
      tagType: kind,
      elementId,
      destinationBlockId: prevBlockId,
      noaCount: 1,
      arrowPorts: { inlineOut: arrowId }
    });

    let snippet = '';
    if (kind === 'Mermaid') {
      snippet = `\n\`\`\`mermaid\nflowchart TD\n    A([User Enters Data]) --> B[Form Submit Triggered]\n    B --> C{Validate Input?}\n    C -- No --> D[Display Validation Error]\n    C -- Yes --> E[Process & Save Record]\n\`\`\`\n`;
    } else if (kind === 'BlockPreset') {
      const tokA = tokenId;
      snippet = `\n<dpg-diagram id="diag_${uniq}" title="Intelligent Agent Architecture" bg="#f4efe0" action-token-id="${tokA}">\n` +
        `  <Rectangle id="tag_know_${uniq}" element-id="blk_knowledge" destination-block-id="blk_agent" action-token-id="${tokA}" noa-count="1" inline-arrow-out-id="arr_know_out" arrow-type="orthogonal-down" bg="#fbd8bf" color="#0f172a">Knowledge</Rectangle>\n` +
        `  <Rectangle id="tag_algo_${uniq}" element-id="blk_algorithms" destination-block-id="blk_agent" action-token-id="${tokA}" noa-count="1" inline-arrow-out-id="arr_algo_out" arrow-type="straight" bg="#bfe4ee" color="#0f172a">Algorithms</Rectangle>\n` +
        `  <Rectangle id="tag_goal_${uniq}" element-id="blk_goals" destination-block-id="blk_agent" action-token-id="${tokA}" noa-count="1" inline-arrow-out-id="arr_goal_out" arrow-type="orthogonal-up" bg="#cee6b8" color="#0f172a">Goals</Rectangle>\n` +
        `  <Oval id="tag_agent_${uniq}" element-id="blk_agent" destination-block-id="blk_env" action-token-id="${tokA}" noa-count="5" top-arrow-in-id="arr_know_out" inline-arrow-in-id="arr_algo_out" bottom-arrow-in-id="arr_goal_out" inline-arrow-out-id="arr_actions_out" bg="#93b9e6" color="#0f172a">Agent</Oval>\n` +
        `  <Hexagon id="tag_env_${uniq}" element-id="blk_env" action-token-id="${tokA}" noa-count="2" inline-arrow-in-id="arr_actions_out" inline-arrow-out-id="arr_obs_out" bg="#cfc6e3" color="#0f172a">Environment</Hexagon>\n` +
        `  <ArrToDown id="tag_ad_${uniq}" element-id="blk_knowledge" destination-block-id="blk_agent" action-token-id="${tokA}" arrow-type="orthogonal-down" top-arrow-in-id="arr_know_out" inline-arrow-out-id="arr_know_out" noa-count="1" />\n` +
        `  <Arrow id="tag_act_${uniq}" element-id="blk_agent" destination-block-id="blk_env" action-token-id="${tokA}" arrow-type="straight" inline-arrow-out-id="arr_actions_out" inline-arrow-in-id="arr_actions_out" noa-count="1">Actions</Arrow>\n` +
        `  <Arrow id="tag_obs_${uniq}" element-id="blk_env" destination-block-id="blk_agent" action-token-id="${tokA}" arrow-type="straight" inline-arrow-out-id="arr_obs_out" inline-arrow-in-id="arr_obs_in" noa-count="1">Observations and Experiences</Arrow>\n` +
        `  <ArrToUp id="tag_au_${uniq}" element-id="blk_goals" destination-block-id="blk_agent" action-token-id="${tokA}" arrow-type="orthogonal-up" bottom-arrow-in-id="arr_goal_out" inline-arrow-out-id="arr_goal_out" noa-count="1" />\n` +
        `</dpg-diagram>\n`;
    } else if (kind === 'Arrow') {
      snippet = `<Arrow id="tag_${uniq}" element-id="${prevBlockId}" destination-block-id="${elementId}" action-token-id="${tokenId}" arrow-type="straight" inline-arrow-out-id="${arrowId}_out" inline-arrow-in-id="${arrowId}_in" noa-count="1">Flow Label</Arrow>`;
    } else if (kind === 'ArrToDown') {
      snippet = `<ArrToDown id="tag_${uniq}" element-id="${prevBlockId}" destination-block-id="${elementId}" action-token-id="${tokenId}" arrow-type="orthogonal-down" inline-arrow-out-id="${arrowId}_out" top-arrow-in-id="${arrowId}_top_in" noa-count="1" />`;
    } else if (kind === 'ArrToUp') {
      snippet = `<ArrToUp id="tag_${uniq}" element-id="${prevBlockId}" destination-block-id="${elementId}" action-token-id="${tokenId}" arrow-type="orthogonal-up" inline-arrow-out-id="${arrowId}_out" bottom-arrow-in-id="${arrowId}_bot_in" noa-count="1" />`;
    } else {
      const defaults = {
        Rectangle: { bg: '#fbd8bf', color: '#0f172a', label: 'Block Title' },
        Oval: { bg: '#93b9e6', color: '#0f172a', label: 'Process / Agent' },
        Hexagon: { bg: '#cfc6e3', color: '#0f172a', label: 'Environment / Module' },
        Diamond: { bg: '#fde68a', color: '#0f172a', label: 'Condition?' },
        Circle: { bg: '#bfe4ee', color: '#0f172a', label: 'Node' }
      };
      const d = defaults[kind] || defaults.Rectangle;
      const openContainerIfEmpty = !/<dpg-diagram/i.test(val)
        ? `\n<dpg-diagram id="diag_${uniq}" title="Block Diagram" bg="#f4efe0" action-token-id="${tokenId}">\n  `
        : `\n  `;
      const closeContainerIfEmpty = !/<dpg-diagram/i.test(val) ? `\n</dpg-diagram>\n` : `\n`;
      snippet = `${openContainerIfEmpty}<${kind} id="tag_${uniq}" element-id="${elementId}" destination-block-id="" action-token-id="${tokenId}" arrow-type="straight" noa-count="1" inline-arrow-out-id="${arrowId}_out" inline-arrow-in-id="${arrowId}_in" bg="${d.bg}" color="${d.color}">${d.label}</${kind}>${closeContainerIfEmpty}`;
    }

    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    el.value = val.substring(0, start) + snippet + val.substring(end);
    el.focus();
    el.selectionStart = el.selectionEnd = start + snippet.length;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    if (contextId && typeof global.DPGDiagramEngine?.mountAll === 'function') {
      setTimeout(() => global.DPGDiagramEngine.mountAll(document), 60);
    }
  }

  function renderQuickButtonsHtml(textareaId, contextId) {
    const tId = escapeHtml(textareaId);
    const cId = escapeHtml(contextId || '');
    return `
      <div class="dpg-palette-divider">
        <span class="dpg-palette-group-label"><i class="ri-shape-2-line"></i> Diagrams &amp; Shapes:</span>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#fdba74; border-color:rgba(251,186,116,0.35); background:rgba(251,186,116,0.08);" onclick="window.insertDiagramQuickTag('${tId}', 'Rectangle', '${cId}')" title="Insert Rectangle Tag (<Rectangle>)"><i class="ri-rectangle-line"></i> Rectangle</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#93c5fd; border-color:rgba(147,197,253,0.35); background:rgba(147,197,253,0.08);" onclick="window.insertDiagramQuickTag('${tId}', 'Oval', '${cId}')" title="Insert Oval Tag (<Oval>)"><i class="ri-checkbox-blank-circle-line"></i> Oval</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#c4b5fd; border-color:rgba(196,181,253,0.35); background:rgba(196,181,253,0.08);" onclick="window.insertDiagramQuickTag('${tId}', 'Hexagon', '${cId}')" title="Insert Hexagon Tag (<Hexagon>)"><i class="ri-hexagon-line"></i> Hexagon</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#fde047; border-color:rgba(253,224,71,0.35); background:rgba(253,224,71,0.08);" onclick="window.insertDiagramQuickTag('${tId}', 'Diamond', '${cId}')" title="Insert Decision Diamond Tag (<Diamond>)"><i class="ri-diamond-line"></i> Diamond</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#67e8f9; border-color:rgba(103,232,249,0.35); background:rgba(103,232,249,0.08);" onclick="window.insertDiagramQuickTag('${tId}', 'Arrow', '${cId}')" title="Insert Connector Arrow (<Arrow>)"><i class="ri-arrow-right-line"></i> Arrow</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#6ee7b7; border-color:rgba(110,231,183,0.35); background:rgba(110,231,183,0.08);" onclick="window.insertDiagramQuickTag('${tId}', 'ArrToDown', '${cId}')" title="Insert Top-In Downward Orthogonal Arrow (<ArrToDown>)"><i class="ri-corner-right-down-line"></i> ArrToDown</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#86efac; border-color:rgba(134,239,172,0.35); background:rgba(134,239,172,0.08);" onclick="window.insertDiagramQuickTag('${tId}', 'ArrToUp', '${cId}')" title="Insert Bottom-In Upward Orthogonal Arrow (<ArrToUp>)"><i class="ri-corner-right-up-line"></i> ArrToUp</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#f472b6; border-color:rgba(244,114,182,0.35); background:rgba(244,114,182,0.1);" onclick="window.insertDiagramQuickTag('${tId}', 'Mermaid', '${cId}')" title="Insert Mermaid Flowchart Block"><i class="ri-flow-chart"></i> Mermaid</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#a5b4fc; border-color:rgba(99,102,241,0.45); background:rgba(99,102,241,0.16);" onclick="window.insertDiagramQuickTag('${tId}', 'BlockPreset', '${cId}')" title="Insert Full Agent-Environment Block Diagram Preset"><i class="ri-layout-grid-line"></i> Block Preset</button>
        <a href="/overview/index.html#module-13" target="_blank" style="margin-left:auto; font-size:0.7rem; color:#93c5fd; text-decoration:none; display:inline-flex; align-items:center; gap:3px;" title="Read Block Diagram Formatting Docs"><i class="ri-book-2-line"></i> Diagram Docs</a>
      </div>
    `;
  }

  global.insertDiagramQuickTag = insertQuickDiagramTag;
  global.renderDiagramQuickButtonsHtml = renderQuickButtonsHtml;
  global.DPGDiagramEngine = {
    preFormatRichMarkup,
    parseCustomDiagramMarkup,
    computeDiagramLayout,
    renderDiagramToCanvas,
    mountAll,
    verifyActionTokens,
    issueDiagramTagToken,
    insertQuickDiagramTag,
    renderQuickButtonsHtml
  };

  if (typeof document !== 'undefined') {
    const startObserver = () => {
      injectDiagramStyles();
      mountAll(document);
      if (typeof global.MutationObserver === 'function' && document.body) {
        const obs = new global.MutationObserver(() => {
          clearTimeout(mountDebounceTimer);
          mountDebounceTimer = setTimeout(() => mountAll(document), 45);
        });
        obs.observe(document.body, { childList: true, subtree: true });
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startObserver);
    } else {
      startObserver();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.DPGDiagramEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
