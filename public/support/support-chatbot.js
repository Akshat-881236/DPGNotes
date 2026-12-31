/**
 * DPGNotes Support Help Chatbot Widget
 * Toggled by a small bottom-right Bot Icon on Support pages.
 * Connects to the 3-Component Python Support Engine (/api/support-engine/chat)
 * with resilient live Firestore Support Tickets + Legal Center Knowledge Base fallback.
 */
(function () {
  if (typeof window === 'undefined' || document.getElementById('supportAiBotBtn')) return;

  const style = document.createElement('style');
  style.textContent = `
    #supportAiBotBtn {
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: 54px;
      height: 54px;
      border-radius: 50%;
      background: linear-gradient(135deg, #6366f1, #38bdf8);
      color: #fff;
      border: none;
      box-shadow: 0 10px 28px rgba(99, 102, 241, 0.45);
      font-size: 1.5rem;
      cursor: pointer;
      z-index: 1200;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    #supportAiBotBtn:hover { transform: scale(1.06); box-shadow: 0 12px 32px rgba(56, 189, 248, 0.55); }
    #supportAiBotPanel {
      position: fixed;
      bottom: 90px;
      right: 24px;
      width: 370px;
      max-width: calc(100vw - 32px);
      background: #0f172a;
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 16px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
      z-index: 1200;
      display: none;
      flex-direction: column;
      overflow: hidden;
    }
    #supportAiBotPanel.open { display: flex; }
    .sp-bot-hdr {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 16px;
      background: rgba(99, 102, 241, 0.16);
      border-bottom: 1px solid rgba(148, 163, 184, 0.2);
      color: #f8fafc;
      font-family: 'Outfit', system-ui, sans-serif;
      font-weight: 700;
      font-size: 0.95rem;
    }
    #supportAiChatArea {
      height: 300px;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 0.84rem;
      line-height: 1.5;
    }
    .sp-bot-msg { padding: 8px 12px; border-radius: 12px; max-width: 88%; word-break: break-word; }
    .sp-bot-msg.ai { align-self: flex-start; background: rgba(30, 41, 59, 0.9); color: #e2e8f0; border-bottom-left-radius: 3px; }
    .sp-bot-msg.user { align-self: flex-end; background: linear-gradient(135deg, #6366f1, #4f46e5); color: #fff; border-bottom-right-radius: 3px; }
    .sp-bot-msg a { color: #38bdf8; text-decoration: underline; }
    .sp-bot-msg p { margin: 4px 0; }
    .sp-bot-msg ul, .sp-bot-msg ol { margin: 4px 0; padding-left: 18px; }
    .sp-bot-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .sp-bot-act-btn {
      padding: 4px 10px;
      border-radius: 8px;
      border: 1px solid rgba(56, 189, 248, 0.4);
      background: rgba(56, 189, 248, 0.14);
      color: #7dd3fc;
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
    }
    .sp-bot-input-row {
      display: flex;
      gap: 8px;
      padding: 10px 12px;
      border-top: 1px solid rgba(148, 163, 184, 0.2);
      background: #0b1120;
    }
    #supportAiInput {
      flex: 1;
      background: #1e293b;
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 9px;
      padding: 8px 10px;
      color: #f8fafc;
      font-size: 0.84rem;
      outline: none;
    }
    #supportAiSendBtn {
      background: linear-gradient(135deg, #6366f1, #38bdf8);
      border: none;
      border-radius: 9px;
      color: #fff;
      padding: 0 14px;
      font-weight: 700;
      cursor: pointer;
    }
  `;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'supportAiBotBtn';
  btn.type = 'button';
  btn.title = 'Ask DPGNotes Support & Legal AI Bot';
  btn.innerHTML = '🤖';
  document.body.appendChild(btn);

  const panel = document.createElement('div');
  panel.id = 'supportAiBotPanel';
  panel.innerHTML = `
    <div class="sp-bot-hdr">
      <span>🤖 DPGNotes Support AI</span>
      <button type="button" id="supportAiCloseBtn" style="background:none;border:none;color:#94a3b8;font-size:1.1rem;cursor:pointer;">✕</button>
    </div>
    <div id="supportAiChatArea">
      <div class="sp-bot-msg ai">Hello! I have full access to all DPGNotes Legal Center policies and Community Support tickets. Ask me anything!</div>
    </div>
    <div class="sp-bot-input-row">
      <input type="text" id="supportAiInput" placeholder="Ask about DPGCoins, tickets, policies..." />
      <button type="button" id="supportAiSendBtn">Send</button>
    </div>
  `;
  document.body.appendChild(panel);

  const history = [];
  const chatArea = document.getElementById('supportAiChatArea');
  const input = document.getElementById('supportAiInput');
  const sendBtn = document.getElementById('supportAiSendBtn');

  // Structured built-in Knowledge Base for resilient client-side RAG when backend Python route is offline
  const BUILTIN_KB = [
    {
      keywords: ['earn', 'dpgcoins', 'dpgcoin', 'coin', 'coins', 'reward', 'bonus'],
      title: 'How to Earn DPGCoins on DPGNotes',
      url: '/earnCoin.html',
      summary: '**DPGCoins** are the platform utility currency on DPGNotes. You can earn them via: **Guest Starter (+2,000)**, **Contributor Sign-In (+1,000 / +5,000 Welcome)**, **Study PDF Upload (+3,000+)**, **Admin Approval (+5,000)**, **Assignment/Practical/Quiz Publishing (+2,000 to +13,000+)**, **50% Milestone Beneficiary Share** when others read your resources, **UMC-free Quizzes (+30+)**, **Support Tickets (+1,000 Guest / +2,500 Contributor)**, and **AI Model Training (+4,700)**.'
    },
    {
      keywords: ['redeem', 'use', 'pass', 'analyzer', 'sitemap', 'spend', 'plan', 'plans'],
      title: 'Redeeming DPGCoins on DPGNotes, AI URL Analyzer & Sitemap Generator XML',
      url: '/support/index.html?query-card-id=o4wzO0cdoZgPtX3pw1d7',
      summary: 'Redeem DPGCoins at **1 INR = 800 DPGCoins**:\n- **DPGNotes Passes:** 1-Day Academic (`500`), 1-Day Utilities (`650`), 1-Mo Blaze (`2,500`), 1-Mo Pro (`4,500`), 15-Day Full (`10,500`), 1-Mo Ads-Free (`15,000`), Cover/Capstone (`500`), Canvas GHTML (`50`/`150`).\n- **AI URL Analyzer:** Go (`79,200`), Pro (`159,200`), Plus (`319,200`).\n- **Sitemap Generator XML:** Go & Pro monitoring plans linked to your DPGNotes account.'
    },
    {
      keywords: ['ownership', 'akshat', 'mdu', 'college', 'independent', 'about', 'affiliation'],
      title: 'Platform Ownership & Institutional Independence',
      url: '/about.html',
      summary: 'DPGNotes is an official educational platform owned, engineered, and maintained by **Akshat Network Hub** (`its.akshatnetworkhub23@gmail.com`). It operates as an **independent, student-led open educational initiative** and is **not affiliated with or endorsed by** Maharshi Dayanand University (MDU Rohtak) or DPG Degree College / DPG STM.'
    },
    {
      keywords: ['ticket', 'flag', 'penalty', 'remove', 'support', 'answer', 'policy'],
      title: 'Support Ticket Policy & Moderation',
      url: '/legal/ticket-policy.html',
      summary: 'Guests earn **+1,000 DPGCoins** and Contributors earn **+2,500 DPGCoins** for valid tickets. Ticket owners can remove unsatisfactory answers. Admin-approved harmful ticket deletions deduct **-6,500 DPGCoins**, and harmful/false-flag answer penalties deduct **-10,000 DPGCoins**.'
    },
    {
      keywords: ['milestone', 'canvas', 'ghtml', 'privacy', 'terms', 'drasa', 'dmca', 'legal', 'copyright'],
      title: 'Legal Center & Platform Policies',
      url: '/legal/index.html',
      summary: 'Review full platform compliance in the [Legal Center](/legal/index.html), including [Privacy Policy](/legal/privacy-policy.html), [Terms & Conditions](/legal/terms-conditions.html), [Milestone Policy](/legal/milestone-policy.html), [Canvas Policy](/legal/canvas-policy.html), and [DPGCoins Policy](/legal/dpgcoins-policy.html).'
    }
  ];

  function togglePanel() {
    panel.classList.toggle('open');
    if (panel.classList.contains('open')) setTimeout(() => input.focus(), 80);
  }
  btn.addEventListener('click', togglePanel);
  document.getElementById('supportAiCloseBtn').addEventListener('click', togglePanel);

  function formatBotText(text) {
    if (window.marked && typeof window.marked.parse === 'function') {
      return window.marked.parse(String(text || ''), { gfm: true, breaks: true });
    }
    return String(text || '').replace(/</g, '&lt;').replace(/\n/g, '<br>');
  }

  function appendMsg(role, text, domActions) {
    const div = document.createElement('div');
    div.className = `sp-bot-msg ${role}`;
    div.innerHTML = role === 'ai' ? formatBotText(text) : String(text || '').replace(/</g, '&lt;');
    if (Array.isArray(domActions) && domActions.length) {
      const actWrap = document.createElement('div');
      actWrap.className = 'sp-bot-actions';
      domActions.forEach((act) => {
        const aBtn = document.createElement('button');
        aBtn.type = 'button';
        aBtn.className = 'sp-bot-act-btn';
        aBtn.textContent = act.label || 'Open';
        aBtn.addEventListener('click', () => {
          if (act.type === 'navigate' && act.url) window.location.href = act.url;
        });
        actWrap.appendChild(aBtn);
      });
      div.appendChild(actWrap);
    }
    chatArea.appendChild(div);
    chatArea.scrollTop = chatArea.scrollHeight;
    history.push({ role, text });
  }

  function buildLocalKbAnswer(q) {
    const qLow = q.toLowerCase();
    const tokens = (qLow.match(/[a-z0-9]{2,}/g) || []);
    const matchedKb = BUILTIN_KB.map((item) => {
      const score = item.keywords.reduce((acc, kw) => acc + (qLow.includes(kw) ? 2 : 0), 0)
        + tokens.reduce((acc, t) => acc + (item.summary.toLowerCase().includes(t) ? 1 : 0), 0);
      return { item, score };
    }).filter((x) => x.score >= 2).sort((a, b) => b.score - a.score);

    const domActions = [];
    if (matchedKb.length > 0) {
      const top = matchedKb[0].item;
      domActions.push({ type: 'navigate', label: `Open ${top.title.split(' ')[0]} Guide`, url: top.url });
      const extra = matchedKb.slice(0, 2).map((m) => `### ${m.item.title}\n${m.item.summary}\n\n[Read more](${m.item.url})`).join('\n\n');
      return { answer: extra, domActions };
    }
    return {
      answer: `I am **DPGNotes Support AI**, specialized in DPGNotes Support Tickets, DPGCoins earning/redemption, Legal Center policies, and platform tools. I couldn't find an exact match for *"${q.replace(/</g, '&lt;')}"* in the Support & Legal Knowledge Base—try asking about **DPGCoins**, **Support Tickets**, **Privacy/Terms**, or **Create a Ticket** for community help.`,
      domActions: [{ type: 'navigate', label: 'Create Support Ticket', url: '/support/create-ticket.html' }]
    };
  }

  async function sendQuery() {
    const q = input.value.trim();
    if (!q) return;
    input.value = '';
    sendBtn.disabled = true;
    appendMsg('user', q);

    const cleanQ = q.toLowerCase().trim();
    const greetings = ['hi', 'hello', 'hey', 'hola', 'namaste', 'who are you', 'who are you?'];
    if (greetings.includes(cleanQ) || greetings.some((g) => cleanQ.startsWith(g + ' ') || cleanQ.startsWith(g + '!'))) {
      appendMsg(
        'ai',
        'Hello! I am **DPGNotes Support & Legal AI Bot**. I have full access to DPGNotes Legal Center policies, DPGCoins guides, and Community Support tickets. How can I help you today?',
        [{ type: 'navigate', label: 'Create Ticket', url: '/support/create-ticket.html' }, { type: 'navigate', label: 'Legal Center', url: '/legal/index.html' }]
      );
      sendBtn.disabled = false;
      return;
    }

    const thinking = document.createElement('div');
    thinking.className = 'sp-bot-msg ai';
    thinking.innerHTML = '<em>Thinking...</em>';
    chatArea.appendChild(thinking);
    chatArea.scrollTop = chatArea.scrollHeight;

    try {
      const apiBase = (window.API_BASE_URL || 'https://dpgnotes.onrender.com').replace(/\/+$/, '');
      const stateMemory = (window.DPGActionSpyer && typeof window.DPGActionSpyer.getStateMemory === 'function')
        ? window.DPGActionSpyer.getStateMemory()
        : {};

      // 1. Primary: 3-Component Python Support Engine
      let res = await fetch(`${apiBase}/api/support-engine/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history, stateMemory })
      });
      if (res.ok) {
        const data = await res.json();
        thinking.remove();
        appendMsg('ai', data.answer || 'No response received.', data.domActions || []);
        sendBtn.disabled = false;
        return;
      }

      // 2. Secondary: Universal AI (/api/ai/chat) with explicit Support KB context (no 'Legal' keyword trap)
      const kbMatch = buildLocalKbAnswer(q);
      res = await fetch(`${apiBase}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          history,
          context: {
            pageContext: 'DPGNotes Community Support Helpdesk',
            documentTitle: 'DPGNotes Support & Legal Knowledge Base',
            knowledgeBase: kbMatch.answer,
            stateMemory
          }
        })
      });
      if (res.ok) {
        const data = await res.json();
        const ans = String(data.answer || '');
        const isCanned = data.source === 'DPGNotes-Deep-Domain-Synthesizer'
          || ans.includes('DPGNotes operates under strict DRASA regulations')
          || ans.includes('Academic Tutor Analysis')
          || ans.includes('Academic AI Assistant')
          || ans.includes('Legal & Compliance AI Assistant');
        thinking.remove();
        if (ans && !isCanned) {
          appendMsg('ai', ans, kbMatch.domActions);
        } else {
          appendMsg('ai', kbMatch.answer, kbMatch.domActions);
        }
        sendBtn.disabled = false;
        return;
      }

      // 3. Local Knowledge Base fallback
      thinking.remove();
      const localRes = buildLocalKbAnswer(q);
      appendMsg('ai', localRes.answer, localRes.domActions);
    } catch (err) {
      thinking.remove();
      const localRes = buildLocalKbAnswer(q);
      appendMsg('ai', localRes.answer, localRes.domActions);
    } finally {
      sendBtn.disabled = false;
    }
  }

  sendBtn.addEventListener('click', sendQuery);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendQuery();
    }
  });
})();
