# Chat-with-Database Platform

A modern, multi-tenant system that allows users to seamlessly upload datasets, provision isolated database environments (Postgres, DuckDB, MongoDB), and chat with their data using Natural Language via an LLM agent (NVIDIA NIM / Groq).

## Project Architecture

This project adopts a microservices architecture, split into specialized domains:

### 1. Backend API (`/backend/api`)
The core natural language orchestrator.
- **LLM Integration:** Leverages the OpenAI SDK (via `nim_client.py`) pointing to NVIDIA NIM (with a fallback to Groq) to convert natural language to SQL/BSON.
- **Validation Engine:** Uses `sqlglot` to parse generated queries, blocking destructive queries (unless explicitly confirmed) and preventing hallucinations by enforcing strict schema mapping.
- **Endpoints:** Handles the core `POST /datasets/{dataset_id}/chat` endpoints.

### 2. Provisioning & Execution Service (`/backend/provisioning`)
The data infrastructure workhorse.
- **Data Ingestion:** Safely parses and loads user-uploaded `.csv`, `.sql`, and `.json` files.
- **Isolated DB Provisioning:** Automatically spins up isolated environments on **Neon** (Postgres), **MongoDB Atlas**, or **DuckDB** local files on a per-dataset basis.
- **Introspection:** Scans the provisioned database to extract schemas (Tables, Columns, Types, Foreign Keys) which are then used to ground the LLM prompt in reality.
- **Secure Execution:** Uses strict query wrappers (e.g. forced row limits) to safely execute the LLM's generated queries against the database without risk of runaway extractions.

### 3. Shared Library (`/shared`)
- **API Client:** Provides integration endpoints so the API service can securely communicate with the Provisioning service.

### 4. Docs (`/docs`)
- **API Contract:** Detailed API specification for internal development mapping between the microservices.

## Setup Instructions

### Environment Variables
Both microservices require a `.env` file. Ensure you never commit these files to GitHub.

**For `/backend/api`:**
Create `backend/api/.env` and configure your API Keys:
```env
NVIDIA_API_KEY=your_key_here
GROQ_API_KEY=your_key_here
```

**For `/backend/provisioning`:**
Create `backend/provisioning/.env` and configure your database infrastructure credentials (Supabase, Neon, and Mongo).

### Running the Services

You must run both FastAPI servers concurrently.

1. **Start the API Service:**
```bash
cd backend/api
python -m venv venv
# On Windows use: venv\Scripts\activate
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

2. **Start the Provisioning Service:**
```bash
cd backend/provisioning
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```

## Security Overview
- **Zero-Trust Validation**: AI-generated queries are treated as untrusted. They are parsed into an Abstract Syntax Tree and checked against a strict whitelist (e.g., no DDL statements like `DROP TABLE` or `ALTER`).
- **Destructive Query Protection**: Any `UPDATE`, `DELETE`, or `INSERT` query generates a temporary confirmation token and blocks execution until explicit user confirmation is received on the `/confirm` endpoint.
- **Row Limiting**: Data extraction is automatically wrapped in a `LIMIT` clause on the backend driver level to prevent massive, un-paginated extractions hitting memory limits.
- **Tenant Isolation**: Every uploaded dataset is provisioned into a physically distinct database (or isolated user/schema) on Neon/Mongo/DuckDB.
