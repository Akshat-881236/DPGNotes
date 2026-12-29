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
    'roundedrect', 'dpg-rounded-rect', 'rounded-rect',
    'oval', 'dpg-oval',
    'hexagon', 'dpg-hexagon',
    'diamond', 'dpg-diamond',
    'circle', 'dpg-circle',
    'parallelogram', 'dpg-parallelogram',
    'cylinder', 'dpg-cylinder',
    'database', 'dpg-database',
    'trapezoid', 'dpg-trapezoid',
    'triangle', 'dpg-triangle',
    'cloud', 'dpg-cloud',
    'document', 'dpg-document',
    'note', 'dpg-note',
    'actor', 'dpg-actor',
    'group', 'dpg-group', 'layer', 'dpg-layer',
    'entity', 'dpg-entity',
    'weakentity', 'dpg-weak-entity', 'weak-entity',
    'attribute', 'dpg-attribute',
    'keyattribute', 'dpg-key-attribute', 'key-attribute',
    'multivaluedattribute', 'dpg-multivalued-attribute', 'multivalued-attribute',
    'derivedattribute', 'dpg-derived-attribute', 'derived-attribute',
    'relationship', 'dpg-relationship',
    'weakrelationship', 'dpg-weak-relationship', 'weak-relationship',
    'image', 'dpg-image', 'audio', 'dpg-audio', 'video', 'dpg-video', 'media', 'dpg-media'
  ]);

  const SEMANTIC_TAG_CATALOG = [
    { category: 'Education & School', bg: '#bfe4ee', shape: 'RoundedRect', items: [['School','🏫'],['College','🏛️'],['University','🎓'],['Classroom','🧑‍🏫'],['Library','📚'],['Laboratory','🔬'],['Hostel','🛏️'],['Auditorium','🎭'],['Playground','⚽'],['Canteen','🍽️']] },
    { category: 'People & Roles', bg: '#fbd8bf', shape: 'RoundedRect', items: [['Teacher','👩‍🏫'],['Student','🧑‍🎓'],['Principal','👔'],['Professor','🎓'],['Doctor','🩺'],['Engineer','⚙️'],['Developer','💻'],['Designer','🎨'],['Manager','📋'],['Librarian','📖']] },
    { category: 'Books & Study', bg: '#fde68a', shape: 'Document', items: [['Book','📕'],['Notebook','📓'],['Textbook','📘'],['Journal','📰'],['Dictionary','📙'],['Magazine','🗞️'],['Paper','📄'],['Exam','📝'],['Syllabus','📑'],['Certificate','📜']] },
    { category: 'Animals & Pets', bg: '#cee6b8', shape: 'Oval', items: [['Dog','🐶'],['Cat','🐱'],['Lion','🦁'],['Tiger','🐯'],['Elephant','🐘'],['Horse','🐴'],['Bird','🐦'],['Fish','🐟'],['Rabbit','🐰'],['Deer','🦌']] },
    { category: 'Vehicles & Transport', bg: '#cfc6e3', shape: 'RoundedRect', items: [['Car','🚗'],['Bus','🚌'],['Train','🚆'],['Airplane','✈️'],['Bicycle','🚲'],['Motorcycle','🏍️'],['Ship','🚢'],['Truck','🚚'],['Rocket','🚀'],['Ambulance','🚑']] },
    { category: 'Computing & Hardware', bg: '#e2e8f0', shape: 'Rectangle', items: [['Server','🖥️'],['Computer','💻'],['Laptop','💻'],['CPU','🔲'],['GPU','🎞️'],['RAM','🧬'],['Router','📡'],['Switch','🔀'],['Firewall','🧱'],['Keyboard','⌨️']] },
    { category: 'Cloud & DevOps', bg: '#bfe4ee', shape: 'Cloud', items: [['CloudNode','☁️'],['Container','📦'],['Cluster','🕸️'],['LoadBalancer','⚖️'],['Gateway','🚪'],['Microservice','🧩'],['Webhook','🪝'],['Pipeline','🔧'],['Registry','🗂️'],['CDN','🌐']] },
    { category: 'Data & Storage', bg: '#cee6b8', shape: 'Cylinder', items: [['Table','📊'],['Schema','🗃️'],['Index','🔍'],['Cache','⚡'],['Queue','📥'],['Bucket','🪣'],['Warehouse','🏭'],['Stream','🌊'],['Backup','💾'],['Ledger','📒']] },
    { category: 'AI & Algorithms', bg: '#cfc6e3', shape: 'Hexagon', items: [['NeuralNet','🧠'],['Agent','🤖'],['Model','📐'],['Dataset','📂'],['DFSNode','🌲'],['BFSNode','📶'],['TreeNode','🌿'],['Heuristic','🧭'],['Tokenizer','🔤'],['Classifier','🏷️']] },
    { category: 'Medical & Health', bg: '#fecaca', shape: 'RoundedRect', items: [['Hospital','🏥'],['Clinic','🩺'],['Pharmacy','💊'],['Patient','🧑‍🦽'],['Nurse','👩‍⚕️'],['Vaccine','💉'],['Medicine','🧪'],['Scanner','🩻'],['Heart','❤️'],['Stethoscope','🩺']] },
    { category: 'Finance & Banking', bg: '#fde68a', shape: 'RoundedRect', items: [['Bank','🏦'],['Wallet','👛'],['Vault','🔐'],['Invoice','🧾'],['Receipt','📃'],['Coin','🪙'],['Card','💳'],['Loan','💰'],['Tax','🏛️'],['Budget','📈']] },
    { category: 'E-Commerce & Retail', bg: '#fbd8bf', shape: 'RoundedRect', items: [['Store','🏪'],['Cart','🛒'],['Order','📦'],['Product','🏷️'],['Catalog','📖'],['Checkout','💵'],['Shipment','🚚'],['Coupon','🎟️'],['Review','⭐'],['Vendor','🤝']] },
    { category: 'Buildings & Places', bg: '#e2e8f0', shape: 'Rectangle', items: [['House','🏠'],['Office','🏢'],['Factory','🏭'],['Mall','🏬'],['Airport','🛫'],['Station','🚉'],['Hotel','🏨'],['Museum','🏛️'],['Temple','🛕'],['Stadium','🏟️']] },
    { category: 'Nature & Environment', bg: '#cee6b8', shape: 'Oval', items: [['Tree','🌳'],['Forest','🌲'],['River','🏞️'],['Ocean','🌊'],['Mountain','⛰️'],['Sun','☀️'],['Rain','🌧️'],['Soil','🌱'],['Flower','🌸'],['Leaf','🍃']] },
    { category: 'Food & Kitchen', bg: '#fde68a', shape: 'Circle', items: [['Apple','🍎'],['Bread','🍞'],['Milk','🥛'],['Coffee','☕'],['Tea','🍵'],['Rice','🍚'],['Fruit','🍇'],['Vegetable','🥕'],['Kitchen','🍳'],['Plate','🍽️']] },
    { category: 'Communication & Media', bg: '#bfe4ee', shape: 'RoundedRect', items: [['Phone','📱'],['Email','📧'],['Chat','💬'],['Message','✉️'],['Notification','🔔'],['Broadcast','📻'],['Podcast','🎙️'],['Camera','📷'],['Microphone','🎤'],['Speaker','🔊']] },
    { category: 'Security & Auth', bg: '#fecaca', shape: 'Hexagon', items: [['Lock','🔒'],['Key','🔑'],['Shield','🛡️'],['Token','🎫'],['Passport','🛂'],['Badge','🪪'],['FirewallNode','🧱'],['AuditLog','📜'],['Alert','🚨'],['Biometric','🧬']] },
    { category: 'Sports & Games', bg: '#fbd8bf', shape: 'Circle', items: [['Ball','⚽'],['Bat','🏏'],['Trophy','🏆'],['Medal','🥇'],['Team','👥'],['Coach','🧢'],['Referee','🏁'],['Scoreboard','📟'],['Arena','🏟️'],['Chess','♟️']] },
    { category: 'Tools & Office', bg: '#e2e8f0', shape: 'Rectangle', items: [['Pen','🖊️'],['Pencil','✏️'],['Ruler','📏'],['Scissors','✂️'],['Hammer','🔨'],['Wrench','🔧'],['Clock','⏰'],['Calendar','📅'],['Folder','📁'],['Clip','📎']] },
    { category: 'Music & Arts', bg: '#cfc6e3', shape: 'Oval', items: [['Guitar','🎸'],['Piano','🎹'],['Drum','🥁'],['Violin','🎻'],['Flute','🎶'],['Stage','🎤'],['Canvas','🖼️'],['Brush','🖌️'],['Palette','🎨'],['Sculpture','🗿']] },
    { category: 'Science & Space', bg: '#bfe4ee', shape: 'Hexagon', items: [['Atom','⚛️'],['Molecule','🧬'],['Cell','🦠'],['DNA','🧬'],['Planet','🪐'],['Star','⭐'],['Galaxy','🌌'],['Telescope','🔭'],['Magnet','🧲'],['Prism','🔺']] },
    { category: 'Government & Law', bg: '#fde68a', shape: 'Rectangle', items: [['Court','⚖️'],['Judge','👨‍⚖️'],['Lawyer','💼'],['Law','📘'],['Constitution','📜'],['Parliament','🏛️'],['Police','🚓'],['Visa','🛂'],['Permit','🪪'],['Contract','✍️']] }
  ];

  const SEMANTIC_TAG_MAP = new Map();
  SEMANTIC_TAG_CATALOG.forEach((cat) => {
    cat.items.forEach(([tag, icon]) => {
      const lower = tag.toLowerCase();
      SEMANTIC_TAG_MAP.set(lower, { tag, icon, bg: cat.bg, shape: cat.shape, category: cat.category });
      SHAPE_TAGS.add(lower);
      SHAPE_TAGS.add(`dpg-${lower}`);
    });
  });

  const ARROW_TAGS = new Set([
    'arrow', 'dpg-arrow',
    'arrtodown', 'dpg-arr-to-down', 'arr-to-down',
    'arrtoup', 'dpg-arr-to-up', 'arr-to-up'
  ]);

  const CONTAINER_TAGS = new Set(['dpg-diagram', 'block-diagram', 'blockdiagram', 'dpg-mindmap', 'mind-map']);
  const IMAGE_CACHE = new Map();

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
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        flex: 1 1 160px;
        min-width: 0;
        font-weight: 700;
        color: #f8fafc;
        line-height: 1.25;
      }
      .dpg-diagram-title-text {
        word-break: normal;
        overflow-wrap: break-word;
      }
      .dpg-diagram-actions {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }
      .dpg-diag-pan-controls {
        display: none;
        align-items: center;
        gap: 3px;
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 7px;
        padding: 2px 4px;
      }
      .dpg-diag-pan-controls.active {
        display: inline-flex;
      }
      .dpg-pan-btn {
        background: rgba(255, 255, 255, 0.08);
        color: #e2e8f0;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 4px;
        width: 22px;
        height: 22px;
        padding: 0;
        font-size: 0.72rem;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .dpg-pan-btn:hover {
        background: rgba(56, 189, 248, 0.28);
        color: #ffffff;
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
        white-space: nowrap;
        flex-shrink: 0;
        background: rgba(148, 163, 184, 0.18);
        color: #cbd5e1;
        border: 1px solid rgba(148, 163, 184, 0.28);
      }
      @media (max-width: 520px) {
        .dpg-diagram-stage {
          padding: 8px;
        }
        .dpg-diagram-toolbar {
          padding: 7px 10px;
          gap: 6px;
        }
        .dpg-diagram-title {
          flex: 1 1 100%;
        }
        .dpg-diagram-actions {
          width: 100%;
          justify-content: space-between;
        }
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
        overflow: hidden;
        box-sizing: border-box;
      }
      .dpg-diagram-stage.is-pannable {
        display: block;
        overflow: auto;
        max-height: 430px;
        cursor: grab;
        touch-action: pan-x pan-y;
        -webkit-overflow-scrolling: touch;
        user-select: none;
        scrollbar-width: thin;
        scrollbar-color: rgba(100, 116, 139, 0.6) rgba(15, 23, 42, 0.12);
      }
      .dpg-diagram-stage.is-pannable.is-dragging {
        cursor: grabbing;
      }
      .dpg-diagram-stage canvas {
        display: block;
        max-width: 100%;
        height: auto;
        margin: 0 auto;
      }
      .dpg-diagram-stage.is-pannable canvas {
        max-width: none;
        margin: 0;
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
      .dpg-slide-controls {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.28);
        border-radius: 7px;
        padding: 2px 5px;
      }
      .dpg-slide-counter {
        font-size: 0.7rem;
        font-weight: 700;
        color: #cbd5e1;
        padding: 0 4px;
        white-space: nowrap;
      }
      .dpg-slide-btn {
        background: rgba(255, 255, 255, 0.08);
        color: #e2e8f0;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 4px;
        height: 22px;
        min-width: 22px;
        padding: 0 5px;
        font-size: 0.72rem;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 3px;
        cursor: pointer;
      }
      .dpg-slide-btn:hover {
        background: rgba(56, 189, 248, 0.28);
        color: #ffffff;
      }
      .dpg-slide-btn.is-paused {
        background: rgba(245, 158, 11, 0.25);
        border-color: rgba(245, 158, 11, 0.5);
        color: #fde68a;
      }
      .dpg-media-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        padding: 10px 14px;
        background: rgba(15, 23, 42, 0.05);
        border-top: 1px solid rgba(148, 163, 184, 0.25);
      }
      .dpg-media-item {
        display: flex;
        flex-direction: column;
        gap: 4px;
        background: rgba(255, 255, 255, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 8px;
        padding: 8px 10px;
        max-width: 280px;
        font-size: 0.75rem;
        color: #0f172a;
      }
      .dpg-media-item audio,
      .dpg-media-item video {
        max-width: 100%;
        border-radius: 6px;
      }
      @media print {
        .dpg-slide-controls,
        .dpg-media-strip {
          display: none !important;
        }
        .dpg-diagram-card {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
          box-shadow: none !important;
          overflow: visible !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .dpg-diagram-actions,
        .dpg-diag-pan-controls,
        .dpg-diag-pan-controls.active,
        .dpg-diag-btn {
          display: none !important;
        }
        .dpg-diagram-stage,
        .dpg-diagram-stage.is-pannable {
          display: flex !important;
          justify-content: center !important;
          align-items: center !important;
          overflow: visible !important;
          max-height: none !important;
          height: auto !important;
          padding: 10px !important;
          cursor: default !important;
        }
        .dpg-diagram-stage canvas,
        .dpg-diagram-stage.is-pannable canvas {
          max-width: 100% !important;
          max-height: 205mm !important;
          width: auto !important;
          height: auto !important;
          object-fit: contain !important;
          margin: 0 auto !important;
        }
        .dpg-mermaid-render-box {
          overflow: visible !important;
        }
        .dpg-mermaid-render-box svg {
          max-width: 100% !important;
          max-height: 205mm !important;
          width: auto !important;
          height: auto !important;
        }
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
    if (clean === 'roundedrect' || clean === 'rounded-rect') return 'RoundedRect';
    if (clean === 'oval') return 'Oval';
    if (clean === 'hexagon') return 'Hexagon';
    if (clean === 'diamond') return 'Diamond';
    if (clean === 'circle') return 'Circle';
    if (clean === 'parallelogram') return 'Parallelogram';
    if (clean === 'cylinder' || clean === 'database') return 'Cylinder';
    if (clean === 'trapezoid') return 'Trapezoid';
    if (clean === 'triangle') return 'Triangle';
    if (clean === 'cloud') return 'Cloud';
    if (clean === 'document') return 'Document';
    if (clean === 'note') return 'Note';
    if (clean === 'actor') return 'Actor';
    if (clean === 'group' || clean === 'layer') return 'Group';
    if (clean === 'entity') return 'Entity';
    if (clean === 'weakentity' || clean === 'weak-entity') return 'WeakEntity';
    if (clean === 'attribute') return 'Attribute';
    if (clean === 'keyattribute' || clean === 'key-attribute') return 'KeyAttribute';
    if (clean === 'multivaluedattribute' || clean === 'multivalued-attribute') return 'MultivaluedAttribute';
    if (clean === 'derivedattribute' || clean === 'derived-attribute') return 'DerivedAttribute';
    if (clean === 'relationship') return 'Relationship';
    if (clean === 'weakrelationship' || clean === 'weak-relationship') return 'WeakRelationship';
    if (clean === 'image' || clean === 'audio' || clean === 'video' || clean === 'media') return 'Media';
    if (SEMANTIC_TAG_MAP.has(clean)) return SEMANTIC_TAG_MAP.get(clean).shape;
    return 'Rectangle';
  }

  function extractSlidesFromMarkup(innerMarkup) {
    const slides = [];
    const slideRe = /<\s*(dpg-slide|slide|diagram-slide)\b([^>]*)>([\s\S]*?)<\s*\/\s*\1\s*>/gi;
    let m;
    while ((m = slideRe.exec(innerMarkup)) !== null) {
      slides.push({ attrs: parseTagAttributes(m[2] || ''), body: m[3] || '' });
    }
    if (slides.length > 0) return slides;

    const nestedRe = /<\s*(dpg-diagram|block-diagram|blockdiagram)\b([^>]*)>([\s\S]*?)<\s*\/\s*\1\s*>/gi;
    while ((m = nestedRe.exec(innerMarkup)) !== null) {
      slides.push({ attrs: parseTagAttributes(m[2] || ''), body: m[3] || '' });
    }
    return slides.length > 1 ? slides : null;
  }

  /**
   * Parses custom DPGNotes diagram tags from raw HTML/markup string safely (handling self-closing <Rectangle .../>).
   */
  function parseCustomDiagramMarkup(innerMarkup, containerAttrs = {}) {
    const multiSlides = extractSlidesFromMarkup(innerMarkup);
    if (multiSlides && multiSlides.length > 1) {
      const parsedSlides = multiSlides.map((s, idx) => {
        const mergedAttrs = {
          ...containerAttrs,
          ...s.attrs,
          title: s.attrs.title || `${containerAttrs.title || 'DPGNotes Block Diagram'} (${idx + 1}/${multiSlides.length})`
        };
        return parseSingleDiagramMarkup(s.body, mergedAttrs);
      });
      return {
        ...parsedSlides[0],
        autoplay: containerAttrs.autoplay !== 'false',
        interval: Math.max(1500, Number(containerAttrs.interval || 7000)),
        slides: parsedSlides
      };
    }
    return parseSingleDiagramMarkup(innerMarkup, containerAttrs);
  }

  function parseSingleDiagramMarkup(innerMarkup, containerAttrs = {}) {
    const nodes = [];
    const edges = [];
    const tagRe = /<\s*([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?)(?:\/\s*>|>([\s\S]*?)<\s*\/\s*\1\s*>)/gi;
    let m;
    let orderIdx = 0;

    while ((m = tagRe.exec(innerMarkup)) !== null) {
      const rawTag = m[1];
      const tagLower = rawTag.toLowerCase();
      const attrs = parseTagAttributes(m[2] || '');
      const rawBody = m[3] || '';
      const imgChildMatch = rawBody.match(/<\s*img\b[^>]*src\s*=\s*["']([^"']+)["'][^>]*>/i);
      const audioChildMatch = rawBody.match(/<\s*audio\b[^>]*src\s*=\s*["']([^"']+)["'][^>]*>/i);
      const videoChildMatch = rawBody.match(/<\s*video\b[^>]*src\s*=\s*["']([^"']+)["'][^>]*>/i);
      const bodyText = decodeHtmlEntities(rawBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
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
      const rawTagClean = tagLower.replace(/^dpg-/, '');
      const imgSrc = attrs.img || attrs.image || (rawTagClean === 'image' ? attrs.src : '') || (imgChildMatch ? imgChildMatch[1] : '');
      const audioSrc = attrs.audio || (rawTagClean === 'audio' ? attrs.src : '') || (audioChildMatch ? audioChildMatch[1] : '');
      const videoSrc = attrs.video || (rawTagClean === 'video' ? attrs.src : '') || (videoChildMatch ? videoChildMatch[1] : '');
      const mediaType = attrs['media-type'] || (videoSrc ? 'video' : audioSrc ? 'audio' : imgSrc ? 'image' : '');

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
        height: attrs.height !== undefined ? Number(attrs.height) : null,
        area: attrs.area !== undefined ? Number(attrs.area) : null,
        scale: attrs.scale !== undefined ? Number(attrs.scale) : null,
        size: attrs.size ? String(attrs.size).toLowerCase().trim() : '',
        arrowLength: attrs['arrow-length'] !== undefined ? Number(attrs['arrow-length']) : (attrs.length !== undefined ? Number(attrs.length) : null),
        gap: attrs.gap !== undefined ? Number(attrs.gap) : null,
        lineStyle: attrs['line-style'] || attrs['stroke-dash'] || '',
        strokeWidth: attrs['stroke-width'] !== undefined ? Number(attrs['stroke-width']) : null,
        radius: attrs.radius !== undefined ? Number(attrs.radius) : (attrs.rx !== undefined ? Number(attrs.rx) : null),
        sublabel: attrs.sublabel || '',
        badge: attrs.badge || '',
        opacity: attrs.opacity !== undefined ? Number(attrs.opacity) : 1,
        rotate: attrs.rotate !== undefined ? Number(attrs.rotate) : (attrs.angle !== undefined ? Number(attrs.angle) : 0),
        flipX: attrs['flip-x'] === 'true' || attrs.flipx === 'true',
        flipY: attrs['flip-y'] === 'true' || attrs.flipy === 'true',
        scaleX: attrs['scale-x'] !== undefined ? Number(attrs['scale-x']) : 1,
        scaleY: attrs['scale-y'] !== undefined ? Number(attrs['scale-y']) : 1,
        skewX: attrs['skew-x'] !== undefined ? Number(attrs['skew-x']) : 0,
        skewY: attrs['skew-y'] !== undefined ? Number(attrs['skew-y']) : 0,
        gradient: attrs.gradient || '',
        shadow: attrs.shadow !== 'false',
        portFrom: (attrs['port-from'] || attrs.fromport || '').toLowerCase(),
        portTo: (attrs['port-to'] || attrs.toport || '').toLowerCase(),
        curveOffset: attrs['curve-offset'] !== undefined ? Number(attrs['curve-offset']) : (attrs.curve !== undefined ? Number(attrs.curve) : null),
        zIndex: attrs['z-index'] !== undefined ? Number(attrs['z-index']) : 0,
        semanticIcon: SEMANTIC_TAG_MAP.has(rawTagClean) ? SEMANTIC_TAG_MAP.get(rawTagClean).icon : '',
        semanticDefaultBg: SEMANTIC_TAG_MAP.has(rawTagClean) ? SEMANTIC_TAG_MAP.get(rawTagClean).bg : '',
        img: imgSrc,
        audio: audioSrc,
        video: videoSrc,
        mediaType
      };
      if (!baseItem.bg && baseItem.semanticDefaultBg) baseItem.bg = baseItem.semanticDefaultBg;
      if (baseItem.semanticIcon && !String(baseItem.label || '').startsWith(baseItem.semanticIcon)) {
        baseItem.label = `${baseItem.semanticIcon} ${baseItem.label}`;
      }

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
      colGap: containerAttrs['col-gap'] !== undefined ? Number(containerAttrs['col-gap']) : (containerAttrs.gap !== undefined ? Number(containerAttrs.gap) : null),
      responsive: containerAttrs.responsive ? String(containerAttrs.responsive).toLowerCase() : 'auto',
      mode: (containerAttrs.mode || (containerAttrs.mindmap === 'true' ? 'mindmap' : '')).toLowerCase(),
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

    // 3. Transform <dpg-diagram>, <block-diagram>, or <dpg-mindmap> blocks
    content = content.replace(/<\s*(dpg-diagram|block-diagram|BlockDiagram|dpg-mindmap|mind-map)\b([^>]*)>([\s\S]*?)<\s*\/\s*\1\s*>/gi, function (_, tag, attrStr, inner) {
      const attrs = parseTagAttributes(attrStr);
      if (/mind/i.test(tag) && !attrs.mode) attrs.mode = 'mindmap';
      const spec = parseCustomDiagramMarkup(inner, attrs);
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

  function estimateTextWidthPx(str, fontSize = 14) {
    return String(str || '').length * fontSize * 0.56;
  }

  function wrapLabelLines(text, maxLineW, fontSize = 14, ctx = null) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let cur = '';
    const measure = (s) => {
      if (ctx) {
        ctx.save();
        ctx.font = `600 ${fontSize}px 'Outfit', 'Georgia', serif`;
        const w = ctx.measureText(s).width;
        ctx.restore();
        return w;
      }
      return estimateTextWidthPx(s, fontSize);
    };
    for (const word of words) {
      const test = cur ? cur + ' ' + word : word;
      if (measure(test) > maxLineW && cur) {
        lines.push(cur);
        cur = word;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function computeNodeDimensions(n, fontSize = 14, ctx = null) {
    const defaultAspect = {
      Rectangle: 2.55,
      RoundedRect: 2.45,
      Oval: 1.92,
      Hexagon: 2.02,
      Diamond: 1.75,
      Circle: 1.0,
      Parallelogram: 2.35,
      Cylinder: 1.65,
      Trapezoid: 2.25,
      Triangle: 1.35,
      Cloud: 1.95,
      Document: 2.1,
      Note: 2.1,
      Actor: 1.15,
      Group: 2.6,
      Entity: 2.45,
      WeakEntity: 2.45,
      Attribute: 1.95,
      KeyAttribute: 1.95,
      MultivaluedAttribute: 1.95,
      DerivedAttribute: 1.95,
      Relationship: 1.85,
      WeakRelationship: 1.85,
      Media: 1.9
    };
    const baseAreas = {
      Rectangle: 7400,
      RoundedRect: 7800,
      Oval: 14600,
      Hexagon: 16200,
      Diamond: 12200,
      Circle: 8400,
      Parallelogram: 9000,
      Cylinder: 9600,
      Trapezoid: 9200,
      Triangle: 9400,
      Cloud: 12000,
      Document: 9000,
      Note: 8800,
      Actor: 8600,
      Group: 11000,
      Entity: 7400,
      WeakEntity: 7800,
      Attribute: 8200,
      KeyAttribute: 8400,
      MultivaluedAttribute: 8600,
      DerivedAttribute: 8400,
      Relationship: 11200,
      WeakRelationship: 11600,
      Media: 12800
    };
    const sizeMultMap = { xs: 0.76, sm: 0.88, md: 1.0, lg: 1.24, xl: 1.48 };
    const sizeMult = (n.scale && isFinite(n.scale) && n.scale > 0)
      ? n.scale
      : (sizeMultMap[n.size] || 1.0);

    const aspect = defaultAspect[n.shape] || 2.1;
    let targetW, targetH;
    if (n.width && n.height && isFinite(n.width) && isFinite(n.height)) {
      return { w: Math.round(Number(n.width)), h: Math.round(Number(n.height)) };
    }
    if (n.area && isFinite(n.area) && n.area > 400) {
      targetW = Math.sqrt(n.area * aspect);
      targetH = Math.sqrt(n.area / aspect);
    } else if (n.width) {
      targetW = n.width;
      targetH = Math.max(46, Math.round(n.width / aspect));
    } else if (n.height) {
      targetH = n.height;
      targetW = Math.max(88, Math.round(n.height * aspect));
    } else {
      const area = (baseAreas[n.shape] || 8200) * sizeMult;
      targetW = Math.sqrt(area * aspect);
      targetH = Math.sqrt(area / aspect);
    }

    // Content-aware expansion: guarantee text fits comfortably inside shape area
    const lines = wrapLabelLines(n.label, Math.max(120, targetW - 28), fontSize, ctx);
    const maxLineW = lines.reduce((mx, ln) => {
      const lw = ctx ? (() => {
        ctx.save();
        ctx.font = `600 ${fontSize}px 'Outfit', 'Georgia', serif`;
        const w = ctx.measureText(ln).width;
        ctx.restore();
        return w;
      })() : estimateTextWidthPx(ln, fontSize);
      return Math.max(mx, lw);
    }, 0);
    const insetPad = (n.shape === 'Hexagon' || n.shape === 'Oval' || n.shape === 'Diamond' || n.shape === 'Cloud') ? 48 : 32;
    const extraImgH = n.img ? 58 : 0;
    const extraSubH = n.sublabel ? 24 : 0;
    const minContentH = Math.max(44, lines.length * (fontSize + 5) + ((n.shape === 'Oval' || n.shape === 'Hexagon' || n.shape === 'Diamond') ? 38 : 22) + extraImgH + extraSubH);

    const w = Math.round(Math.max(targetW, maxLineW + insetPad, n.img ? 136 : 0));
    const h = Math.round(Math.max(targetH, minContentH));
    return { w, h };
  }

  /**
   * Auto-layout solver calculating area-proportionate shapes, gap clearances, and Desktop/Tablet/Mobile responsive layout.
   */
  function computeDiagramLayout(spec, hostWidth, ctx = null) {
    const nodes = spec.nodes || [];
    const edges = spec.edges || [];
    const nodeMap = new Map();
    nodes.forEach((n) => nodeMap.set(n.elementId, n));

    const hasExplicitCoords = spec.mode !== 'mindmap' && nodes.some((n) => n.x !== null && n.y !== null && isFinite(n.x) && isFinite(n.y));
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

      const dfsState = new Map();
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

    const availW = Math.max(180, Number(hostWidth) || 720);
    const isSmallDevice = availW < 580;
    const baseFontSize = isSmallDevice ? 13.5 : 14.5;
    const edgeFontSize = isSmallDevice ? 12.5 : 13;

    const sizedDims = new Map();
    nodes.forEach((n) => sizedDims.set(n.elementId, computeNodeDimensions(n, baseFontSize, ctx)));

    const numCols = Math.max(1, ...Array.from(colMap.values(), (v) => v + 1));
    // Only use explicit top-down flow when requested via direction="TD"; on small screens use crisp pannable canvas instead of squashing
    const useVerticalFlow = !hasExplicitCoords && spec.direction === 'TD';

    const padX = 42;
    const padY = 40;
    const placed = new Map();
    let logicalW, logicalH, layoutScale = 1, isPannable = false;

    const defaultBgMap = {
      Rectangle: '#fbd8bf',
      Oval: '#93b9e6',
      Hexagon: '#cfc6e3',
      Diamond: '#fde68a',
      Circle: '#bfe4ee',
      Parallelogram: '#cee6b8',
      Cylinder: '#e2e8f0'
    };

    if (hasExplicitCoords) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      nodes.forEach((n) => {
        const dim = sizedDims.get(n.elementId) || { w: 140, h: 56 };
        const px = Number(n.x) || 0;
        const py = Number(n.y) || 0;
        minX = Math.min(minX, px - dim.w / 2);
        maxX = Math.max(maxX, px + dim.w / 2);
        minY = Math.min(minY, py - dim.h / 2);
        maxY = Math.max(maxY, py + dim.h / 2);
      });
      if (!isFinite(minX)) { minX = 0; maxX = 460; minY = 0; maxY = 320; }
      const shiftX = minX < 40 ? (40 - minX) : 0;
      const shiftY = minY < 40 ? (40 - minY) : 0;
      logicalW = Math.round(Math.max(460, availW, maxX + shiftX + 44));
      logicalH = Math.round(Math.max(320, maxY + shiftY + 48));
      isPannable = logicalW > availW + 4 || logicalH > 680;
      nodes.forEach((n, idx) => {
        const dim = sizedDims.get(n.elementId);
        const cx = (Number(n.x) || 0) + shiftX;
        const cy = (Number(n.y) || 0) + shiftY;
        const fill = n.bg || defaultBgMap[n.shape] || '#e2e8f0';
        placed.set(n.elementId, { ...n, cx, cy, w: dim.w, h: dim.h, fill, fontColor: n.fontColor || pickContrastTextColor(fill), stroke: n.borderColor || '#6b7280', fontSize: baseFontSize, index: idx });
      });
      return { placed, logicalW, logicalH, orientation: 'explicit', edgeFontSize, layoutScale: 1, isPannable };
    }

    if (useVerticalFlow) {
      const bandNodes = Array.from({ length: numCols }, (_, c) => nodes.filter((n) => (colMap.get(n.elementId) || 0) === c));
      const bandHeights = bandNodes.map((list) => Math.max(54, ...list.map((n) => sizedDims.get(n.elementId).h)));
      const bandGaps = Array.from({ length: Math.max(0, numCols - 1) }, (_, c) => {
        let reqGap = spec.colGap && isFinite(spec.colGap) ? spec.colGap : 70;
        edges.forEach((e) => {
          const fc = colMap.get(e.fromId);
          const tc = colMap.get(e.toId);
          if ((fc === c && tc === c + 1) || (fc === c + 1 && tc === c)) {
            if (e.arrowLength && isFinite(e.arrowLength)) reqGap = Math.max(reqGap, e.arrowLength);
            if (e.label) {
              const lines = wrapLabelLines(e.label, 140, edgeFontSize, ctx);
              reqGap = Math.max(reqGap, lines.length * (edgeFontSize + 5) + 48);
            }
          }
        });
        return reqGap;
      });

      const bandReqWidths = bandNodes.map((list) => {
        const gapBetween = 16;
        return list.reduce((s, n) => s + sizedDims.get(n.elementId).w, 0) + Math.max(0, list.length - 1) * gapBetween;
      });
      const minCanvasWForBands = Math.max(320, ...bandReqWidths) + padX * 2;
      logicalW = Math.round(Math.max(availW, minCanvasWForBands));
      isPannable = logicalW > availW + 4;

      let curY = padY;
      bandNodes.forEach((list, c) => {
        const bh = bandHeights[c];
        const cy = curY + bh / 2;
        const gapBetween = 16;
        const totalRowW = list.reduce((s, n) => s + sizedDims.get(n.elementId).w, 0) + Math.max(0, list.length - 1) * gapBetween;
        let curX = (logicalW - totalRowW) / 2;
        list.forEach((n) => {
          const dim = sizedDims.get(n.elementId);
          const fill = n.bg || defaultBgMap[n.shape] || '#e2e8f0';
          placed.set(n.elementId, {
            ...n,
            cx: curX + dim.w / 2,
            cy,
            w: dim.w,
            h: dim.h,
            fill,
            fontColor: n.fontColor || pickContrastTextColor(fill),
            stroke: n.borderColor || '#6b7280',
            fontSize: baseFontSize,
            index: nodes.indexOf(n)
          });
          curX += dim.w + gapBetween;
        });
        curY += bh + (c < bandGaps.length ? bandGaps[c] : 0);
      });
      logicalH = Math.round(curY + padY);
      if (logicalH > 540) isPannable = true;
      return { placed, logicalW, logicalH, orientation: 'vertical', edgeFontSize, layoutScale: 1, isPannable };
    }

    // Horizontal Layout with Unclipped Minimum Legible Floor & Responsive/Pannable Switching
    const colWidths = Array.from({ length: numCols }, (_, c) => {
      const peers = nodes.filter((n) => (colMap.get(n.elementId) || 0) === c);
      return Math.max(106, ...peers.map((n) => sizedDims.get(n.elementId).w));
    });

    const gapWidths = Array.from({ length: Math.max(0, numCols - 1) }, (_, c) => {
      let minGap = spec.colGap && isFinite(spec.colGap) ? spec.colGap : 102;
      edges.forEach((e) => {
        const fc = colMap.get(e.fromId);
        const tc = colMap.get(e.toId);
        if (fc === undefined || tc === undefined) return;
        const leftCol = Math.min(fc, tc);
        const rightCol = Math.max(fc, tc);
        if (leftCol <= c && rightCol > c) {
          const spanCols = Math.max(1, rightCol - leftCol);
          if (e.arrowLength && isFinite(e.arrowLength)) {
            minGap = Math.max(minGap, e.arrowLength / spanCols);
          }
          if (e.label) {
            const lines = wrapLabelLines(e.label, 126, edgeFontSize, ctx);
            const widestLine = lines.reduce((mx, ln) => {
              const lw = ctx ? (() => {
                ctx.save();
                ctx.font = `600 ${edgeFontSize}px 'Outfit', 'Georgia', serif`;
                const w = ctx.measureText(ln).width;
                ctx.restore();
                return w;
              })() : estimateTextWidthPx(ln, edgeFontSize);
              return Math.max(mx, lw);
            }, 0);
            minGap = Math.max(minGap, (widestLine + 56) / spanCols);
          }
        }
      });
      return Math.round(minGap);
    });

    const rawTotalW = padX * 2 + colWidths.reduce((a, b) => a + b, 0) + gapWidths.reduce((a, b) => a + b, 0);
    const maxStageW = Math.min(880, availW);
    // Keep minimum legible scale at 0.84; if device is narrower (small tablet/mobile), preserve readable canvas inside movable 2D viewport
    if (rawTotalW <= availW) {
      layoutScale = 1;
      isPannable = false;
    } else if (availW >= 600 && rawTotalW * 0.84 <= availW) {
      layoutScale = Math.max(0.84, availW / rawTotalW);
      isPannable = false;
    } else {
      layoutScale = availW < 480 ? 0.92 : 0.88;
      isPannable = true;
    }

    const scaledTotalW = Math.round(rawTotalW * layoutScale);
    const extraSpread = (!isPannable && scaledTotalW < maxStageW) ? Math.min(90, maxStageW - scaledTotalW) : 0;
    logicalW = isPannable ? scaledTotalW : Math.round(Math.max(maxStageW, scaledTotalW));

    const maxRowsInAnyCol = Math.max(1, ...Array.from(colBucketsCount(nodes, colMap, rowMap)));
    const maxRowHeight = Math.max(70, ...nodes.map((n) => sizedDims.get(n.elementId).h));
    const verticalRowSpacing = Math.round((maxRowHeight + 38) * layoutScale);
    logicalH = Math.round(Math.max(250, padY * 2 + maxRowsInAnyCol * verticalRowSpacing));
    if (logicalH > (availW < 640 ? 430 : 680)) isPannable = true;

    const colCenters = [];
    let cursorX = (logicalW - (scaledTotalW + extraSpread)) / 2 + padX * layoutScale;
    const gapExtraPer = gapWidths.length > 0 ? extraSpread / gapWidths.length : 0;
    for (let c = 0; c < numCols; c++) {
      const cw = colWidths[c] * layoutScale;
      colCenters.push(cursorX + cw / 2);
      cursorX += cw + (c < gapWidths.length ? gapWidths[c] * layoutScale + gapExtraPer : 0);
    }

    nodes.forEach((n, idx) => {
      const c = colMap.get(n.elementId) || 0;
      const peers = nodes.filter((p) => (colMap.get(p.elementId) || 0) === c);
      const r = Math.max(0, peers.indexOf(n));
      const dim = sizedDims.get(n.elementId);
      const bandH = (logicalH - padY * 2) / Math.max(1, peers.length);
      const cy = padY + bandH * (r + 0.5);
      const fill = n.bg || defaultBgMap[n.shape] || '#e2e8f0';

      placed.set(n.elementId, {
        ...n,
        cx: colCenters[c],
        cy,
        w: Math.round(dim.w * layoutScale),
        h: Math.round(dim.h * layoutScale),
        fill,
        fontColor: n.fontColor || pickContrastTextColor(fill),
        stroke: n.borderColor || '#6b7280',
        fontSize: Math.max(11.5, Number((baseFontSize * layoutScale).toFixed(1))),
        index: idx
      });
    });

    return { placed, logicalW, logicalH, orientation: 'horizontal', edgeFontSize: Math.max(11, Number((edgeFontSize * layoutScale).toFixed(1))), layoutScale, isPannable };
  }

  function colBucketsCount(nodes, colMap, rowMap) {
    const counts = new Map();
    nodes.forEach((n) => {
      const c = colMap.get(n.elementId) || 0;
      counts.set(c, Math.max(counts.get(c) || 0, (rowMap.get(n.elementId) || 0) + 1));
    });
    return counts.size ? counts.values() : [1];
  }

  /**
   * Exact analytical perimeter intersection for Oval, Circle, Hexagon, Diamond, and Rectangle ports.
   */
  function getShapePortPoint(node, side, offset = 0) {
    const hw = node.w / 2;
    const hh = node.h / 2;
    if (side === 'left' || side === 'right') {
      const dy = Math.max(-hh * 0.85, Math.min(hh * 0.85, offset));
      let dx = hw;
      if (node.shape === 'Oval' || node.shape === 'Attribute' || node.shape === 'KeyAttribute' || node.shape === 'MultivaluedAttribute' || node.shape === 'DerivedAttribute') {
        dx = hw * Math.sqrt(Math.max(0.05, 1 - Math.pow(dy / hh, 2)));
      } else if (node.shape === 'Circle') {
        const r = Math.min(hw, hh);
        dx = r * Math.sqrt(Math.max(0.05, 1 - Math.pow(dy / r, 2)));
      } else if (node.shape === 'Hexagon') {
        const inset = Math.min(26, node.w * 0.16);
        dx = hw - (Math.abs(dy) / Math.max(1, hh)) * inset;
      } else if (node.shape === 'Diamond' || node.shape === 'Relationship' || node.shape === 'WeakRelationship') {
        dx = hw * (1 - Math.abs(dy) / Math.max(1, hh));
      }
      return { x: side === 'left' ? node.cx - dx : node.cx + dx, y: node.cy + dy };
    }

    const dx = Math.max(-hw * 0.85, Math.min(hw * 0.85, offset));
    let dy = hh;
    if (node.shape === 'Oval' || node.shape === 'Attribute' || node.shape === 'KeyAttribute' || node.shape === 'MultivaluedAttribute' || node.shape === 'DerivedAttribute') {
      dy = hh * Math.sqrt(Math.max(0.05, 1 - Math.pow(dx / hw, 2)));
    } else if (node.shape === 'Circle') {
      const r = Math.min(hw, hh);
      dy = r * Math.sqrt(Math.max(0.05, 1 - Math.pow(dx / r, 2)));
    } else if (node.shape === 'Diamond' || node.shape === 'Relationship' || node.shape === 'WeakRelationship') {
      dy = hh * (1 - Math.abs(dx) / Math.max(1, hw));
    }
    return { x: node.cx + dx, y: side === 'top' ? node.cy - dy : node.cy + dy };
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
  function getOrLoadDiagramImage(src, onLoadCb) {
    if (!src) return null;
    let entry = IMAGE_CACHE.get(src);
    if (!entry) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      entry = { img, loaded: false, failed: false, callbacks: [] };
      IMAGE_CACHE.set(src, entry);
      img.onload = () => {
        entry.loaded = true;
        entry.callbacks.splice(0).forEach((cb) => { try { cb(); } catch (_) {} });
      };
      img.onerror = () => { entry.failed = true; entry.callbacks.length = 0; };
      img.src = src;
    }
    if (!entry.loaded && !entry.failed && typeof onLoadCb === 'function' && !entry.callbacks.includes(onLoadCb)) {
      entry.callbacks.push(onLoadCb);
    }
    return entry.loaded ? entry.img : null;
  }

  function drawShapePrimitive(ctx, node, options = {}) {
    const { cx, cy, w, h, fill, stroke, shape } = node;
    const x = cx - w / 2;
    const y = cy - h / 2;

    ctx.save();
    if (node.opacity !== undefined && isFinite(node.opacity)) {
      ctx.globalAlpha = Math.max(0.1, Math.min(1, node.opacity));
    }
    const rotRad = (Number(node.rotate) || 0) * Math.PI / 180;
    const sx = (node.flipX ? -1 : 1) * (isFinite(Number(node.scaleX)) && Number(node.scaleX) !== 0 ? Number(node.scaleX) : 1);
    const sy = (node.flipY ? -1 : 1) * (isFinite(Number(node.scaleY)) && Number(node.scaleY) !== 0 ? Number(node.scaleY) : 1);
    const skx = isFinite(Number(node.skewX)) ? Number(node.skewX) : 0;
    const sky = isFinite(Number(node.skewY)) ? Number(node.skewY) : 0;
    if (rotRad !== 0 || sx !== 1 || sy !== 1 || skx !== 0 || sky !== 0) {
      ctx.translate(cx, cy);
      if (rotRad !== 0) ctx.rotate(rotRad);
      if (skx !== 0 || sky !== 0) ctx.transform(1, sky, skx, 1, 0, 0);
      if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
      ctx.translate(-cx, -cy);
    }
    if (node.shadow !== false) {
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    } else {
      ctx.shadowColor = 'transparent';
    }
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = node.strokeWidth && isFinite(node.strokeWidth) ? node.strokeWidth : 2.2;
    const sDash = String(node.lineStyle || '').toLowerCase();
    if (sDash === 'dashed' || shape === 'Group' || shape === 'DerivedAttribute') ctx.setLineDash([7, 5]);
    else if (sDash === 'dotted') ctx.setLineDash([2, 4]);
    ctx.beginPath();

    if (shape === 'Oval' || shape === 'Attribute' || shape === 'KeyAttribute' || shape === 'MultivaluedAttribute' || shape === 'DerivedAttribute') {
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
    } else if (shape === 'Diamond' || shape === 'Relationship' || shape === 'WeakRelationship') {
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
    } else if (shape === 'Trapezoid') {
      const inset = Math.min(24, w * 0.18);
      ctx.moveTo(x + inset, y);
      ctx.lineTo(x + w - inset, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else if (shape === 'Triangle') {
      ctx.moveTo(cx, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else if (shape === 'Cloud') {
      ctx.moveTo(x + w * 0.22, y + h * 0.78);
      ctx.bezierCurveTo(x, y + h * 0.78, x, y + h * 0.35, x + w * 0.22, y + h * 0.32);
      ctx.bezierCurveTo(x + w * 0.25, y + h * 0.05, x + w * 0.62, y + h * 0.02, x + w * 0.68, y + h * 0.25);
      ctx.bezierCurveTo(x + w * 0.96, y + h * 0.22, x + w, y + h * 0.75, x + w * 0.78, y + h * 0.78);
      ctx.closePath();
    } else if (shape === 'Document') {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h - 10);
      ctx.quadraticCurveTo(x + w * 0.75, y + h - 20, cx, y + h - 8);
      ctx.quadraticCurveTo(x + w * 0.25, y + h + 4, x, y + h - 10);
      ctx.closePath();
    } else if (shape === 'Note') {
      const fold = 14;
      ctx.moveTo(x, y);
      ctx.lineTo(x + w - fold, y);
      ctx.lineTo(x + w, y + fold);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else if (shape === 'Actor') {
      const radius = 10;
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, radius);
      else ctx.rect(x, y, w, h);
    } else if (shape === 'Cylinder') {
      const rx = w / 2;
      const ry = Math.min(12, h * 0.18);
      ctx.ellipse(cx, y + ry, rx, ry, 0, Math.PI, 0, false);
      ctx.lineTo(x + w, y + h - ry);
      ctx.ellipse(cx, y + h - ry, rx, ry, 0, 0, Math.PI, false);
      ctx.lineTo(x, y + ry);
      ctx.closePath();
    } else {
      const radius = shape === 'RoundedRect' || shape === 'Group' || shape === 'Media'
        ? (node.radius || 14)
        : (node.radius || 4);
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
    } else if (shape === 'WeakEntity') {
      ctx.beginPath();
      ctx.rect(x + 4, y + 4, Math.max(8, w - 8), Math.max(8, h - 8));
      ctx.stroke();
    } else if (shape === 'MultivaluedAttribute') {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(6, w / 2 - 4.5), Math.max(6, h / 2 - 4.5), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (shape === 'WeakRelationship') {
      ctx.beginPath();
      ctx.moveTo(cx, y + 5);
      ctx.lineTo(x + w - 7, cy);
      ctx.lineTo(cx, y + h - 5);
      ctx.lineTo(x + 7, cy);
      ctx.closePath();
      ctx.stroke();
    } else if (shape === 'Note') {
      const fold = 14;
      ctx.beginPath();
      ctx.moveTo(x + w - fold, y);
      ctx.lineTo(x + w - fold, y + fold);
      ctx.lineTo(x + w, y + fold);
      ctx.stroke();
    } else if (shape === 'Actor') {
      ctx.beginPath();
      ctx.arc(cx, y + 14, 7, 0, Math.PI * 2);
      ctx.moveTo(cx, y + 21);
      ctx.lineTo(cx, y + 34);
      ctx.moveTo(cx - 10, y + 26);
      ctx.lineTo(cx + 10, y + 26);
      ctx.stroke();
    }
    ctx.restore();

    let textCenterY = cy;
    if (node.img) {
      const loadedImg = getOrLoadDiagramImage(node.img, options.onMediaLoad);
      const imgBoxW = Math.min(w - 20, 96);
      const imgBoxH = 44;
      const imgY = y + 8;
      if (loadedImg) {
        const scale = Math.min(imgBoxW / loadedImg.width, imgBoxH / loadedImg.height);
        const dw = Math.round(loadedImg.width * scale);
        const dh = Math.round(loadedImg.height * scale);
        ctx.drawImage(loadedImg, cx - dw / 2, imgY + (imgBoxH - dh) / 2, dw, dh);
      } else {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
        ctx.fillRect(cx - imgBoxW / 2, imgY, imgBoxW, imgBoxH);
        ctx.restore();
      }
      textCenterY = y + imgBoxH + (h - imgBoxH) / 2;
    } else if (shape === 'Actor') {
      textCenterY = cy + 12;
    }

    const baseFs = node.fontSize || (w < 115 ? 12 : 14);
    drawWrappedLabel(ctx, node.label, cx, node.sublabel ? textCenterY - 10 : textCenterY, w, node.fontColor, baseFs);

    if (shape === 'KeyAttribute' && node.label) {
      ctx.save();
      ctx.font = `600 ${baseFs}px 'Outfit', 'Georgia', serif`;
      const uw = Math.min(w - 24, ctx.measureText(node.label).width);
      const uy = (node.sublabel ? textCenterY - 10 : textCenterY) + baseFs * 0.52;
      ctx.strokeStyle = node.fontColor || '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - uw / 2, uy);
      ctx.lineTo(cx + uw / 2, uy);
      ctx.stroke();
      ctx.restore();
    }

    if (node.sublabel) {
      ctx.save();
      ctx.font = `500 ${Math.max(10, baseFs - 2.5)}px 'Outfit', sans-serif`;
      ctx.fillStyle = node.fontColor || '#334155';
      ctx.globalAlpha = 0.82;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(node.sublabel, cx, y + h - 13, w - 16);
      ctx.restore();
    }

    if (node.badge) {
      ctx.save();
      const bText = String(node.badge);
      ctx.font = "700 10px 'Outfit', sans-serif";
      const bw = Math.max(24, ctx.measureText(bText).width + 12);
      const bx = x + w - bw - 4;
      const by = y - 9;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, 17, 8);
      else ctx.rect(bx, by, bw, 17);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bText, bx + bw / 2, by + 8.5);
      ctx.restore();
    }

    if (options.mindmapMeta && options.mindmapMeta.has(node.elementId)) {
      const mm = options.mindmapMeta.get(node.elementId);
      if (mm.totalChildren > 0) {
        ctx.save();
        ctx.fillStyle = '#6366f1';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, y - 2, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = "700 11px 'Outfit', sans-serif";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const hiddenCount = mm.expanded ? 0 : mm.totalChildren;
        ctx.fillText(String(hiddenCount), cx, y - 1.5);
        ctx.restore();

        const btnX = x + w + 2;
        const btnY = cy;
        const btnR = 11;
        ctx.save();
        ctx.fillStyle = mm.expanded ? '#f59e0b' : '#10b981';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(btnX, btnY, btnR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = "800 15px 'Outfit', sans-serif";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mm.expanded ? '−' : '+', btnX, btnY + 0.5);
        ctx.restore();

        if (Array.isArray(options.mindmapHits)) {
          options.mindmapHits.push({ nodeId: node.elementId, cx: btnX, cy: btnY, r: btnR + 6 });
        }
      }
    }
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

  function drawConnectorEdge(ctx, edge, fromNode, toNode, siblingIndex = 0, siblingCount = 1, diagramFontColor = '#0f172a', layoutMeta = {}) {
    if (!fromNode || !toNode) return;
    const strokeColor = edge.borderColor || '#6b7280';
    const type = String(edge.arrowType || 'straight').toLowerCase();
    const isVerticalOrientation = layoutMeta.orientation === 'vertical';
    const edgeFontSize = layoutMeta.edgeFontSize || 13;

    let pStart, pEnd, midPoints = [], endAngle = 0, startAngle = 0, labelPos = null, labelMaxW = 128;
    const trackOffset = siblingCount > 1 ? (siblingIndex - (siblingCount - 1) / 2) * 18 : 0;
    const autoCurve = siblingCount > 1 ? (siblingIndex - (siblingCount - 1) / 2) * 34 : 0;
    const customCurve = (edge.curveOffset !== null && edge.curveOffset !== undefined && isFinite(edge.curveOffset)) ? Number(edge.curveOffset) : null;
    const useParallelCurve = (customCurve !== null && customCurve !== 0) || (siblingCount >= 2 && type !== 'orthogonal-down' && type !== 'orthogonal-up');

    if (edge.portFrom && edge.portTo && ['top', 'right', 'bottom', 'left'].includes(edge.portFrom) && ['top', 'right', 'bottom', 'left'].includes(edge.portTo)) {
      pStart = getShapePortPoint(fromNode, edge.portFrom, trackOffset);
      pEnd = getShapePortPoint(toNode, edge.portTo, trackOffset);
      labelPos = { x: (pStart.x + pEnd.x) / 2, y: (pStart.y + pEnd.y) / 2 - 14 };
    } else if (isVerticalOrientation) {
      const goingDown = toNode.cy >= fromNode.cy;
      if (Math.abs(fromNode.cy - toNode.cy) < 12) {
        const goingRight = toNode.cx >= fromNode.cx;
        pStart = getShapePortPoint(fromNode, goingRight ? 'right' : 'left', trackOffset);
        pEnd = getShapePortPoint(toNode, goingRight ? 'left' : 'right', trackOffset);
        labelPos = { x: (pStart.x + pEnd.x) / 2, y: pStart.y + (trackOffset < 0 ? -18 : 22) };
      } else {
        const horizSpread = siblingCount > 1 ? (siblingIndex - (siblingCount - 1) / 2) * 20 : 0;
        pStart = getShapePortPoint(fromNode, goingDown ? 'bottom' : 'top', horizSpread);
        pEnd = getShapePortPoint(toNode, goingDown ? 'top' : 'bottom', horizSpread);
        if (Math.abs(pStart.x - pEnd.x) > 10 && (type === 'orthogonal-down' || type === 'orthogonal-up')) {
          const midY = (pStart.y + pEnd.y) / 2;
          midPoints = [{ x: pStart.x, y: midY }, { x: pEnd.x, y: midY }];
        }
        if (edge.label) {
          const sideX = siblingCount > 1 ? (siblingIndex % 2 === 0 ? pStart.x - 62 : pStart.x + 64) : ((pStart.x + pEnd.x) / 2 + 54);
          labelPos = { x: sideX, y: (pStart.y + pEnd.y) / 2 };
          labelMaxW = 112;
        }
      }
    } else if (type === 'orthogonal-down' || edge.tagName === 'ArrToDown') {
      pStart = getShapePortPoint(fromNode, 'right', trackOffset);
      pEnd = getShapePortPoint(toNode, 'top', trackOffset);
      midPoints = [{ x: pEnd.x, y: pStart.y }];
      labelPos = { x: (pStart.x + pEnd.x) / 2, y: pStart.y - 12 };
    } else if (type === 'orthogonal-up' || edge.tagName === 'ArrToUp') {
      pStart = getShapePortPoint(fromNode, 'right', trackOffset);
      pEnd = getShapePortPoint(toNode, 'bottom', trackOffset);
      midPoints = [{ x: pEnd.x, y: pStart.y }];
      labelPos = { x: (pStart.x + pEnd.x) / 2, y: pStart.y + 14 };
    } else if (Math.abs(fromNode.cx - toNode.cx) >= Math.abs(fromNode.cy - toNode.cy)) {
      const goingRight = toNode.cx >= fromNode.cx;
      pStart = getShapePortPoint(fromNode, goingRight ? 'right' : 'left', trackOffset);
      pEnd = getShapePortPoint(toNode, goingRight ? 'left' : 'right', trackOffset);
      const lines = edge.label ? wrapLabelLines(edge.label, 126, edgeFontSize, ctx) : [];
      const lineOffset = lines.length > 1 ? 30 : 22;
      labelMaxW = Math.max(110, Math.abs(pEnd.x - pStart.x) - 18);
      labelPos = {
        x: (pStart.x + pEnd.x) / 2,
        y: (pStart.y + pEnd.y) / 2 + (trackOffset < 0 ? -22 : trackOffset > 0 ? lineOffset : -16)
      };
    } else {
      const goingDown = toNode.cy >= fromNode.cy;
      pStart = getShapePortPoint(fromNode, goingDown ? 'bottom' : 'top', trackOffset);
      pEnd = getShapePortPoint(toNode, goingDown ? 'top' : 'bottom', trackOffset);
      labelPos = { x: (pStart.x + pEnd.x) / 2 + (trackOffset < 0 ? -48 : 54), y: (pStart.y + pEnd.y) / 2 };
    }

    const dxLine = pEnd.x - pStart.x;
    const dyLine = pEnd.y - pStart.y;
    const distLine = Math.max(1, Math.hypot(dxLine, dyLine));
    const nx = -dyLine / distLine;
    const ny = dxLine / distLine;
    const curveVal = customCurve !== null ? customCurve : (type === 'curved' ? -36 : (useParallelCurve ? autoCurve : 0));

    let ctrlX = (pStart.x + pEnd.x) / 2;
    let ctrlY = (pStart.y + pEnd.y) / 2;
    const isCurvedPath = (type === 'curved' || (useParallelCurve && Math.abs(curveVal) > 1)) && midPoints.length === 0;
    if (isCurvedPath) {
      if (type === 'curved' && customCurve === null && siblingCount <= 1) {
        ctrlY -= 36;
      } else {
        ctrlX += nx * curveVal;
        ctrlY += ny * curveVal;
      }
      if (edge.label && labelPos) {
        labelPos = {
          x: 0.25 * pStart.x + 0.5 * ctrlX + 0.25 * pEnd.x,
          y: 0.25 * pStart.y + 0.5 * ctrlY + 0.25 * pEnd.y - 12
        };
      }
    }

    if (isCurvedPath) {
      endAngle = Math.atan2(pEnd.y - ctrlY, pEnd.x - ctrlX);
      startAngle = Math.atan2(pStart.y - ctrlY, pStart.x - ctrlX);
    } else if (midPoints.length > 0) {
      const lastMid = midPoints[midPoints.length - 1];
      const firstMid = midPoints[0];
      endAngle = Math.atan2(pEnd.y - lastMid.y, pEnd.x - lastMid.x);
      startAngle = Math.atan2(pStart.y - firstMid.y, pStart.x - firstMid.x);
    } else {
      endAngle = Math.atan2(pEnd.y - pStart.y, pEnd.x - pStart.x);
      startAngle = endAngle + Math.PI;
    }

    const isMinusLine = type === 'minus' || type === 'line' || type === 'none' || type === 'undirected';
    const drawEnd = isMinusLine ? pEnd : { x: pEnd.x - Math.cos(endAngle) * 2.2, y: pEnd.y - Math.sin(endAngle) * 2.2 };

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = edge.strokeWidth && isFinite(edge.strokeWidth) ? edge.strokeWidth : (type === 'thick' ? 3.6 : 2.2);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const lineStyle = String(edge.lineStyle || '').toLowerCase();
    if (type === 'dashed' || lineStyle === 'dashed') ctx.setLineDash([7, 5]);
    else if (type === 'dotted' || lineStyle === 'dotted') ctx.setLineDash([2, 5]);

    ctx.beginPath();
    ctx.moveTo(pStart.x, pStart.y);
    if (isCurvedPath) {
      ctx.quadraticCurveTo(ctrlX, ctrlY, drawEnd.x, drawEnd.y);
    } else {
      midPoints.forEach((pt) => ctx.lineTo(pt.x, pt.y));
      ctx.lineTo(drawEnd.x, drawEnd.y);
    }
    ctx.stroke();
    if (type === 'double') {
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#f4efe0';
      ctx.stroke();
    }
    ctx.restore();

    if (!isMinusLine) {
      drawArrowHead(ctx, pEnd.x, pEnd.y, endAngle, strokeColor, 10);
      if (type === 'bidirectional') {
        drawArrowHead(ctx, pStart.x, pStart.y, startAngle, strokeColor, 10);
      }
    }

    if (edge.label && labelPos) {
      drawWrappedLabel(ctx, edge.label, labelPos.x, labelPos.y, Math.min(132, labelMaxW), edge.fontColor || diagramFontColor || '#0f172a', edgeFontSize);
    }
  }

  /**
   * Renders a full parsed diagram spec onto a <canvas> element via 2D `ctx`.
   */
  function renderDiagramToCanvas(canvas, spec, hostWidth, stageEl = null, panControlsEl = null, options = {}) {
    const isPrint = Boolean(options && options.isPrint);
    const tmpCtx = canvas.getContext('2d');
    const padAllowance = Number(hostWidth) < 520 ? 12 : 28;
    const availW = Math.max(180, Number(hostWidth || 720) - padAllowance);
    const layout = computeDiagramLayout(spec, availW, tmpCtx);
    const dpr = Math.max(1, Math.min(3, global.devicePixelRatio || 1));

    canvas.width = Math.round(layout.logicalW * dpr);
    canvas.height = Math.round(layout.logicalH * dpr);

    if (isPrint) {
      const maxPrintH = Number(options.maxPrintHeight) || 740;
      const fitScale = Math.min(1, availW / Math.max(1, layout.logicalW), maxPrintH / Math.max(1, layout.logicalH));
      canvas.style.width = `${Math.max(1, Math.round(layout.logicalW * fitScale))}px`;
      canvas.style.maxWidth = '100%';
      canvas.style.height = `${Math.max(1, Math.round(layout.logicalH * fitScale))}px`;
      if (stageEl) {
        stageEl.classList.remove('is-pannable', 'is-dragging');
        stageEl.scrollLeft = 0;
        stageEl.scrollTop = 0;
      }
      if (panControlsEl) panControlsEl.classList.remove('active');
    } else if (layout.isPannable) {
      canvas.style.width = `${layout.logicalW}px`;
      canvas.style.maxWidth = 'none';
      canvas.style.height = `${layout.logicalH}px`;
      if (stageEl) stageEl.classList.add('is-pannable');
      if (panControlsEl) panControlsEl.classList.add('active');
    } else {
      canvas.style.width = `${layout.logicalW}px`;
      canvas.style.maxWidth = '100%';
      canvas.style.height = 'auto';
      if (stageEl) stageEl.classList.remove('is-pannable');
      if (panControlsEl) panControlsEl.classList.remove('active');
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return layout;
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
        drawConnectorEdge(ctx, e, layout.placed.get(e.fromId), layout.placed.get(e.toId), idx, groupEdges.length, spec.fontColor, layout);
      });
    });

    // Draw shapes cleanly over edge terminals
    const mindmapHits = [];
    layout.placed.forEach((node) => {
      drawShapePrimitive(ctx, node, {
        mindmapMeta: options.mindmapMeta || null,
        mindmapHits,
        onMediaLoad: options.onMediaLoad || null
      });
    });

    canvas._dpgMindmapHits = mindmapHits;
    canvas._dpgLogicalW = layout.logicalW;
    canvas._dpgLogicalH = layout.logicalH;

    ctx.restore();
    return layout;
  }

  function filterMindmapSpec(fullSpec, expandedIds) {
    const nodes = fullSpec.nodes || [];
    const edges = fullSpec.edges || [];
    if (!nodes.length) return { spec: fullSpec, mindmapMeta: new Map() };

    const childrenMap = new Map();
    const inDegree = new Map();
    nodes.forEach((n) => {
      childrenMap.set(n.elementId, []);
      inDegree.set(n.elementId, 0);
    });
    edges.forEach((e) => {
      if (childrenMap.has(e.fromId) && inDegree.has(e.toId) && e.fromId !== e.toId) {
        childrenMap.get(e.fromId).push(e.toId);
        inDegree.set(e.toId, (inDegree.get(e.toId) || 0) + 1);
      }
    });

    const roots = nodes.filter((n) => (inDegree.get(n.elementId) || 0) === 0).map((n) => n.elementId);
    if (!roots.length) roots.push(nodes[0].elementId);

    const visibleIds = new Set();
    const queue = [...roots];
    while (queue.length > 0) {
      const id = queue.shift();
      if (visibleIds.has(id)) continue;
      visibleIds.add(id);
      if (expandedIds && expandedIds.has(id)) {
        (childrenMap.get(id) || []).forEach((cid) => {
          if (!visibleIds.has(cid)) queue.push(cid);
        });
      }
    }

    const countDescendants = (startId) => {
      const visited = new Set([startId]);
      const q = [...(childrenMap.get(startId) || [])];
      let total = 0;
      while (q.length > 0) {
        const cur = q.shift();
        if (visited.has(cur)) continue;
        visited.add(cur);
        total++;
        (childrenMap.get(cur) || []).forEach((nxt) => {
          if (!visited.has(nxt)) q.push(nxt);
        });
      }
      return total;
    };

    const mindmapMeta = new Map();
    visibleIds.forEach((id) => {
      mindmapMeta.set(id, {
        totalChildren: countDescendants(id),
        directChildren: (childrenMap.get(id) || []).length,
        expanded: Boolean(expandedIds && expandedIds.has(id))
      });
    });

    return {
      spec: {
        ...fullSpec,
        nodes: nodes.filter((n) => visibleIds.has(n.elementId)),
        edges: edges.filter((e) => visibleIds.has(e.fromId) && visibleIds.has(e.toId))
      },
      mindmapMeta
    };
  }

  /**
   * Crawls a freshly published Assignment, Practical, or Quiz document via backend endpoint
   * to assign Firestore action-token-ids for any manually authored / plugin-pasted diagram tags.
   */
  async function crawlPublishedDocTokens(info = {}) {
    if (!info || !info.docType || !info.docId || !info.contributorUid) return null;
    try {
      const res = await fetch(getApiBaseUrl() + '/api/diagram-tags/crawl-and-provision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          docType: info.docType,
          docId: info.docId,
          contributorUid: info.contributorUid
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.tokens)) {
          data.tokens.forEach((t) => TOKEN_CACHE.set(t, true));
        }
        return data;
      }
    } catch (_) {}
    return null;
  }

  /**
   * Pre-encryption fallback: stamps orphaned tags directly in raw text & mints their Firestore tokens
   * when solutions are encrypted before writing to Firestore.
   */
  function provisionOrphanTagsClientSide(rawText, meta = {}) {
    if (!rawText || typeof rawText !== 'string') return rawText;
    const tagRe = /<(dpg-diagram|block-diagram|BlockDiagram|Rectangle|dpg-rectangle|Oval|dpg-oval|Hexagon|dpg-hexagon|Diamond|dpg-diamond|Circle|dpg-circle|Parallelogram|dpg-parallelogram|Cylinder|dpg-cylinder|Arrow|dpg-arrow|ArrToDown|dpg-arr-to-down|ArrToUp|dpg-arr-to-up)(\b[^>]*?)(\/?)>/gi;
    return rawText.replace(tagRe, function (full, tagName, attrsStr, slash) {
      const tokMatch = (attrsStr || '').match(/action-token-id\s*=\s*["']([^"']*)["']/i);
      const tokVal = tokMatch ? tokMatch[1].trim() : '';
      if (tokVal && TOKEN_CACHE.get(tokVal) === true) return full;
      const elMatch = (attrsStr || '').match(/element-id\s*=\s*["']([^"']*)["']/i);
      const newTok = issueDiagramTagToken({
        tagType: normalizeShapeType(tagName.toLowerCase()),
        elementId: elMatch ? elMatch[1] : '',
        sourcePage: meta.sourcePage || '/'
      });
      if (tokMatch) {
        const patched = attrsStr.replace(/action-token-id\s*=\s*["'][^"']*["']/i, `action-token-id="${newTok}"`);
        return `<${tagName}${patched}${slash ? ' /' : ''}>`;
      }
      return `<${tagName}${attrsStr} action-token-id="${newTok}"${slash ? ' /' : ''}>`;
    });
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

    const slides = (Array.isArray(spec.slides) && spec.slides.length > 1) ? spec.slides : [spec];
    const hasSlides = slides.length > 1;
    let currentSlideIdx = 0;
    let autoPlayPaused = spec.autoplay === false;
    let autoPlayTimer = null;
    const expandedIds = new Set();

    const getActiveSlide = () => slides[currentSlideIdx] || spec;
    const activeInitial = getActiveSlide();

    const card = document.createElement('div');
    card.className = 'dpg-diagram-card';
    card.style.background = activeInitial.bg || '#f4efe0';

    const tokens = [
      spec.actionTokenId,
      ...slides.flatMap((s) => [s.actionTokenId, ...(s.nodes || []).map((n) => n.actionTokenId), ...(s.edges || []).map((e) => e.actionTokenId)])
    ].filter(Boolean);

    const badgeId = `dpgTokBadge_${Math.random().toString(36).slice(2, 8)}`;
    const slideControlsHtml = hasSlides ? `
      <div class="dpg-slide-controls" title="Multiple Diagrams Carousel (7s Autoplay)">
        <button type="button" class="dpg-slide-btn" data-slide-action="prev" aria-label="Previous Diagram"><i class="ri-arrow-left-s-line"></i></button>
        <span class="dpg-slide-counter">1 / ${slides.length}</span>
        <button type="button" class="dpg-slide-btn" data-slide-action="next" aria-label="Next Diagram"><i class="ri-arrow-right-s-line"></i></button>
        <button type="button" class="dpg-slide-btn ${autoPlayPaused ? 'is-paused' : ''}" data-slide-action="toggle-play" aria-label="Toggle Autoplay" title="${autoPlayPaused ? 'Resume Autoplay' : 'Pause Autoplay'}">
          <i class="${autoPlayPaused ? 'ri-play-fill' : 'ri-pause-fill'}"></i>
        </button>
      </div>
    ` : '';

    card.innerHTML = `
      <div class="dpg-diagram-toolbar">
        <div class="dpg-diagram-title">
          <i class="ri-shape-2-line" style="color:#38bdf8; flex-shrink:0;"></i>
          <span class="dpg-diagram-title-text">${escapeHtml(activeInitial.title || 'DPGNotes Block Diagram')}</span>
          <span id="${badgeId}" class="dpg-token-badge">${tokens.length ? 'Verifying Tag...' : 'Draft Block'}</span>
        </div>
        <div class="dpg-diagram-actions">
          ${slideControlsHtml}
          <div class="dpg-diag-pan-controls" title="Drag diagram or use arrows to move Left / Right / Up / Down">
            <button type="button" class="dpg-pan-btn" data-pan="left" aria-label="Move Left"><i class="ri-arrow-left-s-line"></i></button>
            <button type="button" class="dpg-pan-btn" data-pan="up" aria-label="Move Up"><i class="ri-arrow-up-s-line"></i></button>
            <button type="button" class="dpg-pan-btn" data-pan="down" aria-label="Move Down"><i class="ri-arrow-down-s-line"></i></button>
            <button type="button" class="dpg-pan-btn" data-pan="right" aria-label="Move Right"><i class="ri-arrow-right-s-line"></i></button>
            <button type="button" class="dpg-pan-btn" data-pan="center" aria-label="Reset Center" title="Reset View"><i class="ri-focus-3-line"></i></button>
          </div>
          <button type="button" class="dpg-diag-btn" data-action="png"><i class="ri-download-2-line"></i> PNG</button>
        </div>
      </div>
      <div class="dpg-diagram-stage">
        <canvas></canvas>
      </div>
      <div class="dpg-media-strip" style="display:none;"></div>
    `;

    hostEl.innerHTML = '';
    hostEl.appendChild(card);

    const stage = card.querySelector('.dpg-diagram-stage');
    const canvas = card.querySelector('canvas');
    const panControls = card.querySelector('.dpg-diag-pan-controls');
    const titleTextEl = card.querySelector('.dpg-diagram-title-text');
    const slideCounterEl = card.querySelector('.dpg-slide-counter');
    const mediaStripEl = card.querySelector('.dpg-media-strip');

    const syncMediaStrip = (slideSpec) => {
      if (!mediaStripEl) return;
      const mediaNodes = (slideSpec.nodes || []).filter((n) => n.audio || n.video);
      if (!mediaNodes.length) {
        mediaStripEl.style.display = 'none';
        mediaStripEl.innerHTML = '';
        return;
      }
      mediaStripEl.style.display = 'flex';
      mediaStripEl.innerHTML = mediaNodes.map((n) => {
        const mediaHtml = n.video
          ? `<video controls preload="metadata" src="${escapeHtml(n.video)}"></video>`
          : `<audio controls preload="metadata" src="${escapeHtml(n.audio)}"></audio>`;
        return `<div class="dpg-media-item"><strong>${escapeHtml(n.label || n.elementId)}</strong>${mediaHtml}</div>`;
      }).join('');
    };

    let lastRenderedWidth = 0;
    let lastPrintState = false;
    let isPrinting = false;
    let rafPending = 0;
    const isPrintActive = () => isPrinting || (typeof global.matchMedia === 'function' && global.matchMedia('print').matches);
    const redraw = (force = false) => {
      const w = Math.round(stage.clientWidth || card.clientWidth || 720);
      const printActive = isPrintActive();
      if (w <= 0) return;
      if (!force && w === lastRenderedWidth && printActive === lastPrintState) return;
      lastRenderedWidth = w;
      lastPrintState = printActive;

      const baseSlide = getActiveSlide();
      card.style.background = baseSlide.bg || '#f4efe0';
      if (titleTextEl) titleTextEl.textContent = baseSlide.title || 'DPGNotes Block Diagram';
      if (slideCounterEl) slideCounterEl.textContent = `${currentSlideIdx + 1} / ${slides.length}`;
      syncMediaStrip(baseSlide);

      let renderSpec = baseSlide;
      let mindmapMeta = null;
      if (baseSlide.mode === 'mindmap') {
        const filtered = filterMindmapSpec(baseSlide, expandedIds);
        renderSpec = filtered.spec;
        mindmapMeta = filtered.mindmapMeta;
      }

      renderDiagramToCanvas(canvas, renderSpec, w, stage, panControls, {
        isPrint: printActive,
        mindmapMeta,
        onMediaLoad: () => redraw(true)
      });
    };
    redraw(true);

    const stopAutoplay = () => {
      if (autoPlayTimer) {
        clearInterval(autoPlayTimer);
        autoPlayTimer = null;
      }
    };
    const startAutoplay = () => {
      stopAutoplay();
      if (!hasSlides || autoPlayPaused || isPrintActive()) return;
      autoPlayTimer = setInterval(() => {
        if (!document.body.contains(card)) {
          stopAutoplay();
          return;
        }
        currentSlideIdx = (currentSlideIdx + 1) % slides.length;
        redraw(true);
      }, spec.interval || 7000);
    };
    startAutoplay();

    if (hasSlides) {
      const prevBtn = card.querySelector('[data-slide-action="prev"]');
      const nextBtn = card.querySelector('[data-slide-action="next"]');
      const toggleBtn = card.querySelector('[data-slide-action="toggle-play"]');
      if (prevBtn) prevBtn.addEventListener('click', () => {
        currentSlideIdx = (currentSlideIdx - 1 + slides.length) % slides.length;
        redraw(true);
        startAutoplay();
      });
      if (nextBtn) nextBtn.addEventListener('click', () => {
        currentSlideIdx = (currentSlideIdx + 1) % slides.length;
        redraw(true);
        startAutoplay();
      });
      if (toggleBtn) toggleBtn.addEventListener('click', () => {
        autoPlayPaused = !autoPlayPaused;
        toggleBtn.classList.toggle('is-paused', autoPlayPaused);
        toggleBtn.title = autoPlayPaused ? 'Resume Autoplay' : 'Pause Autoplay';
        toggleBtn.innerHTML = `<i class="${autoPlayPaused ? 'ri-play-fill' : 'ri-pause-fill'}"></i>`;
        if (autoPlayPaused) stopAutoplay();
        else startAutoplay();
      });
    }

    canvas.addEventListener('click', (e) => {
      const hits = canvas._dpgMindmapHits;
      if (!Array.isArray(hits) || !hits.length) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const logicalW = canvas._dpgLogicalW || rect.width;
      const logicalH = canvas._dpgLogicalH || rect.height;
      const lx = ((e.clientX - rect.left) / rect.width) * logicalW;
      const ly = ((e.clientY - rect.top) / rect.height) * logicalH;
      const hit = hits.find((h) => Math.hypot(lx - h.cx, ly - h.cy) <= h.r);
      if (hit) {
        if (expandedIds.has(hit.nodeId)) {
          // Recursively collapse node and its expanded descendants
          const collapseQueue = [hit.nodeId];
          const seen = new Set();
          while (collapseQueue.length > 0) {
            const cid = collapseQueue.shift();
            if (seen.has(cid)) continue;
            seen.add(cid);
            expandedIds.delete(cid);
            (slides[currentSlideIdx]?.edges || []).forEach((edge) => {
              if (edge.fromId === cid && !seen.has(edge.toId)) collapseQueue.push(edge.toId);
            });
          }
        } else {
          expandedIds.add(hit.nodeId);
        }
        redraw(true);
      }
    });

    if (typeof global.addEventListener === 'function') {
      global.addEventListener('beforeprint', () => {
        isPrinting = true;
        stopAutoplay();
        redraw(true);
      });
      global.addEventListener('afterprint', () => {
        isPrinting = false;
        redraw(true);
        startAutoplay();
      });
    }
    if (typeof global.matchMedia === 'function') {
      const printMql = global.matchMedia('print');
      if (printMql && typeof printMql.addEventListener === 'function') {
        printMql.addEventListener('change', (e) => {
          isPrinting = Boolean(e.matches);
          if (isPrinting) stopAutoplay();
          redraw(true);
          if (!isPrinting) startAutoplay();
        });
      }
    }

    if (typeof global.ResizeObserver === 'function') {
      const ro = new global.ResizeObserver(() => {
        if (rafPending) cancelAnimationFrame(rafPending);
        rafPending = requestAnimationFrame(() => redraw(false));
      });
      ro.observe(stage);
    }

    // 2-Axis Drag-to-Pan & Directional Pan Controls (Left / Right / Up / Down)
    let dragActive = false;
    let pointerCaptured = false;
    let startX = 0, startY = 0, startSL = 0, startST = 0;
    stage.addEventListener('pointerdown', (e) => {
      if (!stage.classList.contains('is-pannable')) return;
      const hits = canvas._dpgMindmapHits;
      if (Array.isArray(hits) && hits.length) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width && rect.height) {
          const lx = ((e.clientX - rect.left) / rect.width) * (canvas._dpgLogicalW || rect.width);
          const ly = ((e.clientY - rect.top) / rect.height) * (canvas._dpgLogicalH || rect.height);
          if (hits.some((h) => Math.hypot(lx - h.cx, ly - h.cy) <= h.r + 4)) return;
        }
      }
      dragActive = true;
      pointerCaptured = false;
      startX = e.clientX;
      startY = e.clientY;
      startSL = stage.scrollLeft;
      startST = stage.scrollTop;
    });
    stage.addEventListener('pointermove', (e) => {
      if (!dragActive) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!pointerCaptured && Math.hypot(dx, dy) > 5) {
        pointerCaptured = true;
        stage.classList.add('is-dragging');
        if (stage.setPointerCapture) {
          try { stage.setPointerCapture(e.pointerId); } catch (_) {}
        }
      }
      if (pointerCaptured) {
        stage.scrollLeft = startSL - dx;
        stage.scrollTop = startST - dy;
      }
    });
    const endDrag = () => {
      dragActive = false;
      pointerCaptured = false;
      stage.classList.remove('is-dragging');
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    card.querySelectorAll('.dpg-pan-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = btn.getAttribute('data-pan');
        const step = 90;
        if (dir === 'left') stage.scrollBy({ left: -step, behavior: 'smooth' });
        else if (dir === 'right') stage.scrollBy({ left: step, behavior: 'smooth' });
        else if (dir === 'up') stage.scrollBy({ top: -step, behavior: 'smooth' });
        else if (dir === 'down') stage.scrollBy({ top: step, behavior: 'smooth' });
        else if (dir === 'center') {
          stage.scrollTo({
            left: Math.max(0, (canvas.offsetWidth - stage.clientWidth) / 2),
            top: Math.max(0, (canvas.offsetHeight - stage.clientHeight) / 2),
            behavior: 'smooth'
          });
        }
      });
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

    // 2. Mount raw <dpg-diagram> / <block-diagram> / <dpg-mindmap> placed directly inside standalone HTML pages
    scope.querySelectorAll('dpg-diagram:not([data-dpg-mounted="1"]), block-diagram:not([data-dpg-mounted="1"]), dpg-mindmap:not([data-dpg-mounted="1"]), mind-map:not([data-dpg-mounted="1"])').forEach((rawNode) => {
      if (rawNode.parentElement && rawNode.parentElement.closest('dpg-diagram, block-diagram, dpg-mindmap, mind-map')) return;
      const attrs = {};
      Array.from(rawNode.attributes || []).forEach((a) => {
        attrs[a.name.toLowerCase()] = a.value;
      });
      if (/mind/i.test(rawNode.tagName) && !attrs.mode) attrs.mode = 'mindmap';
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
      snippet = `\n<dpg-diagram id="diag_${uniq}" title="Intelligent Agent Architecture" bg="#f4efe0" responsive="auto" action-token-id="${tokA}">\n` +
        `  <Rectangle id="tag_know_${uniq}" element-id="blk_knowledge" destination-block-id="blk_agent" action-token-id="${tokA}" noa-count="1" inline-arrow-out-id="arr_know_out" arrow-type="orthogonal-down" area="7600" bg="#fbd8bf" color="#0f172a">Knowledge</Rectangle>\n` +
        `  <Rectangle id="tag_algo_${uniq}" element-id="blk_algorithms" destination-block-id="blk_agent" action-token-id="${tokA}" noa-count="1" inline-arrow-out-id="arr_algo_out" arrow-type="straight" area="7600" bg="#bfe4ee" color="#0f172a">Algorithms</Rectangle>\n` +
        `  <Rectangle id="tag_goal_${uniq}" element-id="blk_goals" destination-block-id="blk_agent" action-token-id="${tokA}" noa-count="1" inline-arrow-out-id="arr_goal_out" arrow-type="orthogonal-up" area="7600" bg="#cee6b8" color="#0f172a">Goals</Rectangle>\n` +
        `  <Oval id="tag_agent_${uniq}" element-id="blk_agent" destination-block-id="blk_env" action-token-id="${tokA}" noa-count="5" top-arrow-in-id="arr_know_out" inline-arrow-in-id="arr_algo_out" bottom-arrow-in-id="arr_goal_out" inline-arrow-out-id="arr_actions_out" area="15000" bg="#93b9e6" color="#0f172a">Agent</Oval>\n` +
        `  <Hexagon id="tag_env_${uniq}" element-id="blk_env" action-token-id="${tokA}" noa-count="2" inline-arrow-in-id="arr_actions_out" inline-arrow-out-id="arr_obs_out" area="16500" bg="#cfc6e3" color="#0f172a">Environment</Hexagon>\n` +
        `  <ArrToDown id="tag_ad_${uniq}" element-id="blk_knowledge" destination-block-id="blk_agent" action-token-id="${tokA}" arrow-type="orthogonal-down" arrow-length="105" top-arrow-in-id="arr_know_out" inline-arrow-out-id="arr_know_out" noa-count="1" />\n` +
        `  <Arrow id="tag_act_${uniq}" element-id="blk_agent" destination-block-id="blk_env" action-token-id="${tokA}" arrow-type="straight" arrow-length="175" inline-arrow-out-id="arr_actions_out" inline-arrow-in-id="arr_actions_out" noa-count="1">Actions</Arrow>\n` +
        `  <Arrow id="tag_obs_${uniq}" element-id="blk_env" destination-block-id="blk_agent" action-token-id="${tokA}" arrow-type="straight" arrow-length="175" inline-arrow-out-id="arr_obs_out" inline-arrow-in-id="arr_obs_in" noa-count="1">Observations and Experiences</Arrow>\n` +
        `  <ArrToUp id="tag_au_${uniq}" element-id="blk_goals" destination-block-id="blk_agent" action-token-id="${tokA}" arrow-type="orthogonal-up" arrow-length="105" bottom-arrow-in-id="arr_goal_out" inline-arrow-out-id="arr_goal_out" noa-count="1" />\n` +
        `</dpg-diagram>\n`;
    } else if (kind === 'MindMap') {
      const tokA = tokenId;
      snippet = `\n<dpg-diagram id="mm_${uniq}" title="Dynamic Mind Map" bg="#f4efe0" direction="LR" mode="mindmap" action-token-id="${tokA}">\n` +
        `  <Oval element-id="mm_root_${uniq}" action-token-id="${tokA}" bg="#93b9e6" color="#0f172a">Core Topic</Oval>\n` +
        `  <RoundedRect element-id="mm_b1_${uniq}" action-token-id="${tokA}" bg="#bfe4ee" color="#0f172a">Branch 1</RoundedRect>\n` +
        `  <RoundedRect element-id="mm_b2_${uniq}" action-token-id="${tokA}" bg="#cee6b8" color="#0f172a">Branch 2</RoundedRect>\n` +
        `  <RoundedRect element-id="mm_b3_${uniq}" action-token-id="${tokA}" bg="#fbd8bf" color="#0f172a">Branch 3</RoundedRect>\n` +
        `  <Arrow element-id="mm_root_${uniq}" destination-block-id="mm_b1_${uniq}" action-token-id="${tokA}"></Arrow>\n` +
        `  <Arrow element-id="mm_root_${uniq}" destination-block-id="mm_b2_${uniq}" action-token-id="${tokA}"></Arrow>\n` +
        `  <Arrow element-id="mm_root_${uniq}" destination-block-id="mm_b3_${uniq}" action-token-id="${tokA}"></Arrow>\n` +
        `</dpg-diagram>\n`;
    } else if (kind === 'Carousel') {
      const tokA = tokenId;
      snippet = `\n<dpg-diagram id="car_${uniq}" title="Multi-Slide Diagrams" bg="#f4efe0" autoplay="true" interval="7000" action-token-id="${tokA}">\n` +
        `  <dpg-slide title="Slide 1: Overview">\n` +
        `    <Oval element-id="s1_a_${uniq}" action-token-id="${tokA}" bg="#93b9e6">Input</Oval>\n` +
        `    <Rectangle element-id="s1_b_${uniq}" action-token-id="${tokA}" bg="#bfe4ee">Process</Rectangle>\n` +
        `    <Arrow element-id="s1_a_${uniq}" destination-block-id="s1_b_${uniq}" action-token-id="${tokA}"></Arrow>\n` +
        `  </dpg-slide>\n` +
        `  <dpg-slide title="Slide 2: Storage">\n` +
        `    <Hexagon element-id="s2_a_${uniq}" action-token-id="${tokA}" bg="#fbd8bf">Engine</Hexagon>\n` +
        `    <Cylinder element-id="s2_b_${uniq}" action-token-id="${tokA}" bg="#cfc6e3">Database</Cylinder>\n` +
        `    <Arrow element-id="s2_a_${uniq}" destination-block-id="s2_b_${uniq}" action-token-id="${tokA}"></Arrow>\n` +
        `  </dpg-slide>\n` +
        `</dpg-diagram>\n`;
    } else if (kind === 'ERModel') {
      const tokA = tokenId;
      snippet = `\n<dpg-diagram id="er_${uniq}" title="Entity-Relationship (ER) Model" bg="#f4efe0" direction="LR" action-token-id="${tokA}">\n` +
        `  <KeyAttribute element-id="er_id_${uniq}" action-token-id="${tokA}" bg="#fde68a">Student_ID</KeyAttribute>\n` +
        `  <Entity element-id="er_stu_${uniq}" action-token-id="${tokA}" bg="#bfe4ee">Student</Entity>\n` +
        `  <Relationship element-id="er_rel_${uniq}" action-token-id="${tokA}" bg="#fbd8bf">Enrolls</Relationship>\n` +
        `  <Entity element-id="er_crs_${uniq}" action-token-id="${tokA}" bg="#cee6b8">Course</Entity>\n` +
        `  <Arrow element-id="er_id_${uniq}" destination-block-id="er_stu_${uniq}" arrow-type="minus" action-token-id="${tokA}"></Arrow>\n` +
        `  <Arrow element-id="er_stu_${uniq}" destination-block-id="er_rel_${uniq}" arrow-type="minus" action-token-id="${tokA}">M</Arrow>\n` +
        `  <Arrow element-id="er_rel_${uniq}" destination-block-id="er_crs_${uniq}" arrow-type="minus" action-token-id="${tokA}">N</Arrow>\n` +
        `</dpg-diagram>\n`;
    } else if (kind === 'Arrow') {
      snippet = `<Arrow id="tag_${uniq}" element-id="${prevBlockId}" destination-block-id="${elementId}" action-token-id="${tokenId}" arrow-type="straight" arrow-length="130" inline-arrow-out-id="${arrowId}_out" inline-arrow-in-id="${arrowId}_in" noa-count="1">Flow Label</Arrow>`;
    } else if (kind === 'ArrToDown') {
      snippet = `<ArrToDown id="tag_${uniq}" element-id="${prevBlockId}" destination-block-id="${elementId}" action-token-id="${tokenId}" arrow-type="orthogonal-down" arrow-length="110" inline-arrow-out-id="${arrowId}_out" top-arrow-in-id="${arrowId}_top_in" noa-count="1" />`;
    } else if (kind === 'ArrToUp') {
      snippet = `<ArrToUp id="tag_${uniq}" element-id="${prevBlockId}" destination-block-id="${elementId}" action-token-id="${tokenId}" arrow-type="orthogonal-up" arrow-length="110" inline-arrow-out-id="${arrowId}_out" bottom-arrow-in-id="${arrowId}_bot_in" noa-count="1" />`;
    } else {
      const defaults = {
        Rectangle: { bg: '#fbd8bf', color: '#0f172a', label: 'Block Title', area: 7600 },
        Oval: { bg: '#93b9e6', color: '#0f172a', label: 'Process / Agent', area: 14600 },
        Hexagon: { bg: '#cfc6e3', color: '#0f172a', label: 'Environment / Module', area: 16200 },
        Diamond: { bg: '#fde68a', color: '#0f172a', label: 'Condition?', area: 12200 },
        Circle: { bg: '#bfe4ee', color: '#0f172a', label: 'Node', area: 8400 }
      };
      const d = defaults[kind] || defaults.Rectangle;
      const openContainerIfEmpty = !/<dpg-diagram/i.test(val)
        ? `\n<dpg-diagram id="diag_${uniq}" title="Block Diagram" bg="#f4efe0" responsive="auto" action-token-id="${tokenId}">\n  `
        : `\n  `;
      const closeContainerIfEmpty = !/<dpg-diagram/i.test(val) ? `\n</dpg-diagram>\n` : `\n`;
      snippet = `${openContainerIfEmpty}<${kind} id="tag_${uniq}" element-id="${elementId}" destination-block-id="" action-token-id="${tokenId}" arrow-type="straight" noa-count="1" area="${d.area}" inline-arrow-out-id="${arrowId}_out" inline-arrow-in-id="${arrowId}_in" bg="${d.bg}" color="${d.color}">${d.label}</${kind}>${closeContainerIfEmpty}`;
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
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#34d399; border-color:rgba(16,185,129,0.45); background:rgba(16,185,129,0.14);" onclick="window.insertDiagramQuickTag('${tId}', 'MindMap', '${cId}')" title="Insert Dynamic Expandable Mind Map"><i class="ri-mind-map"></i> Mind Map</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#fbbf24; border-color:rgba(245,158,11,0.45); background:rgba(245,158,11,0.14);" onclick="window.insertDiagramQuickTag('${tId}', 'Carousel', '${cId}')" title="Insert Multi-Slide Carousel Diagram"><i class="ri-slideshow-line"></i> Carousel</button>
        <button type="button" class="sol-palette-btn dpg-palette-diag-btn" style="color:#38bdf8; border-color:rgba(56,189,248,0.45); background:rgba(56,189,248,0.14);" onclick="window.insertDiagramQuickTag('${tId}', 'ERModel', '${cId}')" title="Insert Entity-Relationship (ER) Model"><i class="ri-flow-chart"></i> ER Model</button>
        <a href="/canvas-draw.html" target="_blank" style="margin-left:auto; font-size:0.7rem; color:#34d399; text-decoration:none; display:inline-flex; align-items:center; gap:3px; font-weight:700;" title="Open Visual Canvas Draw Studio"><i class="ri-artboard-line"></i> Canvas Draw</a>
        <a href="/overview/index.html#module-13" target="_blank" style="font-size:0.7rem; color:#93c5fd; text-decoration:none; display:inline-flex; align-items:center; gap:3px;" title="Read Block Diagram Formatting Docs"><i class="ri-book-2-line"></i> Diagram Docs</a>
      </div>
    `;
  }

  global.insertDiagramQuickTag = insertQuickDiagramTag;
  global.renderDiagramQuickButtonsHtml = renderQuickButtonsHtml;
  global.DPGDiagramEngine = {
    SEMANTIC_TAG_CATALOG,
    preFormatRichMarkup,
    parseCustomDiagramMarkup,
    computeDiagramLayout,
    computeNodeDimensions,
    drawShapePrimitive,
    drawConnectorEdge,
    renderDiagramToCanvas,
    mountAll,
    verifyActionTokens,
    issueDiagramTagToken,
    crawlPublishedDocTokens,
    provisionOrphanTagsClientSide,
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
