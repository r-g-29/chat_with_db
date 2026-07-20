/**
 * lib/api.ts
 *
 * Central API client for all backend calls.
 * Replaces every mock/setTimeout in the codebase.
 *
 * TWO SERVICES:
 *   PROVISIONING  → auth + datasets (NEXT_PUBLIC_PROVISIONING_URL)
 *   CHAT          → chat queries    (NEXT_PUBLIC_API_URL)
 *
 * TOKEN STORAGE:  localStorage key "pql_token"  (survives refresh)
 * 401 HANDLING:   clears token + hard-redirects to /login
 */

const PROVISIONING = process.env.NEXT_PUBLIC_PROVISIONING_URL ?? '';
const CHAT_API = process.env.NEXT_PUBLIC_API_URL ?? '';

// ─── Token Helpers ────────────────────────────────────────────────────────────

const TOKEN_KEY = 'pql_token';
const USER_ID_KEY = 'pql_user_id';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string, userId?: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  if (userId) localStorage.setItem(USER_ID_KEY, userId);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_ID_KEY);
}

export function getStoredUserId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(USER_ID_KEY);
}

// ─── Core Fetch Wrapper ───────────────────────────────────────────────────────

/**
 * Authenticated fetch wrapper.
 *
 * - Attaches Authorization: Bearer <token> header when a token is stored.
 * - On 401: clears token + redirects to /login (expired/invalid token).
 * - On 400: throws Error with response body's `detail` field.
 * - On 5xx: throws generic "Something went wrong" Error.
 * - Network failure: re-throws with a readable message.
 */
async function apiFetch(url: string, options: RequestInit = {}): Promise<any> {
  const token = getToken();

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  // Don't set Content-Type for FormData — browser sets it with boundary
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (networkErr) {
    throw new Error(
      'Network error — please check your internet connection and try again.'
    );
  }

  // 401 — expired/invalid token → force re-login
  if (response.status === 401) {
    clearToken();
    if (typeof window !== 'undefined') {
      window.location.replace('/login');
    }
    throw new Error('Session expired. Please log in again.');
  }

  // Parse JSON body (best-effort)
  let data: any;
  const contentType = response.headers.get('content-type') ?? '';
  try {
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }
  } catch {
    data = null;
  }

  // 400 or 422 — validation / business logic error
  if (response.status === 400 || response.status === 422) {
    let detail = 'Validation error. Please check your inputs.';
    if (typeof data === 'object' && data?.detail) {
      if (Array.isArray(data.detail)) {
        detail = data.detail.map((err: any) => err.msg).join('; ');
      } else {
        detail = String(data.detail);
      }
    }
    throw new Error(detail);
  }

  // 403 — custom codes (e.g. email_not_verified)
  if (response.status === 403) {
    const code = typeof data === 'object' ? data?.code ?? data?.detail : String(data);
    const err: any = new Error(String(code ?? 'Forbidden'));
    err.code = code;
    err.status = 403;
    throw err;
  }

  // 5xx — generic server error
  if (response.status >= 500) {
    throw new Error('Something went wrong on our end — please try again.');
  }

  // Any other non-2xx
  if (!response.ok) {
    const detail =
      typeof data === 'object' && data?.detail
        ? String(data.detail)
        : `Request failed (${response.status})`;
    throw new Error(detail);
  }

  return data;
}

// ─── Auth API ─────────────────────────────────────────────────────────────────

export interface SignupResponse {
  user_id: string;
  message: string;
  /** True when Supabase is in OTP mode; false when using link-based confirmation */
  requires_otp_verification?: boolean;
}

/**
 * POST /auth/signup
 * Link-based confirmation: backend does NOT return a token.
 * Returns a message to show ("check your email" etc.)
 */
export async function authSignup(
  email: string,
  password: string,
  firstName: string = 'User',
  lastName: string = 'Name'
): Promise<SignupResponse> {
  return apiFetch(`${PROVISIONING}/auth/signup`, {
    method: 'POST',
    body: JSON.stringify({ email, password, first_name: firstName, last_name: lastName }),
  });
}

export interface LoginResponse {
  user_id: string;
  token: string;
}

/**
 * POST /auth/login
 * Returns { user_id, token } on success.
 * Throws with err.status === 403 and err.code === 'email_not_verified' if unverified.
 * Throws with err.status === 401 message 'invalid_credentials' on wrong creds.
 *   NOTE: the apiFetch 401 handler force-redirects. For login we catch before that.
 *   So we bypass the wrapper for login and handle 401 manually.
 */
export async function authLogin(
  email: string,
  password: string
): Promise<LoginResponse> {
  // Manual fetch so we can handle 401 inline (not redirect)
  const token = getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${PROVISIONING}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new Error('Network error — please check your connection and try again.');
  }

  let data: any;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.status === 401) {
    const err: any = new Error('invalid_credentials');
    err.code = 'invalid_credentials';
    err.status = 401;
    throw err;
  }

  if (response.status === 403) {
    const code = typeof data === 'object' ? (data?.code ?? data?.detail) : String(data ?? 'forbidden');
    const err: any = new Error(String(code));
    err.code = code;
    err.status = 403;
    throw err;
  }

  if (response.status === 400) {
    const detail = typeof data === 'object' && data?.detail ? String(data.detail) : 'Login failed.';
    throw new Error(detail);
  }

  if (response.status >= 500) {
    throw new Error('Something went wrong on our end — please try again.');
  }

  if (!response.ok) {
    const detail = typeof data === 'object' && data?.detail ? String(data.detail) : `Request failed (${response.status})`;
    throw new Error(detail);
  }

  return data as LoginResponse;
}

/**
 * POST /auth/forgot-password
 * Always shows the same generic "check your email" response.
 */
export async function authForgotPassword(email: string): Promise<void> {
  await apiFetch(`${PROVISIONING}/auth/forgot-password`, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export interface ResetPasswordPayload {
  email: string;
  otp: string;
  new_password: string;
}

/**
 * POST /auth/reset-password
 * { email, otp, new_password } → on success redirect to /login
 */
export async function authResetPassword(payload: ResetPasswordPayload): Promise<void> {
  await apiFetch(`${PROVISIONING}/auth/reset-password`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ─── Dataset API ──────────────────────────────────────────────────────────────

export interface Dataset {
  dataset_id: string;
  dataset_name: string;
  db_type: string;
  status: 'ready' | 'processing' | 'failed';
  created_at?: string;
}

/**
 * GET /datasets
 * Returns the current user's dataset list.
 */
export async function getDatasets(): Promise<Dataset[]> {
  const data = await apiFetch(`${PROVISIONING}/datasets`);
  // Backend may return { datasets: [...] } or a plain array
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.datasets)) return data.datasets;
  return [];
}

export interface UploadDatasetResponse {
  dataset_id: string;
  db_type: string;
  status: string;
}

/**
 * POST /datasets (multipart/form-data)
 * Fields: file, db_type, dataset_name
 */
export async function uploadDataset(
  file: File,
  db_type: string,
  dataset_name: string
): Promise<UploadDatasetResponse> {
  const form = new FormData();
  form.append('file', file);
  form.append('db_type', db_type);
  form.append('dataset_name', dataset_name);

  return apiFetch(`${PROVISIONING}/datasets`, {
    method: 'POST',
    body: form,
  });
}

export interface DatasetStatusResponse {
  dataset_id: string;
  status: 'ready' | 'processing' | 'failed';
  message?: string;
}

/**
 * GET /datasets/{dataset_id}/status
 * Poll this every 2-3 seconds until status is "ready" or "failed".
 */
export async function pollDatasetStatus(datasetId: string): Promise<DatasetStatusResponse> {
  return apiFetch(`${PROVISIONING}/datasets/${datasetId}/status`);
}

// ─── Schema API ───────────────────────────────────────────────────────────────

export interface SchemaColumn {
  name: string;
  type: string;
  nullable?: boolean;
  primary_key?: boolean;
}

export interface SchemaForeignKey {
  column: string;
  references_table: string;
  references_column: string;
}

export interface SchemaTable {
  name: string;
  columns: SchemaColumn[];
  foreign_keys?: SchemaForeignKey[];
}

export interface DatasetSchema {
  dataset_id: string;
  engine: string;
  tables: SchemaTable[];
}

/**
 * GET /datasets/{dataset_id}/schema
 */
export async function getDatasetSchema(datasetId: string): Promise<DatasetSchema> {
  return apiFetch(`${PROVISIONING}/datasets/${datasetId}/schema`);
}

// ─── Chat API ─────────────────────────────────────────────────────────────────

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatResponse {
  answer: string;
  query?: string;
  query_type?: string;
  engine?: string;
  requires_confirmation?: boolean;
  confirmation_token?: string;
  results?: Array<Record<string, any>>;
  row_count?: number;
  /** Clarification variant */
  needs_clarification?: boolean;
  clarification_question?: string;
}

/**
 * POST /datasets/{dataset_id}/chat
 * { message, conversation_history }
 */
export async function sendChatMessage(
  datasetId: string,
  message: string,
  conversation_history: ConversationTurn[]
): Promise<ChatResponse> {
  return apiFetch(`${CHAT_API}/datasets/${datasetId}/chat`, {
    method: 'POST',
    body: JSON.stringify({ message, conversation_history }),
  });
}

export interface ConfirmQueryResponse {
  answer: string;
  query?: string;
  results?: Array<Record<string, any>>;
  row_count?: number;
}

/**
 * POST /datasets/{dataset_id}/chat/confirm
 * { confirmation_token }
 */
export async function confirmQuery(
  datasetId: string,
  confirmationToken: string
): Promise<ConfirmQueryResponse> {
  return apiFetch(`${CHAT_API}/datasets/${datasetId}/chat/confirm`, {
    method: 'POST',
    body: JSON.stringify({ confirmation_token: confirmationToken }),
  });
}

/**
 * DELETE /datasets/{dataset_id}
 */
export async function deleteDataset(datasetId: string): Promise<void> {
  await apiFetch(`${PROVISIONING}/datasets/${datasetId}`, {
    method: 'DELETE',
  });
}
