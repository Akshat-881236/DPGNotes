/**
 * DPGNotes Support Help Chatbot Widget
 * Toggled by a small bottom-right Bot Icon on Support pages.
 * Connects to the 3-Component Python Support Engine (/api/support-engine/chat)
 * with Legal Center + Support Tickets Knowledge Base and Action Spyer State Memory.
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
      width: 360px;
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
      height: 290px;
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

  async function sendQuery() {
    const q = input.value.trim();
    if (!q) return;
    input.value = '';
    sendBtn.disabled = true;
    appendMsg('user', q);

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
      let res = await fetch(`${apiBase}/api/support-engine/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history, stateMemory })
      });
      if (!res.ok) {
        res = await fetch(`${apiBase}/api/ai/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: q,
            history,
            context: { pageContext: 'DPGNotes Support & Legal Helpdesk', stateMemory }
          })
        });
      }
      const data = await res.json();
      thinking.remove();
      appendMsg('ai', data.answer || 'No response received.', data.domActions || []);
    } catch (err) {
      thinking.remove();
      appendMsg('ai', 'Could not reach Support AI right now. Please try browsing Community Tickets or Legal Center.');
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
