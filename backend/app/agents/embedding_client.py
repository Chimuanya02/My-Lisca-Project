
import os

import httpx


OLLAMA_EMBED_URL = os.getenv(
    "OLLAMA_EMBED_URL",
    "http://127.0.0.1:11434/api/embed",
)

EMBEDDING_MODEL = os.getenv(
    "EMBEDDING_MODEL",
    "nomic-embed-text",
)


async def generate_embeddings(
    texts: list[str],
    task: str = "document",
    batch_size: int = 16,
) -> list[list[float]]:
    """
    Generate embeddings using the local Ollama model.

    Document passages use the search_document prefix.
    Questions use the search_query prefix.
    """

    if task not in {"document", "query"}:
        raise ValueError(
            "Task must be either 'document' or 'query'."
        )

    if batch_size < 1:
        raise ValueError("Batch size must be positive.")

    prefix = (
        "search_document: "
        if task == "document"
        else "search_query: "
    )

    cleaned_texts = [
        text.strip()
        for text in texts
    ]

    if any(not text for text in cleaned_texts):
        raise ValueError(
            "Embedding input cannot contain empty text."
        )

    if not cleaned_texts:
        return []

    all_embeddings = []

    timeout = httpx.Timeout(
        120.0,
        connect=10.0,
    )

    async with httpx.AsyncClient(timeout=timeout) as client:

        for start in range(0, len(cleaned_texts), batch_size):

            batch = cleaned_texts[
                start:start + batch_size
            ]

            prefixed_inputs = [
                prefix + text
                for text in batch
            ]

            response = await client.post(
                OLLAMA_EMBED_URL,
                json={
                    "model": EMBEDDING_MODEL,
                    "input": prefixed_inputs,
                    "truncate": False,
                    "keep_alive": "5m",
                },
            )

            response.raise_for_status()

            result = response.json()

            embeddings = result.get("embeddings")

            if not isinstance(embeddings, list):
                raise RuntimeError(
                    "Ollama returned an invalid embedding response."
                )

            if len(embeddings) != len(batch):
                raise RuntimeError(
                    "Ollama returned a different number of "
                    "embeddings than requested."
                )

            for vector in embeddings:

                if (
                    not isinstance(vector, list)
                    or not vector
                ):
                    raise RuntimeError(
                        "Ollama returned an invalid embedding vector."
                    )

                try:
                    converted_vector = [
                        float(value)
                        for value in vector
                    ]

                except (TypeError, ValueError) as error:
                    raise RuntimeError(
                        "The embedding contains invalid values."
                    ) from error

                all_embeddings.append(converted_vector)

    # Ensure all vectors have the same dimensions.
    dimensions = {
        len(vector)
        for vector in all_embeddings
    }

    if len(dimensions) > 1:
        raise RuntimeError(
            "Embedding dimensions are inconsistent."
        )

    return all_embeddings
