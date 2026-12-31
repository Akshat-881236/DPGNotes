"""
Component 1: Support Engine Knowledge Base
Crawls all Support Channel tickets (Firestore) and all Legal Center / About HTML pages,
stores structured data in a JSON runtime database, and provides retrieval methods
for the Support Help Chatbot and Pre-Submission Inference Engine.
"""

import json
import os
import re
import time
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional
from bs4 import BeautifulSoup

logger = logging.getLogger("SupportEngine.KnowledgeBase")

BASE_DIR = Path(__file__).resolve().parent
RUNTIME_DB_DIR = BASE_DIR / "runtime_db"
RUNTIME_DB_FILE = RUNTIME_DB_DIR / "support_knowledge_base.json"
DEFAULT_PUBLIC_DIR = BASE_DIR.parent.parent.parent / "public"


class SupportKnowledgeBase:
    """Crawls and caches Support Tickets and Legal Center pages in a JSON runtime DB."""

    def __init__(self, db_client: Any = None, public_dir: Optional[Path] = None, cache_ttl_sec: int = 300):
        self.db_client = db_client
        self.public_dir = Path(public_dir) if public_dir else DEFAULT_PUBLIC_DIR
        self.cache_ttl_sec = cache_ttl_sec
        RUNTIME_DB_DIR.mkdir(parents=True, exist_ok=True)
        self._memory_cache: Optional[Dict[str, Any]] = None
        self._last_crawl_ts: float = 0.0

    def _clean_text(self, text: str) -> str:
        return re.sub(r"\s+", " ", str(text or "")).strip()

    def _crawl_legal_and_about_pages(self) -> List[Dict[str, Any]]:
        """Extracts readable content from all Legal Center HTML files and about.html."""
        pages: List[Dict[str, Any]] = []
        legal_dir = self.public_dir / "legal"
        targets: List[Path] = []
        if legal_dir.exists():
            targets.extend(sorted(legal_dir.glob("*.html")))
        about_file = self.public_dir / "about.html"
        if about_file.exists():
            targets.append(about_file)

        for html_path in targets:
            try:
                raw_html = html_path.read_text(encoding="utf-8", errors="ignore")
                soup = BeautifulSoup(raw_html, "html.parser")
                for tag in soup(["script", "style", "noscript", "svg"]):
                    tag.decompose()
                title = self._clean_text(soup.title.string if soup.title and soup.title.string else html_path.stem)
                headings = [self._clean_text(h.get_text(" ")) for h in soup.find_all(["h1", "h2", "h3"])]
                headings = [h for h in headings if h][:18]
                main_el = soup.find("main") or soup.find("article") or soup.body
                body_text = self._clean_text(main_el.get_text(" ") if main_el else soup.get_text(" "))
                rel_url = "/" + html_path.relative_to(self.public_dir).as_posix()
                pages.append({
                    "id": html_path.stem,
                    "url": rel_url,
                    "title": title,
                    "headings": headings,
                    "content": body_text[:6000],
                })
            except Exception as exc:
                logger.warning("Failed crawling legal page %s: %s", html_path, exc)
        return pages

    def _crawl_support_tickets(self) -> List[Dict[str, Any]]:
        """Crawls all tickets from Firestore `support_tickets` collection."""
        tickets: List[Dict[str, Any]] = []
        if not self.db_client:
            return tickets
        try:
            docs = self.db_client.collection("support_tickets").stream()
            for doc in docs:
                data = doc.to_dict() or {}
                raw_desc = str(data.get("rawDescription") or data.get("description") or "")
                answers = data.get("answers") or []
                clean_answers = []
                for ans in answers:
                    if isinstance(ans, dict) and not ans.get("flagged"):
                        clean_answers.append({
                            "authorName": str(ans.get("authorName") or "Community Member"),
                            "body": self._clean_text(ans.get("body") or "")[:1200],
                        })
                tickets.append({
                    "id": doc.id,
                    "category": str(data.get("category") or "General"),
                    "title": self._clean_text(data.get("title") or ""),
                    "rawDescription": self._clean_text(raw_desc)[:3000],
                    "status": str(data.get("status") or "open"),
                    "likes": int(data.get("likes") or 0),
                    "views": int(data.get("views") or 0),
                    "answersCount": len(clean_answers),
                    "answers": clean_answers[:8],
                    "creatorType": str(data.get("creatorType") or "guest"),
                    "creatorName": str(data.get("name") or data.get("guestId") or "User"),
                    "createdAtMs": int(data.get("createdAtMs") or 0),
                    "url": f"/support/index.html?query-card-id={doc.id}",
                })
        except Exception as exc:
            logger.warning("Failed crawling Firestore support_tickets: %s", exc)
        return tickets

    def crawl_all(self, force: bool = False) -> Dict[str, Any]:
        """Crawls tickets and legal pages, writes runtime JSON database, and caches it."""
        now = time.time()
        if not force and self._memory_cache and (now - self._last_crawl_ts) < self.cache_ttl_sec:
            return self._memory_cache

        tickets = self._crawl_support_tickets()
        legal_pages = self._crawl_legal_and_about_pages()
        payload = {
            "updatedAt": int(now * 1000),
            "stats": {
                "ticketCount": len(tickets),
                "legalPageCount": len(legal_pages),
            },
            "tickets": tickets,
            "legalPages": legal_pages,
        }
        try:
            RUNTIME_DB_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception as exc:
            logger.warning("Unable to persist runtime DB JSON: %s", exc)

        self._memory_cache = payload
        self._last_crawl_ts = now
        return payload

    def load_db(self, allow_stale: bool = True) -> Dict[str, Any]:
        """Loads runtime JSON database from memory, disk, or fresh crawl."""
        if self._memory_cache and (allow_stale or (time.time() - self._last_crawl_ts) < self.cache_ttl_sec):
            return self._memory_cache
        if RUNTIME_DB_FILE.exists():
            try:
                data = json.loads(RUNTIME_DB_FILE.read_text(encoding="utf-8"))
                self._memory_cache = data
                if self.db_client and (time.time() - (data.get("updatedAt", 0) / 1000.0)) >= self.cache_ttl_sec:
                    return self.crawl_all(force=True)
                return data
            except Exception as exc:
                logger.warning("Corrupt runtime DB JSON, re-crawling: %s", exc)
        return self.crawl_all(force=True)

    def get_tickets_by_category(self, category: str) -> List[Dict[str, Any]]:
        """Rule 2 helper: returns tickets matching the exact target category."""
        db = self.load_db()
        target = (category or "").strip().lower()
        if not target:
            return []
        return [t for t in db.get("tickets", []) if (t.get("category") or "").strip().lower() == target]

    def search_for_chatbot(self, query: str, max_legal: int = 4, max_tickets: int = 5) -> Dict[str, Any]:
        """Retrieves relevant Legal Center pages and Support Tickets for the Help Chatbot."""
        db = self.load_db()
        tokens = set(re.findall(r"[a-z0-9]{3,}", (query or "").lower()))

        def score_item(text: str) -> int:
            if not tokens:
                return 0
            low = text.lower()
            return sum(1 for tok in tokens if tok in low)

        legal_scored = []
        for p in db.get("legalPages", []):
            s = score_item(f"{p.get('title','')} {' '.join(p.get('headings', []))} {p.get('content','')}")
            legal_scored.append((s, p))
        legal_scored.sort(key=lambda x: x[0], reverse=True)

        ticket_scored = []
        for t in db.get("tickets", []):
            ans_txt = " ".join(a.get("body", "") for a in t.get("answers", []))
            s = score_item(f"{t.get('category','')} {t.get('title','')} {t.get('rawDescription','')} {ans_txt}")
            ticket_scored.append((s, t))
        ticket_scored.sort(key=lambda x: x[0], reverse=True)

        return {
            "legalPages": [p for s, p in legal_scored[:max_legal] if s > 0] or db.get("legalPages", [])[:2],
            "tickets": [t for s, t in ticket_scored[:max_tickets] if s > 0] or db.get("tickets", [])[:3],
            "stats": db.get("stats", {}),
        }
