
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.documents import router as documents_router
from app.api.knowledge import router as knowledge_router
from app.api.chat import router as chat_router
from app.api.indexing import router as indexing_router
from app.api.semantic import router as semantic_router

from app.database.database import initialize_database

from app.api.projects import router as projects_router


# Create the LISCA API application.
app = FastAPI(
    title="LISCA API",
    description="LinkedIn Smart Chatbot - Backend Services",
    version="1.0.0",
)

# Allow the React frontend to communicate with the backend.
allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)
# Register project document endpoints.
app.include_router(documents_router)

# Register project knowledge search endpoints.
app.include_router(knowledge_router)

# Register LISCA AI chat endpoint.
app.include_router(chat_router)

# Register Semantic Document Indexing endpoints.
app.include_router(indexing_router)

# Register semantic knowledge search.
app.include_router(semantic_router)

#Register project management endpoints.
app.include_router(projects_router)
# Root endpoint.
@app.get("/")
async def root():
    return {
        "application": "LISCA",
        "full_name": "LinkedIn Smart Chatbot",
        "message": "LISCA backend is running!",
        "version": "1.0.0",
    }


# Backend health check.
@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "application": "LISCA",
        "service": "Backend API",
        "message": "The LISCA backend is operational.",
    }

@app.on_event("startup")
def startup_event():
    initialize_database()