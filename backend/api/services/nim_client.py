"""
nim_client.py — NVIDIA NIM (OpenAI-compatible) LLM client.

Replaces claude_client.py. Uses the OpenAI SDK pointed at NVIDIA's NIM
endpoint. Supports the Nemotron streaming + reasoning model.

One-line model swap: change MODEL_NAME below.
"""

import re
import json
import logging
from typing import List, Dict, Any

from openai import OpenAI
from config import settings
from schemas import DatasetSchema, ChatMessage
from services.prompt_template import SYSTEM_PROMPT

logger = logging.getLogger("api.services.nim_client")

# ─────────────────────────────────────────────
# Model constant — change here to swap models.
# ─────────────────────────────────────────────
MODEL_NAME = settings.nvidia_model  # e.g. "nvidia/nemotron-3-ultra-550b-a55b"

NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1"


# ─────────────────────────────────────────────
# Schema formatter (unchanged from claude_client)
# ─────────────────────────────────────────────
def format_schema(schema: DatasetSchema) -> str:
    lines = []
    lines.append(f"Database Engine: {schema.engine}")
    lines.append("Tables and Columns:")
    for table in schema.tables:
        lines.append(f"- Table: {table.name}")
        for col in table.columns:
            pk_str = " (Primary Key)" if col.primary_key else ""
            lines.append(f"  - {col.name}: {col.type}{pk_str}")
        if table.foreign_keys:
            lines.append("  - Foreign Keys:")
            for fk in table.foreign_keys:
                lines.append(f"    - {fk.column} references {fk.references_table}({fk.references_column})")
    return "\n".join(lines)


# ─────────────────────────────────────────────
# Mock fallback (identical logic to claude_client)
# ─────────────────────────────────────────────
def mock_generate_query(message: str, schema: DatasetSchema) -> Dict[str, Any]:
    """
    Mock query generation when NVIDIA_API_KEY is not configured.
    Supports basic SELECT and DELETE heuristics on the sample schema.
    """
    msg_lower = message.lower()
    engine = schema.engine

    # Extract a valid table name from schema (fallback to generic names if empty)
    table_name = schema.tables[0].name if schema.tables else "customers"
    
    # 1. DELETE User
    if "delete" in msg_lower and "user" in msg_lower:
        if engine == "mongo":
            return {
                "query": {"delete": table_name, "deletes": [{"q": {"id": "123"}, "limit": 1}]},
                "query_type": "DELETE",
                "engine": "mongo",
                "explanation": f"Deletes record with id 123 from the {table_name} collection.",
                "needs_clarification": False
            }
        else:
            return {
                "query": f"DELETE FROM {table_name} WHERE id = 123",
                "query_type": "DELETE",
                "engine": engine,
                "explanation": f"Deletes records from the {table_name} table where the id is 123.",
                "needs_clarification": False
            }

    # 2. SELECT Specific Customer
    elif "id" in msg_lower and "customer" in msg_lower:
        # Extract ID
        import re
        match = re.search(r'\d+', msg_lower)
        cid = match.group(0) if match else "123"
        
        if engine == "mongo":
            return {
                "query": {"find": table_name, "filter": {"id": cid}},
                "query_type": "SELECT",
                "engine": "mongo",
                "explanation": f"Finds record with ID {cid} from the {table_name} collection.",
                "needs_clarification": False
            }
        else:
            return {
                "query": f"SELECT * FROM {table_name} WHERE id = {cid}",
                "query_type": "SELECT",
                "engine": engine,
                "explanation": f"Selects all fields from the {table_name} table where id is {cid}.",
                "needs_clarification": False
            }

    # 3. SELECT All Customers
    elif "customer" in msg_lower or "user" in msg_lower:
        if engine == "mongo":
            return {
                "query": {"find": table_name},
                "query_type": "SELECT",
                "engine": "mongo",
                "explanation": f"Retrieves all records from the {table_name} collection.",
                "needs_clarification": False
            }
        else:
            return {
                "query": f"SELECT * FROM {table_name}",
                "query_type": "SELECT",
                "engine": engine,
                "explanation": f"Selects all records from the {table_name} table.",
                "needs_clarification": False
            }

    # 4. Handle ambiguous/clarification check in mock
    elif "ambiguous" in msg_lower or "clarify" in msg_lower or "what do you mean" in msg_lower:
        return {
            "query": None,
            "query_type": None,
            "engine": engine,
            "explanation": "Could you please clarify if you want to query customers or orders?",
            "needs_clarification": True
        }

    # Default Mock Response
    table_name = schema.tables[0].name if schema.tables else "customers"
    if engine == "mongo":
        return {
            "query": {"find": table_name, "limit": 10},
            "query_type": "SELECT",
            "engine": "mongo",
            "explanation": "Default mock query because NVIDIA_API_KEY is not configured.",
            "needs_clarification": False
        }
    else:
        return {
            "query": f"SELECT * FROM {table_name} LIMIT 10",
            "query_type": "SELECT",
            "engine": engine,
            "explanation": "Default mock query because NVIDIA_API_KEY is not configured.",
            "needs_clarification": False
        }


# ─────────────────────────────────────────────
# JSON extraction helper
# ─────────────────────────────────────────────
def extract_json(text: str) -> str:
    """
    Strips common wrapper patterns from LLM output to isolate raw JSON.

    Handles:
      - ```json ... ``` fences
      - ``` ... ``` fences (any language tag)
      - Leading/trailing prose outside the JSON object
    """
    # 1. Try ```json ... ``` fence
    match = re.search(r'```json\s*(.*?)\s*```', text, re.DOTALL)
    if match:
        return match.group(1).strip()

    # 2. Try ``` ... ``` fence (any tag)
    match = re.search(r'```[a-zA-Z]*\s*(.*?)\s*```', text, re.DOTALL)
    if match:
        return match.group(1).strip()

    # 3. Try to extract a bare JSON object { ... } from anywhere in the text
    match = re.search(r'(\{.*\})', text, re.DOTALL)
    if match:
        return match.group(1).strip()

    return text.strip()


# ─────────────────────────────────────────────
# Response field validator (shared by both attempts)
# ─────────────────────────────────────────────
def _validate_parsed_response(parsed: dict, schema: DatasetSchema, raw_text: str) -> Dict[str, Any]:
    """
    Validates that the parsed JSON dict contains the required fields and types.
    Raises LLMParseError on any violation.
    Returns the (possibly mutated) dict on success.
    """
    if not isinstance(parsed, dict):
        raise LLMParseError("Response is not a JSON object/dictionary.")

    # Normalise needs_clarification
    needs_clarification = parsed.get("needs_clarification", False)
    if not isinstance(needs_clarification, bool):
        needs_clarification = str(needs_clarification).lower() in ("true", "1")
    parsed["needs_clarification"] = needs_clarification

    if needs_clarification:
        if "explanation" not in parsed or not parsed["explanation"]:
            raise LLMParseError("Missing required field 'explanation' for clarification request.")
        parsed.setdefault("query", None)
        parsed.setdefault("query_type", None)
        if "engine" not in parsed:
            parsed["engine"] = schema.engine
    else:
        for key in ("query", "query_type", "engine"):
            if key not in parsed or parsed[key] is None:
                raise LLMParseError(f"Missing required field '{key}' in LLM response. Raw: {raw_text}")
        if not isinstance(parsed["query"], str):
            raise LLMParseError("Field 'query' must be a string.")
        if parsed["query_type"] not in ("SELECT", "INSERT", "UPDATE", "DELETE"):
            raise LLMParseError("Field 'query_type' must be SELECT, INSERT, UPDATE, or DELETE.")
        if parsed["engine"] not in ("postgres", "mongo", "duckdb"):
            raise LLMParseError("Field 'engine' must be postgres, mongo, or duckdb.")

    return parsed


# ─────────────────────────────────────────────
# Custom exception (same name/semantics as before)
# ─────────────────────────────────────────────
class LLMParseError(Exception):
    """Raised when the LLM returns invalid JSON or is missing required fields."""
    pass


# ─────────────────────────────────────────────
# Streaming collector
# ─────────────────────────────────────────────
def _collect_stream(stream) -> str:
    """
    Consumes a streaming OpenAI chat completion and returns only the
    assistant's content text (delta.content). Ignores reasoning_content
    (the model's internal thinking tokens).
    """
    content_parts: List[str] = []
    for chunk in stream:
        if not chunk.choices:
            continue
        delta = chunk.choices[0].delta
        # Only collect the actual output content — not reasoning_content
        if delta.content is not None:
            content_parts.append(delta.content)
    return "".join(content_parts)


# ─────────────────────────────────────────────
# NIM Client
# ─────────────────────────────────────────────
class NIMClient:
    """
    NVIDIA NIM LLM client using the OpenAI-compatible chat completions API.
    Falls back to mock mode when NVIDIA_API_KEY is not set.
    """

    def __init__(self):
        self.api_key = settings.nvidia_api_key
        if self.api_key:
            self.client = OpenAI(
                base_url=NVIDIA_BASE_URL,
                api_key=self.api_key
            )
            logger.info(f"NIMClient initialised with model: {MODEL_NAME}")
        else:
            logger.warning("NVIDIA_API_KEY not configured. Running NIMClient in MOCK mode.")
            self.client = None

    def _call_api(self, messages: list) -> str:
        """
        Makes a single streaming API call and returns the collected content text.
        Uses enable_thinking + reasoning_budget matching the Nemotron model's spec.
        """
        stream = self.client.chat.completions.create(
            model=MODEL_NAME,
            messages=messages,
            temperature=0.1,
            top_p=0.95,
            max_tokens=1000,
            extra_body={
                "chat_template_kwargs": {"enable_thinking": True},
                "reasoning_budget": 4096  # Conservative budget; increase if needed
            },
            stream=True
        )
        return _collect_stream(stream)

    def _parse_and_validate(self, raw_text: str, schema: DatasetSchema) -> Dict[str, Any]:
        """
        Extracts JSON from raw_text, parses it, and validates all required fields.
        Raises LLMParseError on any problem.
        """
        json_text = extract_json(raw_text)
        try:
            parsed = json.loads(json_text)
        except json.JSONDecodeError as e:
            raise LLMParseError(f"Response is not valid JSON. Error: {str(e)}. Raw: {raw_text}")
        return _validate_parsed_response(parsed, schema, raw_text)

    async def generate_query(
        self,
        message: str,
        schema: DatasetSchema,
        conversation_history: List[ChatMessage]
    ) -> Dict[str, Any]:
        """
        Submits the schema, user question, and conversation history to the
        NVIDIA NIM endpoint and returns the structured JSON output.

        Includes one automatic retry if the first response is not valid JSON.
        """
        if not self.client:
            logger.info("NIMClient: Invoking Mock generator.")
            return mock_generate_query(message, schema)

        # Build conversation history (last 5 turns, merge consecutive same-role messages)
        history_slice = conversation_history[-5:]
        history_messages = []
        for h in history_slice:
            if history_messages and history_messages[-1]["role"] == h.role:
                history_messages[-1]["content"] += "\n" + h.content
            else:
                history_messages.append({"role": h.role, "content": h.content})

        # Build the user prompt with formatted schema
        formatted_schema = format_schema(schema)
        user_prompt = (
            f"Here is the database schema:\n{formatted_schema}\n\n"
            f"User Question: {message}\n\n"
            "Return ONLY the JSON object. Start with { and end with }. "
            "Do not add any text, markdown, or explanation outside the JSON."
        )

        # Merge with history or append as new user turn
        if history_messages and history_messages[-1]["role"] == "user":
            history_messages[-1]["content"] += "\n" + user_prompt
        else:
            history_messages.append({"role": "user", "content": user_prompt})

        # Drop leading assistant turns (API requires user-first)
        if history_messages and history_messages[0]["role"] == "assistant":
            history_messages.pop(0)

        # Build full message list: system + history
        messages = [{"role": "system", "content": SYSTEM_PROMPT}] + history_messages

        # ── Attempt 1 ────────────────────────────────────────────────────────
        try:
            raw_text = self._call_api(messages)
        except Exception as e:
            logger.error(f"NVIDIA NIM API call failed: {str(e)}")
            if settings.groq_api_key:
                logger.info("NIMClient: Attempting fallback to Groq...")
                try:
                    groq_client = OpenAI(api_key=settings.groq_api_key, base_url="https://api.groq.com/openai/v1")
                    stream = groq_client.chat.completions.create(
                        model=settings.groq_model,
                        messages=messages,
                        temperature=0.1,
                        top_p=0.95,
                        max_tokens=1000,
                        stream=True
                    )
                    raw_text = ""
                    for chunk in stream:
                        if getattr(chunk.choices[0].delta, "content", None):
                            raw_text += chunk.choices[0].delta.content
                    logger.info("NIMClient: Groq fallback call succeeded.")
                except Exception as groq_e:
                    logger.error(f"Groq API call failed: {str(groq_e)}")
                    logger.info("NIMClient: Falling back to Mock generator due to all API errors.")
                    return mock_generate_query(message, schema)
            else:
                logger.info("NIMClient: Falling back to Mock generator due to API error.")
                return mock_generate_query(message, schema)

        try:
            return self._parse_and_validate(raw_text, schema)
        except LLMParseError as first_err:
            logger.warning(
                f"NIMClient: First response failed JSON parse — retrying once. "
                f"Error: {first_err}"
            )

        # ── Attempt 2 (single retry with correction instruction) ──────────────
        retry_messages = messages + [
            {"role": "assistant", "content": raw_text},
            {
                "role": "user",
                "content": (
                    "Your previous response was not valid JSON. "
                    "Return ONLY the JSON object, no other text. "
                    "Start with { and end with }. "
                    "Do not wrap it in markdown code fences."
                )
            }
        ]
        try:
            raw_text_retry = self._call_api(retry_messages)
            return self._parse_and_validate(raw_text_retry, schema)
        except LLMParseError as retry_err:
            logger.error(f"NIMClient: Retry also failed JSON parse. Error: {retry_err}")
            raise LLMParseError(
                f"LLM returned invalid JSON after retry. Final error: {retry_err}"
            )
        except Exception as e:
            logger.error(f"NIMClient: Retry API call failed: {str(e)}")
            raise LLMParseError(f"LLM API error on retry: {str(e)}")
