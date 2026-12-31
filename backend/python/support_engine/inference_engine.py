"""
Component 3: Support Engine Inference Engine
Production/Expert System rule evaluator implementing Rules 1-4 for pre-submission
similar ticket recommendations without ever exposing Priority Scores or internal rules to the DOM.
"""

import re
from typing import Any, Dict, List
from .knowledge_base import SupportKnowledgeBase
from .memory_action_spyer import ActionSpyerMemory


STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "have", "what", "when",
    "where", "which", "your", "how", "can", "are", "was", "were", "will", "not",
    "but", "you", "our", "all", "any", "into", "about", "there", "their", "then",
    "been", "being", "has", "had", "does", "did", "please", "help", "issue", "problem"
}


class SupportInferenceEngine:
    """
    Checks current facts (draft category, problem title, situation description,
    and Current State Memory) against production rules 1-4.
    """

    def __init__(self, knowledge_base: SupportKnowledgeBase, memory: ActionSpyerMemory):
        self.kb = knowledge_base
        self.memory = memory

    def _tokenize(self, text: str) -> List[str]:
        words = re.findall(r"[a-z0-9]{3,}", (text or "").lower())
        return [w for w in words if w not in STOP_WORDS]

    def _phrase_and_word_ratio(self, draft_problem: str, draft_situation: str, ticket: Dict[str, Any]) -> float:
        """
        Rule 3: Computes word and bigram phrase match ratio between the draft's
        Problem/Question/Concern + Describe the Situation and an existing ticket.
        """
        draft_tokens = self._tokenize(f"{draft_problem} {draft_situation}")
        ticket_tokens = self._tokenize(f"{ticket.get('title', '')} {ticket.get('rawDescription', '')}")
        if not draft_tokens or not ticket_tokens:
            return 0.0

        d_set = set(draft_tokens)
        t_set = set(ticket_tokens)
        overlap = len(d_set & t_set)
        word_ratio = overlap / max(1, min(len(d_set), 12))

        d_bigrams = set(zip(draft_tokens, draft_tokens[1:]))
        t_bigrams = set(zip(ticket_tokens, ticket_tokens[1:]))
        phrase_overlap = len(d_bigrams & t_bigrams)
        phrase_ratio = phrase_overlap / max(1, min(len(d_bigrams), 8)) if d_bigrams else 0.0

        return round((word_ratio * 0.65) + (phrase_ratio * 0.35), 4)

    def recommend_similar_tickets(
        self,
        category: str,
        problem: str,
        situation: str,
        raw_state_memory: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Evaluates Production Rules 1-4:
        - Rule 2: Filter tickets under the exact same category.
        - Rule 3: Compute word/phrase match ratio on Problem & Situation; keep strong matches.
        - Rule 4: AI Automated Filtering via Current State Memory (Gemini Priority Score);
                  fallback to Top 3 Rule 3 sorted tickets by Priority Score.
        - Rule 1: Strictly return empty list if no ticket satisfies Rules 2-4.
        Never exposes Priority Score or internal rules in the returned public payload.
        """
        state_memory = self.memory.normalize_state_memory(raw_state_memory)

        # Rule 2: Same category filter
        rule2_tickets = self.kb.get_tickets_by_category(category)
        if not rule2_tickets:
            return {"recommendations": []}  # Rule 1

        # Rule 3: Word/phrase match ratio on Problem + Situation
        rule3_candidates: List[Dict[str, Any]] = []
        for t in rule2_tickets:
            ratio = self._phrase_and_word_ratio(problem, situation, t)
            if ratio >= 0.16:
                rule3_candidates.append({"ticket": t, "matchRatio": ratio})

        if not rule3_candidates:
            return {"recommendations": []}  # Rule 1

        rule3_candidates.sort(key=lambda item: item["matchRatio"], reverse=True)

        # Rule 4: AI Automated Priority Scoring using Current State Memory + Gemini
        priority_map = self.memory.assign_priority_scores(
            [item["ticket"] for item in rule3_candidates],
            problem,
            situation,
            state_memory,
        )

        # Combine matchRatio + internal Priority Score (never exposed to DOM)
        ranked = []
        for item in rule3_candidates:
            t = item["ticket"]
            ai_prio = priority_map.get(t["id"], 0.0)
            combined = (item["matchRatio"] * 60.0) + (ai_prio * 0.4)
            ranked.append((combined, t))

        ranked.sort(key=lambda x: x[0], reverse=True)
        top_three = [t for _, t in ranked[:3]]

        # Sanitize output: never include priorityScore or rule internals
        public_recs = [
            {
                "id": t["id"],
                "title": t["title"],
                "category": t["category"],
                "answersCount": t.get("answersCount", 0),
                "likes": t.get("likes", 0),
                "snippet": (t.get("rawDescription") or "")[:160],
                "url": t.get("url") or f"/support/index.html?query-card-id={t['id']}",
            }
            for t in top_three
        ]
        return {"recommendations": public_recs}
