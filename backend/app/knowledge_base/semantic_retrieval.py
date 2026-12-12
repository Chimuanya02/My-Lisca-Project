
from math import sqrt
from typing import Any

from app.agents.embedding_client import (
    EMBEDDING_MODEL,
    generate_embeddings,
)

from app.knowledge_base.retrieval import tokenize_query

from app.knowledge_base.vector_store import (
    get_project_chunks,
)


def cosine_similarity(
    vector_a: list[float],
    vector_b: list[float],
) -> float:
    """
    Calculate cosine similarity between two embedding vectors.

    The result is normally between -1 and 1.
    Higher scores indicate greater vector similarity.
    """

    if len(vector_a) != len(vector_b):
        raise ValueError(
            "Cannot compare vectors with different dimensions."
        )

    dot_product = sum(
        a * b
        for a, b in zip(vector_a, vector_b)
    )

    magnitude_a = sqrt(sum(a * a for a in vector_a))
    magnitude_b = sqrt(sum(b * b for b in vector_b))

    if magnitude_a == 0 or magnitude_b == 0:
        return 0.0

    return dot_product / (magnitude_a * magnitude_b)


async def search_project_semantically(
    project_id: str,
    query: str,
    limit: int = 5,
) -> list[dict[str, Any]]:
    """
    Search a project's indexed document chunks using
    semantic similarity.

    Only chunks belonging to the supplied project ID
    are considered.
    """

    query = query.strip()

    if not query:
        return []

    # Step 1: Retrieve the selected project's indexed chunks.
    document_chunks = get_project_chunks(
        project_id=project_id,
        embedding_model=EMBEDDING_MODEL,
    )

    if not document_chunks:
        return []

    # Step 2: Convert the user's question into an embedding.
    query_embeddings = await generate_embeddings(
        texts=[query],
        task="query",
    )

    query_vector = query_embeddings[0]

    # Step 3: Compare the question with each stored passage.
    query_terms = tokenize_query(query)
    results = []

    for chunk in document_chunks:

        document_vector = chunk["embedding"]

        if len(document_vector) != len(query_vector):
            continue

        similarity = cosine_similarity(
            query_vector,
            document_vector,
        )

        text = chunk["text"]

        matched_terms = [
            term
            for term in query_terms
            if term in text.casefold()
        ]

        # Preserve source information for citations.
        results.append({
            "project_id": chunk["project_id"],
            "file_id": chunk["file_id"],
            "filename": chunk["filename"],
            "chunk_index": chunk["chunk_index"],
            "location": chunk["location"],

            # Short version for displaying source previews.
            "snippet": text[:400].strip(),

            # Complete retrieved passage for AI reasoning
            # and the document preview interface.
            "passage": text.strip(),

            "similarity_score": round(similarity, 6),
            "matched_terms": matched_terms,
            "embedding_model": chunk["embedding_model"],
        })
    # Step 4: Rank the closest passages first.
    results.sort(
        key=lambda item: item["similarity_score"],
        reverse=True,
    )

    return results[:limit]
