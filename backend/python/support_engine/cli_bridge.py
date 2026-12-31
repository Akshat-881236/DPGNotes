"""CLI bridge allowing Node.js Express backend to invoke the 3-component Python Support Engine."""
import json
import os
import sys
from pathlib import Path

ROOT_PY = Path(__file__).resolve().parent.parent
if str(ROOT_PY) not in sys.path:
    sys.path.insert(0, str(ROOT_PY))

from dotenv import load_dotenv
load_dotenv(ROOT_PY.parent / ".env")

import firebase_admin
from firebase_admin import credentials, firestore
from support_engine import SupportKnowledgeBase, ActionSpyerMemory, SupportInferenceEngine


def _init_db():
    if not firebase_admin._apps:
        sa_path = ROOT_PY.parent / "serviceAccountKey.json"
        if sa_path.exists():
            try:
                data = json.loads(sa_path.read_text(encoding="utf-8"))
                if data.get("private_key") and data["private_key"] != "REPLACE_ME":
                    data["private_key"] = data["private_key"].replace("\\n", "\n")
                    firebase_admin.initialize_app(credentials.Certificate(data))
                    return firestore.client()
            except Exception:
                pass
        try:
            firebase_admin.initialize_app()
            return firestore.client()
        except Exception:
            return None
    try:
        return firestore.client()
    except Exception:
        return None


def main():
    raw = sys.stdin.read().strip() or "{}"
    payload = json.loads(raw)
    action = payload.get("action", "recommend")

    db = _init_db()
    kb = SupportKnowledgeBase(db_client=db)
    memory = ActionSpyerMemory()
    engine = SupportInferenceEngine(kb, memory)

    if action == "crawl":
        db_data = kb.crawl_all(force=True)
        print(json.dumps({"success": True, "stats": db_data.get("stats", {})}))
    elif action == "chat":
        q = str(payload.get("question") or "")
        hist = payload.get("history") or []
        mem = memory.normalize_state_memory(payload.get("stateMemory"))
        ctx = kb.search_for_chatbot(q)
        res = memory.answer_support_chatbot(q, hist, ctx, mem)
        print(json.dumps({"success": True, **res}))
    else:
        res = engine.recommend_similar_tickets(
            category=str(payload.get("category") or ""),
            problem=str(payload.get("problem") or ""),
            situation=str(payload.get("situation") or ""),
            raw_state_memory=payload.get("stateMemory") or {},
        )
        print(json.dumps({"success": True, **res}))


if __name__ == "__main__":
    main()
