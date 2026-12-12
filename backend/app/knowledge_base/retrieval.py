
import json
import re
from typing import Any

from app.database.database import get_connection


def tokenize_query(query: str) -> list[str]:
    """
    Convert a search query into unique, searchable terms.
    """

    words = re.findall(r"[\w'-]+", query.casefold())

    # Remove duplicate terms while preserving their order.
    return list(dict.fromkeys(words))


def create_snippet(
    text: str,
    search_terms: list[str],
    max_length: int = 280,
) -> str:
    """
    Create a short passage around the first matching term.
    """

    normalized_text = text.casefold()

    positions = [
        normalized_text.find(term)
        for term in search_terms
        if term in normalized_text
    ]

    if not positions:
        return text[:max_length]

    first_match = min(positions)

    start = max(0, first_match - 90)
    end = min(len(text), start + max_length)

    snippet = text[start:end].strip()

    if start > 0:
        snippet = "..." + snippet

    if end < len(text):
        snippet += "..."

    return snippet


def calculate_relevance(
    text: str,
    search_terms: list[str],
    complete_query: str,
) -> tuple[int, list[str]]:
    """
    Calculate a simple keyword relevance score.

    This is keyword matching, not an AI similarity score.
    """

    normalized_text = text.casefold()

    matched_terms = [
        term
        for term in search_terms
        if term in normalized_text
    ]

    score = 0

    for term in matched_terms:
        occurrences = normalized_text.count(term)

        # Cap the contribution of repeated terms.
        score += min(occurrences, 4)

    normalized_query = " ".join(
        tokenize_query(complete_query)
    )

    if (
        normalized_query
        and normalized_query in normalized_text
    ):
        score += 3

    return score, matched_terms


def search_project_knowledge(
    project_id: str,
    query: str,
    limit: int = 10,
) -> list[dict[str, Any]]:
    """
    Search extracted document sections belonging to one project.

    Every returned result retains its original document
    filename, file ID and section location.
    """

    search_terms = tokenize_query(query)

    if not search_terms:
        return []

    # IMPORTANT:
    # This query retrieves documents belonging only
    # to the selected project.
    with get_connection() as connection:

        documents = connection.execute(
            """
            SELECT
                project_id,
                file_id,
                filename,
                sections_json,
                extracted_at

            FROM project_documents

            WHERE project_id = ?

            """,
            (project_id,),
        ).fetchall()

    results: list[dict[str, Any]] = []

    for document in documents:

        try:
            sections = json.loads(
                document["sections_json"]
            )

        except (json.JSONDecodeError, TypeError):
            continue

        if not isinstance(sections, list):
            continue

        for section in sections:

            if not isinstance(section, dict):
                continue

            text = section.get("text", "")
            location = section.get("location", "Unknown location")

            if not isinstance(text, str) or not text.strip():
                continue

            score, matched_terms = calculate_relevance(
                text,
                search_terms,
                query,
            )

            # Ignore sections with no matching search terms.
            if not matched_terms:
                continue

            results.append({
                "project_id": document["project_id"],
                "file_id": document["file_id"],
                "filename": document["filename"],
                "location": location,
                "snippet": create_snippet(
                    text,
                    search_terms,
                ),
                "matched_terms": matched_terms,
                "relevance_score": score,
                "extracted_at": document["extracted_at"],
            })

    # Show the most relevant sections first.
    results.sort(
        key=lambda result: (
            -result["relevance_score"],
            result["filename"].casefold(),
            result["location"],
        )
    )

    return results[:limit]
