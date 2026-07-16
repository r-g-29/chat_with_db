# NL-to-Query Database API Service

This is the backend natural language database query generation and execution service built using Python, FastAPI, Anthropic Claude API, and `sqlglot`. It adheres to the **Chat-with-Database Shared API Contract** and is fully modularized in this `backend/api` directory.

## Project Structure
```text
backend/api/
├── .env.example              # Environment variables template
├── requirements.txt          # Third-party library dependencies
├── config.py                 # Pydantic Settings loaders
├── schemas.py                # Request and response validation models
├── main.py                   # FastAPI server entry point and endpoint routes
├── services/
│   ├── validator.py          # SQL (sqlglot) and MongoDB AST validators
│   ├── claude_client.py      # Claude API connection, history handling, prompt template
│   └── executor.py           # Mock SELECT execution (dummy rows) & confirmation cache
└── tests/
    └── test_chat.py          # Pytest unit and integration test suite
```

---

## Getting Started

### 1. Prerequisite Installation
Install dependencies in your python environment:
```bash
pip install -r requirements.txt
```

### 2. Configuration
Copy the `.env.example` file to `.env`:
```bash
cp .env.example .env
```
Provide your Anthropic API Key inside `.env`:
```text
ANTHROPIC_API_KEY=sk-ant-api03-...
```

*Note: If no API key is specified, the application will automatically run in **Mock Mode**, allowing you to test queries matching the customers/orders database using pre-programmed regex rules.*

### 3. Running the Server
Run the FastAPI development server:
```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
API Documentation will be available locally at: `http://localhost:8000/docs`.

### 4. Running the Tests
To run unit and integration tests:
```bash
pytest tests/test_chat.py
```

---

## Features & Implementation Details

### A. Two-Phase Validation (`validator.py`)
- **SQL Engines (`postgres`, `duckdb`)**: Uses `sqlglot` to parse the generated query into an Abstract Syntax Tree (AST). It reviews tables and columns, matches them against the schema catalog, filters query-defined aliases or CTEs, and rejects queries containing unauthorized tables/columns or multiple stacked statements (SQL injection protection).
- **MongoDB NoSQL (`mongo`)**: Because MongoDB uses NoSQL JSON parameters (MQL), `sqlglot` is not applicable. The validator employs a custom JSON schema traversal that scans filter arguments and collection names to enforce schema matches.

### B. Mock Engine & Claude Fallback (`claude_client.py`)
To enable backend testing and team integration without relying on an active Anthropic bill:
- If the `ANTHROPIC_API_KEY` is empty, the client invokes a local mock generation method.
- It parses natural language patterns like `list customers` or `delete order 15` and generates valid Postgres or Mongo queries corresponding to the hardcoded sample schema.
- If a valid key is provided but the Claude API fails or times out, the service will gracefully fall back to the mock generator to maintain uptime.

### C. Destructive Queries & Confirmation Flow (`executor.py`)
- **Non-Destructive (`SELECT`)**: Queries are simulated and returned with realistic structured records matching table schema data types (emails, floats, ints, statuses).
- **Destructive (`INSERT`, `UPDATE`, `DELETE`)**: The API intercepts these queries before execution, flags them with `requires_confirmation: true`, generates a temporary `confirmation_token`, and stores them in a memory cache. The frontend can execute the action by calling `/datasets/{dataset_id}/chat/confirm` with the token.
