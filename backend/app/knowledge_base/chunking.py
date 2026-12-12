
from typing import Any


DEFAULT_CHUNK_SIZE = 1000
DEFAULT_CHUNK_OVERLAP = 150


def split_text(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[str]:
    """
    Split a long section into smaller overlapping passages.

    The overlap helps preserve context between neighbouring chunks.
    """

    if chunk_size < 1:
        raise ValueError(
            "Chunk size must be positive."
        )

    if overlap < 0 or overlap >= chunk_size:
        raise ValueError(
            "Overlap must be non-negative and smaller than chunk size."
        )

    text = text.strip()

    if not text:
        return []

    if len(text) <= chunk_size:
        return [text]

    chunks = []
    start = 0

    while start < len(text):

        end = min(
            start + chunk_size,
            len(text),
        )

        if end < len(text):

            # Prefer ending at a natural text boundary.
            boundaries = [
                text.rfind("\n", start, end),
                text.rfind(". ", start, end),
                text.rfind("? ", start, end),
                text.rfind("! ", start, end),
                text.rfind(" ", start, end),
            ]

            best_boundary = max(boundaries)

            # Avoid creating very small chunks.
            minimum_boundary = start + int(
                chunk_size * 0.6
            )

            if best_boundary >= minimum_boundary:
                end = best_boundary + 1

        chunk = text[start:end].strip()

        if chunk:
            chunks.append(chunk)

        if end >= len(text):
            break

        # Retain some previous text for context.
        start = max(
            end - overlap,
            start + 1,
        )

    return chunks


def build_document_chunks(
    sections: list[dict[str, Any]],
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[dict[str, Any]]:
    """
    Convert extracted document sections into searchable chunks.

    Each chunk retains its original source location.
    """

    chunks = []

    for section in sections:

        if not isinstance(section, dict):
            continue

        text = section.get("text", "")
        location = section.get(
            "location",
            "Unknown location",
        )

        if not isinstance(text, str):
            continue

        if not text.strip():
            continue

        section_chunks = split_text(
            text,
            chunk_size=chunk_size,
            overlap=overlap,
        )

        for section_chunk in section_chunks:

            chunks.append({
                "chunk_index": len(chunks),
                "location": str(location),
                "text": section_chunk,
            })

    return chunks
