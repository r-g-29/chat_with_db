from pydantic import BaseModel, Field
from typing import List, Optional, Literal, Dict, Any, Union

# Enums/Literals from API Contract
EngineType = Literal["postgres", "mongo", "duckdb"]
QueryType = Literal["SELECT", "INSERT", "UPDATE", "DELETE"]

class ColumnSchema(BaseModel):
    name: str
    type: str
    primary_key: bool = False

class ForeignKeySchema(BaseModel):
    column: str
    references_table: str
    references_column: str

class TableSchema(BaseModel):
    name: str
    columns: List[ColumnSchema]
    foreign_keys: Optional[List[ForeignKeySchema]] = Field(default_factory=list)

class DatasetSchema(BaseModel):
    dataset_id: Optional[str] = None
    engine: EngineType
    tables: List[TableSchema]

class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str

# Standard /datasets/{dataset_id}/chat Request Shape
class ChatRequest(BaseModel):
    message: str
    conversation_history: List[ChatMessage] = Field(default_factory=list)

# Standalone Test /chat Request Shape (contains schema inline)
class DirectChatRequest(BaseModel):
    schema_metadata: DatasetSchema
    message: str
    conversation_history: List[ChatMessage] = Field(default_factory=list)

# Confirm Request Shape
class ConfirmRequest(BaseModel):
    confirmation_token: str

# Success Responses matching API Contract
class ChatResponse(BaseModel):
    answer: str
    query: Optional[Union[str, Dict[str, Any]]] = None
    query_type: Optional[QueryType] = None
    engine: Optional[EngineType] = None
    requires_confirmation: bool = False
    confirmation_token: Optional[str] = None
    results: Optional[List[Dict[str, Any]]] = None
    row_count: Optional[int] = None
    needs_clarification: Optional[bool] = None

class ErrorResponse(BaseModel):
    error: str
    detail: str
