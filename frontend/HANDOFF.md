# DataChat Frontend — Backend Handoff

Welcome to the DataChat project! The frontend (landing, auth, upload, dashboard, and chat interface) is fully built and currently running entirely on local mock data and `localStorage`. This document outlines the data shapes, mock API locations, and integration points for the backend.

## 1. Mock Data Shapes & Interfaces

These are the exact TypeScript interfaces the frontend is currently using or expecting when rendering data.

```typescript
// 1. Chat Message & Response
// Found in: app/chat/[datasetId]/page.tsx
export interface Message {
  id: string; // Unique message ID
  sender: 'user' | 'assistant';
  answer?: string; // Natural language response from the AI
  query?: string; // Generated SQL query
  query_type?: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE'; // Used to trigger destructive warnings
  results?: Array<Record<string, any>>; // The actual queried data (Array of flat objects)
  isPendingDestructive?: boolean; // True if waiting for user confirmation
  isCancelled?: boolean; // True if user canceled the destructive action
}

// 2. Dataset Object
// Found in: components/DashboardSidebar.tsx
export interface Dataset {
  id: string;
  name: string;
  type: string; // e.g., 'CSV File', 'PostgreSQL'
  format: 'csv' | 'postgresql' | 'parquet' | 'mysql';
  status: 'ready' | 'processing';
}

// 3. Schema Metadata
// Found in: app/chat/[datasetId]/page.tsx (mocked as a static dictionary)
export type SchemaMetadata = Array<{
  column: string; // e.g., 'id', 'email', 'revenue'
  type: string; // e.g., 'VARCHAR(255)', 'SERIAL PRIMARY KEY'
}>;

// 4. User / Auth Object
// Mocked via simple state variables in app/login/page.tsx
export interface User {
  id: string;
  name: string;
  email: string;
  // JWT or session token expected on successful auth
}
```

## 2. API Endpoints to Implement

Here is the list of endpoints the frontend will eventually hit. I've noted where the frontend currently simulates these behaviors.

| Purpose | Expected Method & Route | Mock Location |
|---------|-------------------------|---------------|
| **User Login/Signup** | `POST /api/auth/login` <br/> `POST /api/auth/signup` | `app/login/page.tsx` (`handleAuthSubmit` function, simulates network latency with `setTimeout`) |
| **Fetch Workspaces** | `GET /api/datasets` | `components/DashboardSidebar.tsx` (Reads from `localStorage.getItem('promptql_datasets')` inside `useEffect`) |
| **Connect/Upload Dataset** | `POST /api/datasets/upload` | `app/upload/page.tsx` (`startProcessing` function, fakes indexing/parsing steps with timeouts) |
| **Fetch Schema** | `GET /api/datasets/:id/schema` | `app/chat/[datasetId]/page.tsx` (Reads from static `datasetSchemas` constant) |
| **Submit Question** | `POST /api/chat` | `app/chat/[datasetId]/page.tsx` (`handleCustomSubmit` function, pushes a static mock `Message` into state) |
| **Execute Destructive Query** | `POST /api/chat/execute` | `app/chat/[datasetId]/page.tsx` (`handleConfirmDestructive` function) |

## 3. Frontend Assumptions & Requirements

For the integration to be seamless, the backend must satisfy the following constraints:
- **Flat Table Results**: The `results` array inside a `Message` must be an array of flat key-value pairs (e.g. `[{ "Category": "Electronics", "Revenue": 100 }]`). The dynamic table UI iterates over `Object.keys()` for table headers and `Object.values()` for table cells. Nested JSON objects will break the table renderer.
- **Query Types**: `query_type` must be accurately provided (e.g., `'SELECT'`, `'DELETE'`) so the frontend can intercept data modification queries and render the red `AlertTriangle` warning card for user confirmation.
- **Pre-computed Schema Types**: Schema types (e.g., `VARCHAR(50)`) should be formatted as simple strings ready for display in the schema drawer.

## 4. Running the Frontend Locally

To spin up the UI and test your API against it:
1. Ensure you have Node.js installed.
2. Navigate to the frontend directory: `cd frontend`
3. Install dependencies: `npm install`
4. Start the development server: `npm run dev`
5. Open `http://localhost:3000` in your browser.

## 5. Known Gaps & Limitations

- **No Real Authentication**: Any email/password combination currently bypasses validation and logs the user in.
- **Fake Uploads**: The file upload dropzone and SQL credential forms do not actually construct multipart form data or send payloads anywhere.
- **Client-Side Pagination**: Pagination is currently not implemented for chat table results. The frontend assumes the backend `results` array is already limited (e.g. `LIMIT 50`) to prevent crashing the DOM.
- **Volatile Chat History**: While connected datasets are persisted in `localStorage`, the actual chat message history resets on every page reload.
