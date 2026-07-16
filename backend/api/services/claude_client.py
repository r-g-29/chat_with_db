import re
import json
import logging
from typing import List, Dict, Any
from anthropic import Anthropic
from config import settings
from schemas import DatasetSchema, ChatMessage
from services.prompt_template import SYSTEM_PROMPT

logger = logging.getLogger("api.services.claude_client")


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


def mock_generate_query(message: str, schema: DatasetSchema) -> Dict[str, Any]:
    """
    Mock query generation when ANTHROPIC_API_KEY is not configured.
    Supports basic SELECT and DELETE heuristics on the sample 'customers' and 'orders' schema.
    """
    msg_lower = message.lower()
    engine = schema.engine
    
    # 1. DELETE Order query
    if "order" in msg_lower and ("delete" in msg_lower or "remove" in msg_lower):
        match = re.search(r'\b\d+\b', msg_lower)
        oid = match.group(0) if match else "5"
        if engine == "mongo":
            return {
                "query": f'db.orders.deleteMany({{"id": {oid}}})',
                "query_type": "DELETE",
                "engine": "mongo",
                "explanation": f"Deletes orders with ID {oid} from the orders collection.",
                "needs_clarification": False
            }
        else:
            return {
                "query": f"DELETE FROM orders WHERE id = {oid}",
                "query_type": "DELETE",
                "engine": engine,
                "explanation": f"Deletes records from the orders table where the id is {oid}.",
                "needs_clarification": False
            }
            
    # 2. SELECT Customer by ID
    elif "customer" in msg_lower and ("id" in msg_lower or "specific" in msg_lower):
        match = re.search(r'\b\d+\b', msg_lower)
        cid = match.group(0) if match else "1"
        if engine == "mongo":
            return {
                "query": f'db.customers.find({{"id": {cid}}})',
                "query_type": "SELECT",
                "engine": "mongo",
                "explanation": f"Finds customer with ID {cid} from the customers collection.",
                "needs_clarification": False
            }
        else:
            return {
                "query": f"SELECT * FROM customers WHERE id = {cid}",
                "query_type": "SELECT",
                "engine": engine,
                "explanation": f"Selects all fields from the customers table where id is {cid}.",
                "needs_clarification": False
            }
            
    # 3. SELECT All Customers
    elif "customer" in msg_lower:
        if engine == "mongo":
            return {
                "query": 'db.customers.find({})',
                "query_type": "SELECT",
                "engine": "mongo",
                "explanation": "Retrieves all customers from the customers collection.",
                "needs_clarification": False
            }
        else:
            return {
                "query": "SELECT * FROM customers",
                "query_type": "SELECT",
                "engine": engine,
                "explanation": "Selects all records from the customers table.",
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
    if engine == "mongo":
        return {
            "query": 'db.customers.find({})',
            "query_type": "SELECT",
            "engine": "mongo",
            "explanation": "Default mock query because Anthropic API key is not configured.",
            "needs_clarification": False
        }
    else:
        return {
            "query": "SELECT * FROM customers LIMIT 10",
            "query_type": "SELECT",
            "engine": engine,
            "explanation": "Default mock query because Anthropic API key is not configured.",
            "needs_clarification": False
        }


def extract_json(text: str) -> str:
    """
    Cleans up Claude's response text to isolate the raw JSON block.
    """
    # Look for ```json ... ``` markdown block
    match = re.search(r'```json\s*(.*?)\s*```', text, re.DOTALL)
    if match:
        return match.group(1)
    
    # Look for ``` ... ``` markdown block
    match = re.search(r'```\s*(.*?)\s*```', text, re.DOTALL)
    if match:
        return match.group(1)
        
    return text.strip()


class LLMParseError(Exception):
    """Raised when Claude returns invalid JSON or is missing required fields."""
    pass


class ClaudeClient:
    def __init__(self):
        self.api_key = settings.anthropic_api_key
        if self.api_key:
            self.client = Anthropic(api_key=self.api_key)
        else:
            logger.warning("ANTHROPIC_API_KEY not configured. Running ClaudeClient in MOCK mode.")
            self.client = None

    async def generate_query(
        self, 
        message: str, 
        schema: DatasetSchema, 
        conversation_history: List[ChatMessage]
    ) -> Dict[str, Any]:
        """
        Submits the schema, user question, and conversation history to Claude
        and returns the structured JSON output.
        """
        if not self.client:
            logger.info("ClaudeClient: Invoking Mock generator.")
            return mock_generate_query(message, schema)

        # Structure history for Claude API. Pass the last 5 turns.
        # Anthropic messages API requires alternating user/assistant messages, starting with user.
        history_slice = conversation_history[-5:]
        claude_messages = []
        for h in history_slice:
            if claude_messages and claude_messages[-1]["role"] == h.role:
                # Merge consecutive messages of the same role
                claude_messages[-1]["content"] += "\n" + h.content
            else:
                claude_messages.append({
                    "role": h.role,
                    "content": h.content
                })

        # Format current context
        formatted_schema = format_schema(schema)
        user_prompt = f"""Here is the database schema:
{formatted_schema}

User Question: {message}

Please output the generated JSON object. Remember: return ONLY the JSON, starting with {{ and ending with }}. Do not wrap it in markdown code blocks.
"""
        # Append or merge user prompt
        if claude_messages and claude_messages[-1]["role"] == "user":
            claude_messages[-1]["content"] += "\n" + user_prompt
        else:
            claude_messages.append({
                "role": "user",
                "content": user_prompt
            })

        # Ensure the conversation starts with a user message
        if claude_messages and claude_messages[0]["role"] == "assistant":
            claude_messages.pop(0)

        try:
            # Invoke Claude
            response = self.client.messages.create(
                model=settings.claude_model,
                max_tokens=1000,
                system=SYSTEM_PROMPT,
                messages=claude_messages
            )
            
            raw_text = response.content[0].text
        except Exception as e:
            logger.error(f"Claude API failed: {str(e)}")
            # Failover to mock generation if Claude client encounters an API/network error
            logger.info("ClaudeClient: Falling back to Mock generator due to API error.")
            return mock_generate_query(message, schema)

        try:
            json_text = extract_json(raw_text)
            try:
                parsed_response = json.loads(json_text)
            except json.JSONDecodeError as e:
                raise LLMParseError(f"Response is not valid JSON. Error: {str(e)}")
            
            if not isinstance(parsed_response, dict):
                raise LLMParseError("Response is not a JSON object/dictionary.")
            
            # Extract needs_clarification
            needs_clarification = parsed_response.get("needs_clarification", False)
            if not isinstance(needs_clarification, bool):
                if str(needs_clarification).lower() in ("true", "1"):
                    needs_clarification = True
                else:
                    needs_clarification = False
                parsed_response["needs_clarification"] = needs_clarification
            
            if needs_clarification:
                # Ensure explanation (the clarifying question) is present
                if "explanation" not in parsed_response or not parsed_response["explanation"]:
                    raise KeyError("Missing required field 'explanation' for clarification request.")
                
                # Default/set other keys to None or defaults
                parsed_response["query"] = parsed_response.get("query")
                parsed_response["query_type"] = parsed_response.get("query_type")
                if "engine" not in parsed_response:
                    parsed_response["engine"] = schema.engine
            else:
                # For normal flow, query, query_type, engine must be present and not None
                required_keys = ["query", "query_type", "engine"]
                for key in required_keys:
                    if key not in parsed_response or parsed_response[key] is None:
                        raise KeyError(f"Missing required field '{key}' in Claude response.")
                    
                # Basic check for type correctness
                if not isinstance(parsed_response["query"], str):
                    raise TypeError("Field 'query' must be a string.")
                if parsed_response["query_type"] not in ("SELECT", "INSERT", "UPDATE", "DELETE"):
                    raise ValueError("Field 'query_type' must be SELECT, INSERT, UPDATE, or DELETE.")
                if parsed_response["engine"] not in ("postgres", "mongo", "duckdb"):
                    raise ValueError("Field 'engine' must be postgres, mongo, or duckdb.")
                    
            return parsed_response
        except (KeyError, TypeError, ValueError) as val_err:
            logger.error(f"Claude response validation failed: {str(val_err)}")
            raise LLMParseError(f"Response validation failed: {str(val_err)}. Raw: {raw_text}")
        except LLMParseError:
            raise
        except Exception as e:
            logger.error(f"Claude response parsing failed: {str(e)}")
            raise LLMParseError(f"Parsing error: {str(e)}. Raw: {raw_text}")

