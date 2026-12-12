
import os

import httpx


# Ollama's local chat API.
OLLAMA_API_URL = os.getenv(
    "OLLAMA_API_URL",
    "http://127.0.0.1:11434/api/chat",
)

# The model we downloaded.
OLLAMA_MODEL = os.getenv(
    "OLLAMA_MODEL",
    "qwen2.5:1.5b",
)


async def generate_response(
    messages: list[dict[str, str]],
) -> str:
    """
    Send conversation messages to Ollama
    and return the generated assistant response.
    """

    request_data = {
        "model": OLLAMA_MODEL,
        "messages": messages,
        "stream": False,
        "keep_alive": "5m",
        "options": {
            "temperature": 0.2,
            "num_predict": 400,
        },
    }

    timeout = httpx.Timeout(
        120.0,
        connect=10.0,
    )

    async with httpx.AsyncClient(timeout=timeout) as client:

        response = await client.post(
            OLLAMA_API_URL,
            json=request_data,
        )

        response.raise_for_status()

        result = response.json()

    answer = result.get("message", {}).get("content", "")

    if not isinstance(answer, str) or not answer.strip():
        raise RuntimeError(
            "Ollama returned an empty response."
        )

    return answer.strip()
