# Chat-with-Database — Shared API Contract

This document is the single source of truth for request/response shapes between
Frontend (Person A), Backend/AI (Person B), and Data/Infra (Person C).
Do not change a shape here without agreement from all three — everyone builds
against this, not against each other's code.

Base URL (dev): `http://localhost:8000`
All requests/responses are JSON. All authenticated requests send:
`Authorization: Bearer <token>`

---

## 1. Auth

### POST /auth/signup
Request:
```json
{ "email": "string", "password": "string" }
```
Response 201:
```json
{ "user_id": "string", "token": "string" }
```

### POST /auth/login
Request:
```json
{ "email": "string", "password": "string" }
```
Response 200:
```json
{ "user_id": "string", "token": "string" }
```

Errors (all endpoints): 
```json
{ "error": "string", "detail": "string" }
```

---

## 2. Upload / Provisioning (Person C owns implementation)

### POST /datasets
Multipart form-data upload. Creates a new tenant dataset.

Form fields:
- `file`: the uploaded file (.sql, .csv, .xlsx, mongo export, etc.)
- `db_type`: `"sql" | "nosql" | "csv"`
- `dataset_name`: string (user-friendly label)

Response 201:
```json
{
  "dataset_id": "string",
  "db_type": "sql",
  "status": "processing"
}
```

### GET /datasets/{dataset_id}/status
Poll while ingestion/schema-extraction runs.

Response 200:
```json
{
  "dataset_id": "string",
  "status": "processing | ready | failed",
  "error": "string | null"
}
```

### GET /datasets
List all datasets for the logged-in user.

Response 200:
```json
{
  "datasets": [
    { "dataset_id": "string", "dataset_name": "string", "db_type": "sql", "status": "ready" }
  ]
}
```

### GET /datasets/{dataset_id}/schema
Returns the extracted schema metadata (used internally by Person B, but
Frontend may also show it for transparency).

Response 200:
```json
{
  "dataset_id": "string",
  "engine": "postgres | mongo | duckdb",
  "tables": [
    {
      "name": "customers",
      "columns": [
        { "name": "id", "type": "integer", "primary_key": true },
        { "name": "email", "type": "text", "primary_key": false }
      ]
    },
    {
      "name": "orders",
      "columns": [
        { "name": "id", "type": "integer", "primary_key": true },
        { "name": "customer_id", "type": "integer", "primary_key": false },
        { "name": "total", "type": "numeric", "primary_key": false }
      ],
      "foreign_keys": [
        { "column": "customer_id", "references_table": "customers", "references_column": "id" }
      ]
    }
  ]
}
```

---

## 3. Chat (Person B owns implementation)

### POST /datasets/{dataset_id}/chat
Request:
```json
{
  "message": "string",
  "conversation_history": [
    { "role": "user", "content": "string" },
    { "role": "assistant", "content": "string" }
  ]
}
```

Response 200 (non-destructive query, auto-executed):
```json
{
  "answer": "string",
  "query": "string",
  "query_type": "SELECT",
  "engine": "postgres",
  "requires_confirmation": false,
  "results": [
    { "id": 1, "email": "a@b.com" }
  ],
  "row_count": 1
}
```

Response 200 (destructive query, needs user confirmation before execution):
```json
{
  "answer": "This will delete 340 rows from 'orders'. Confirm?",
  "query": "DELETE FROM orders WHERE ...",
  "query_type": "DELETE",
  "engine": "postgres",
  "requires_confirmation": true,
  "confirmation_token": "string",
  "results": null,
  "row_count": null
}
```

### POST /datasets/{dataset_id}/chat/confirm
Used when `requires_confirmation: true` was returned, and the user approves.

Request:
```json
{ "confirmation_token": "string" }
```

Response 200: same shape as a normal executed response.
```json
{
  "answer": "string",
  "query": "string",
  "query_type": "DELETE",
  "engine": "postgres",
  "requires_confirmation": false,
  "results": null,
  "row_count": 340
}
```

Response 400 (validation failed — query rejected before execution):
```json
{
  "error": "invalid_query",
  "detail": "Query references table 'secrets' not present in schema"
}
```

---

## 4. Field Reference (shared enums)

`db_type`: `"sql" | "nosql" | "csv"`
`engine`: `"postgres" | "mongo" | "duckdb"`
`query_type`: `"SELECT" | "INSERT" | "UPDATE" | "DELETE"`
`status`: `"processing" | "ready" | "failed"`

---

## 5. Notes for Implementers

- **Person A (Frontend):** build against the exact JSON shapes above using
  mock data until integration. The `requires_confirmation` + `confirmation_token`
  flow needs a UI step (modal/button) — don't skip it, it's how destructive
  queries stay safe.
- **Person B (Backend/AI):** your `/chat` endpoint is responsible for calling
  Claude, validating the query with `sqlglot`, and deciding `requires_confirmation`.
  You call Person C's execution service internally — that's not exposed to
  the frontend directly.
- **Person C (Data/Infra):** your provisioning/ingestion endpoints are `/datasets`
  and `/datasets/{id}/status` and `/datasets/{id}/schema`. Your execution logic
  is called internally by Person B's service (agree on an internal function
  signature or internal HTTP call — doesn't need to match this doc, since it's
  not customer-facing).

Any change to this file = message the other two before merging.
