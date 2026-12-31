"""
Component 2: Support Engine Memory ("Action Spyer")
Maintains Current State Memory from client-side Action Spyer telemetry (cookies + IndexedDB)
and uses Gemini API Key via the OpenAI Python SDK compatibility layer to assign internal
Priority Scores to Rule 2 sorted tickets and power the Support Help Chatbot.
"""

import json
import os
import re
import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger("SupportEngine.Memory")

try:
    from openai import OpenAI
except ImportError:
    OpenAI = None


GEMINI_OPENAI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"
DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_OPENAI_MODEL", "gemini-2.0-flash")


class ActionSpyerMemory:
    """
    Perceives Current State Memory (visit pattern, environment, device/location hints,
    recent actions) and integrates Gemini API Key via OpenAI client for AI Priority Scoring
    and Help Chatbot intelligence.
    """

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or ""
        self.client = None
        if OpenAI and self.api_key:
            try:
                self.client = OpenAI(
                    api_key=self.api_key,
                    base_url=GEMINI_OPENAI_BASE_URL,
                )
            except Exception as exc:
                logger.warning("Failed initializing OpenAI-compatible Gemini client: %s", exc)

    def normalize_state_memory(self, raw_memory: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        """Normalizes Current State Memory payload from cookies & IndexedDB Action Spyer."""
        mem = raw_memory if isinstance(raw_memory, dict) else {}
        return {
            "currentPage": str(mem.get("currentPage") or "/support/create-ticket.html"),
            "visitedPages": list(mem.get("visitedPages") or [])[-20:],
            "recentEvents": list(mem.get("recentEvents") or [])[-25:],
            "deviceType": str(mem.get("deviceType") or "desktop"),
            "timezone": str(mem.get("timezone") or "Asia/Kolkata"),
            "language": str(mem.get("language") or "en"),
            "referrer": str(mem.get("referrer") or ""),
            "viewport": str(mem.get("viewport") or ""),
            "sessionDurationSec": int(mem.get("sessionDurationSec") or 0),
        }

    def assign_priority_scores(
        self,
        rule2_tickets: List[Dict[str, Any]],
        draft_problem: str,
        draft_situation: str,
        state_memory: Dict[str, Any],
    ) -> Dict[str, float]:
        """
        Reads Rule 2 sorted tickets in JSON format and Current State Memory,
        then uses Gemini API (via OpenAI client) to assign internal Priority Scores [0..100].
        Falls back to deterministic heuristic scoring if Gemini is offline.
        """
        scores: Dict[str, float] = {}
        if not rule2_tickets:
            return scores

        # Heuristic baseline
        for t in rule2_tickets:
            base = min(40.0, float(t.get("answersCount", 0)) * 12.0 + float(t.get("likes", 0)) * 2.5)
            scores[t["id"]] = round(base, 2)

        if not self.client:
            return scores

        compact_tickets = [
            {
                "id": t["id"],
                "title": t.get("title", ""),
                "situation": t.get("rawDescription", "")[:500],
                "answersCount": t.get("answersCount", 0),
                "likes": t.get("likes", 0),
            }
            for t in rule2_tickets[:12]
        ]

        prompt_payload = {
            "userDraft": {
                "problem": draft_problem[:300],
                "situation": draft_situation[:1000],
            },
            "currentStateMemory": state_memory,
            "candidateTickets": compact_tickets,
        }

        try:
            completion = self.client.chat.completions.create(
                model=DEFAULT_GEMINI_MODEL,
                temperature=0.1,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are the DPGNotes Support Engine Memory Scorer. "
                            "Given userDraft, currentStateMemory (visit history, device, events), and candidateTickets JSON, "
                            "return ONLY valid JSON mapping each ticket id to a numeric priorityScore between 0 and 100 "
                            "based on semantic relevance and whether the ticket solves the user's current situation. "
                            'Example: {"ticketId1": 88.5, "ticketId2": 22.0}'
                        ),
                    },
                    {"role": "user", "content": json.dumps(prompt_payload, ensure_ascii=False)},
                ],
            )
            raw_reply = (completion.choices[0].message.content or "").strip()
            json_match = re.search(r"\{[\s\S]*\}", raw_reply)
            if json_match:
                parsed = json.loads(json_match.group(0))
                if isinstance(parsed, dict):
                    for tid, val in parsed.items():
                        try:
                            scores[str(tid)] = max(0.0, min(100.0, float(val)))
                        except (TypeError, ValueError):
                            pass
        except Exception as exc:
            logger.warning("Gemini OpenAI priority scoring fallback triggered: %s", exc)

        return scores

    def answer_support_chatbot(
        self,
        question: str,
        history: List[Dict[str, str]],
        kb_context: Dict[str, Any],
        state_memory: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Generates a helpful Support & Legal Chatbot response using Gemini via OpenAI SDK,
        plus optional structured DOM actions for frontend JavaScript.
        """
        legal_snippets = "\n".join(
            f"- [{p['title']}]({p['url']}): {p['content'][:650]}"
            for p in kb_context.get("legalPages", [])
        )
        ticket_snippets = "\n".join(
            f"- [{t['title']}]({t['url']}) [Category: {t['category']}, Answers: {t['answersCount']}]: {t['rawDescription'][:350]}"
            for t in kb_context.get("tickets", [])
        )

        dom_actions: List[Dict[str, str]] = []
        q_low = (question or "").lower()
        if any(k in q_low for k in ["create ticket", "new ticket", "raise ticket", "submit ticket"]):
            dom_actions.append({"type": "navigate", "label": "Open Create Ticket", "url": "/support/create-ticket.html"})
        if any(k in q_low for k in ["legal", "privacy", "terms", "disclaimer", "mdu", "ownership", "dpgcoins policy", "ticket policy"]):
            dom_actions.append({"type": "navigate", "label": "Open Legal Center", "url": "/legal/index.html"})
        if any(k in q_low for k in ["earn", "dpgcoin", "coin"]):
            dom_actions.append({"type": "navigate", "label": "Earn DPGCoins Guide", "url": "/earnCoin.html"})

        if not self.client:
            # Deterministic Knowledge Base fallback when Gemini API key is absent
            top_ticket = (kb_context.get("tickets") or [None])[0]
            top_legal = (kb_context.get("legalPages") or [None])[0]
            parts = ["Here is what I found in the DPGNotes Support & Legal Knowledge Base:"]
            if top_ticket:
                parts.append(f"- **Related Ticket:** [{top_ticket['title']}]({top_ticket['url']}) ({top_ticket['category']})")
            if top_legal:
                parts.append(f"- **Policy Reference:** [{top_legal['title']}]({top_legal['url']}) — {top_legal['content'][:220]}...")
            if not top_ticket and not top_legal:
                parts.append("Please describe your question or visit `/support/create-ticket.html` to raise a ticket.")
            return {"answer": "\n".join(parts), "domActions": dom_actions, "source": "knowledge-base-fallback"}

        messages: List[Dict[str, str]] = [
            {
                "role": "system",
                "content": (
                    "You are DPGNotes Support & Legal Intelligence Bot. "
                    "DPGNotes is owned and maintained by Akshat Network Hub and is independent of MDU Rohtak and DPG Degree College / DPG STM. "
                    "Answer concisely using the crawled Legal Center policies and Support Tickets below. "
                    "Include clickable relative markdown links (like `/legal/dpgcoins-policy.html` or `/support/index.html?query-card-id=...`) when helpful.\n\n"
                    f"=== LEGAL CENTER KNOWLEDGE ===\n{legal_snippets}\n\n"
                    f"=== SUPPORT TICKETS KNOWLEDGE ===\n{ticket_snippets}\n\n"
                    f"=== CURRENT USER STATE MEMORY ===\n{json.dumps(state_memory)}"
                ),
            }
        ]
        for h in (history or [])[-6:]:
            role = "assistant" if h.get("role") in ("ai", "assistant") else "user"
            txt = str(h.get("text") or h.get("content") or "").strip()
            if txt:
                messages.append({"role": role, "content": txt})
        messages.append({"role": "user", "content": question})

        try:
            completion = self.client.chat.completions.create(
                model=DEFAULT_GEMINI_MODEL,
                temperature=0.3,
                messages=messages,
            )
            answer_text = (completion.choices[0].message.content or "").strip()
            return {"answer": answer_text, "domActions": dom_actions, "source": "gemini-openai-support-engine"}
        except Exception as exc:
            logger.warning("Gemini chatbot call failed: %s", exc)
            return {
                "answer": "I encountered a temporary AI connection issue, but you can browse similar tickets in the Support Desk or Legal Center.",
                "domActions": dom_actions,
                "source": "error-fallback",
            }
