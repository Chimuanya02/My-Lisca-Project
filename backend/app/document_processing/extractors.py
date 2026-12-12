
from io import BytesIO
from pathlib import Path
from typing import Any

import fitz
import pandas as pd

from docx import Document
from pptx import Presentation
from openpyxl import load_workbook


# Maximum amount of extracted text returned for one document.
MAX_EXTRACTED_CHARACTERS = 300_000

# Limit spreadsheet extraction to avoid processing enormous sheets.
MAX_SPREADSHEET_ROWS = 2000
MAX_SPREADSHEET_COLUMNS = 80


def clean_text(value: Any) -> str:
    """Convert extracted values into clean text."""

    if value is None:
        return ""

    return str(value).strip()


def extract_pdf(content: bytes) -> list[dict[str, str]]:
    """Extract text from each PDF page."""

    sections = []

    try:
        with fitz.open(stream=content, filetype="pdf") as pdf:

            if pdf.needs_pass:
                raise ValueError(
                    "This PDF is password-protected. "
                    "Unlock it before uploading."
                )

            for page_number, page in enumerate(pdf, start=1):

                page_text = page.get_text("text").strip()

                if page_text:
                    sections.append({
                        "location": f"Page {page_number}",
                        "text": page_text,
                    })

    except ValueError:
        raise

    except Exception as error:
        raise ValueError(
            "Unable to read this PDF. It may be damaged "
            "or not be a valid PDF document."
        ) from error

    return sections


def extract_word(content: bytes) -> list[dict[str, str]]:
    """Extract paragraphs and tables from a DOCX document."""

    sections = []

    try:
        document = Document(BytesIO(content))

        for index, paragraph in enumerate(
            document.paragraphs,
            start=1
        ):
            text = paragraph.text.strip()

            if text:
                sections.append({
                    "location": f"Paragraph {index}",
                    "text": text,
                })

        for table_number, table in enumerate(
            document.tables,
            start=1
        ):
            for row_number, row in enumerate(
                table.rows,
                start=1
            ):
                cells = [
                    cell.text.strip()
                    for cell in row.cells
                ]

                row_text = " | ".join(
                    cell for cell in cells if cell
                )

                if row_text:
                    sections.append({
                        "location": (
                            f"Table {table_number}, "
                            f"Row {row_number}"
                        ),
                        "text": row_text,
                    })

    except Exception as error:
        raise ValueError(
            "Unable to read this Word document. "
            "Make sure it is a valid DOCX file."
        ) from error

    return sections


def extract_powerpoint(
    content: bytes
) -> list[dict[str, str]]:
    """Extract text from PowerPoint slides."""

    sections = []

    try:
        presentation = Presentation(BytesIO(content))

        for slide_number, slide in enumerate(
            presentation.slides,
            start=1
        ):
            slide_parts = []

            for shape in slide.shapes:

                if shape.has_text_frame:
                    text = shape.text.strip()

                    if text:
                        slide_parts.append(text)

                if shape.has_table:
                    for row in shape.table.rows:
                        values = [
                            cell.text.strip()
                            for cell in row.cells
                        ]

                        row_text = " | ".join(
                            value for value in values if value
                        )

                        if row_text:
                            slide_parts.append(row_text)

            slide_text = "\n".join(slide_parts)

            if slide_text.strip():
                sections.append({
                    "location": f"Slide {slide_number}",
                    "text": slide_text,
                })

    except Exception as error:
        raise ValueError(
            "Unable to read this PowerPoint presentation. "
            "Make sure it is a valid PPTX file."
        ) from error

    return sections


def extract_excel_xlsx(
    content: bytes
) -> list[dict[str, str]]:
    """Extract worksheet data from an XLSX workbook."""

    sections = []

    try:
        workbook = load_workbook(
            BytesIO(content),
            read_only=True,
            data_only=True,
        )

        try:
            for worksheet in workbook.worksheets:

                lines = []

                max_rows = min(
                    worksheet.max_row or 0,
                    MAX_SPREADSHEET_ROWS,
                )

                max_columns = min(
                    worksheet.max_column or 0,
                    MAX_SPREADSHEET_COLUMNS,
                )

                for row_number, row in enumerate(
                    worksheet.iter_rows(
                        min_row=1,
                        max_row=max_rows,
                        max_col=max_columns,
                        values_only=True,
                    ),
                    start=1,
                ):
                    values = [
                        clean_text(value)
                        for value in row
                    ]

                    if any(values):
                        lines.append(
                            f"Row {row_number}: "
                            + " | ".join(values)
                        )

                if lines:
                    sections.append({
                        "location": (
                            f"Worksheet: {worksheet.title}"
                        ),
                        "text": "\n".join(lines),
                    })

        finally:
            workbook.close()

    except Exception as error:
        raise ValueError(
            "Unable to read this Excel workbook. "
            "Make sure it is a valid XLSX file."
        ) from error

    return sections


def extract_excel_xls(
    content: bytes
) -> list[dict[str, str]]:
    """Extract data from an older XLS workbook."""

    sections = []

    try:
        workbook = pd.ExcelFile(
            BytesIO(content),
            engine="xlrd",
        )

        for sheet_name in workbook.sheet_names:

            dataframe = pd.read_excel(
                workbook,
                sheet_name=sheet_name,
                nrows=MAX_SPREADSHEET_ROWS,
                dtype=str,
            )

            sheet_text = dataframe.fillna("").to_string(
                index=False
            )

            if sheet_text.strip():
                sections.append({
                    "location": f"Worksheet: {sheet_name}",
                    "text": sheet_text,
                })

    except Exception as error:
        raise ValueError(
            "Unable to read this XLS workbook. "
            "Make sure it is a valid XLS file."
        ) from error

    return sections


def extract_csv(content: bytes) -> list[dict[str, str]]:
    """Extract rows and columns from a CSV file."""

    dataframe = None

    for encoding in ["utf-8-sig", "cp1252"]:

        try:
            dataframe = pd.read_csv(
                BytesIO(content),
                encoding=encoding,
                dtype=str,
                keep_default_na=False,
                nrows=MAX_SPREADSHEET_ROWS,
                sep=None,
                engine="python",
                on_bad_lines="skip",
            )

            break

        except UnicodeDecodeError:
            continue

        except Exception as error:
            raise ValueError(
                "Unable to read this CSV file. "
                "Check that it contains valid tabular data."
            ) from error

    if dataframe is None:
        raise ValueError(
            "The CSV file uses an unsupported text encoding."
        )

    return [{
        "location": "CSV data",
        "text": dataframe.to_string(index=False),
    }]


def extract_text_file(content: bytes) -> list[dict[str, str]]:
    """Read plain text and supported source-code files."""

    decoded_text = None

    for encoding in ["utf-8-sig", "utf-16", "cp1252"]:

        try:
            decoded_text = content.decode(encoding)
            break

        except UnicodeDecodeError:
            continue

    if decoded_text is None:
        raise ValueError(
            "Unable to decode this text file."
        )

    return [{
        "location": "Document content",
        "text": decoded_text.strip(),
    }]


def extract_document(
    filename: str,
    content: bytes,
) -> dict[str, Any]:
    """
    Detect a document format and extract its text.

    The returned sections preserve their original locations
    so later AI answers can cite the source.
    """

    extension = Path(filename).suffix.lower()

    supported_extractors = {
        ".pdf": extract_pdf,
        ".docx": extract_word,
        ".pptx": extract_powerpoint,
        ".xlsx": extract_excel_xlsx,
        ".xls": extract_excel_xls,
        ".csv": extract_csv,
    }

    text_extensions = {
        ".txt",
        ".md",
        ".py",
        ".js",
        ".jsx",
        ".ts",
        ".tsx",
        ".html",
        ".css",
        ".java",
        ".cpp",
        ".c",
        ".h",
        ".json",
        ".xml",
        ".yaml",
        ".yml",
    }

    if extension in supported_extractors:
        sections = supported_extractors[extension](content)

    elif extension in text_extensions:
        sections = extract_text_file(content)

    else:
        raise ValueError(
            f"The {extension or 'unknown'} format is not supported "
            "by the current extraction engine."
        )

    # Calculate the original extracted text size.
    original_character_count = sum(
        len(section["text"])
        for section in sections
    )

    # Limit the text returned by the API.
    remaining = MAX_EXTRACTED_CHARACTERS
    limited_sections = []

    for section in sections:

        if remaining <= 0:
            break

        section_text = section["text"]

        limited_text = section_text[:remaining]

        if limited_text.strip():
            limited_sections.append({
                "location": section["location"],
                "text": limited_text,
            })

            remaining -= len(limited_text)

    full_text = "\n\n".join(
        section["text"]
        for section in limited_sections
    )

    truncated = (
        original_character_count > MAX_EXTRACTED_CHARACTERS
    )

    return {
        "filename": Path(filename).name,
        "extension": extension,
        "character_count": original_character_count,
        "returned_character_count": len(full_text),
        "section_count": len(limited_sections),
        "truncated": truncated,
        "sections": limited_sections,
        "text": full_text,
    }
