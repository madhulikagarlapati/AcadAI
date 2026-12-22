"""
PDF ingestion pipeline for KLH_Document.pdf.

Extracts text (plus verified visual transcriptions for embedded table images on
PDF pages 4 and 15), detects section headings and printed document page numbers,
splits content into overlapping semantic chunks, computes normalized sentence
embeddings, and stores a persistent FAISS IndexFlatIP vector store plus metadata.
"""

from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import faiss
import numpy as np
import pymupdf
from dotenv import load_dotenv
from sentence_transformers import SentenceTransformer

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

PDF_PATH = BASE_DIR / "data" / "KLH_Document.pdf"
VECTOR_STORE_DIR = BASE_DIR / "vector_store"
INDEX_PATH = VECTOR_STORE_DIR / "klh.faiss"
CHUNKS_PATH = VECTOR_STORE_DIR / "chunks.json"
METADATA_PATH = VECTOR_STORE_DIR / "metadata.json"

DEFAULT_EMBEDDING_MODEL = os.getenv(
    "EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2"
)
DEFAULT_CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "900"))
DEFAULT_CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "180"))

# Running header/footer lines repeated across pages of KLH_Document.pdf
RUNNING_HEADER_RE = re.compile(
    r"^(Y25:\s*B\.Tech\.\s*-\s*Artificial Intelligence and Data Science|"
    r"Koneru Lakshmaiah Education Foundation\s*\(Deemed to be University\))$",
    re.IGNORECASE,
)

# Verified transcriptions of embedded table images that PyMuPDF text extraction
# cannot read directly from the PDF raster images.
EMBEDDED_TABLE_TRANSCRIPTIONS: dict[int, str] = {
    4: (
        "\n[Embedded Table — Degree Nomenclature Matrix: Major Flexibility vs. Program Add-on]\n"
        "No Program Add-On: No Major Flexibility = B.Tech.; Major Flexibility Honors = B.Tech. (Honors); "
        "Honors through Research = B.Tech. (Honors through Research); "
        "Honors through Innovation = B.Tech. (Honors through Innovation); "
        "Honors through Experiential Learning = B.Tech. (Honors through Experiential Learning).\n"
        "Program Add-On Specialization: No Major Flexibility = B.Tech. with Specialization; "
        "Honors = B.Tech. (Honors) with Specialization; "
        "Honors through Research = B.Tech. (Honors through Research) with Specialization; "
        "Honors through Innovation = B.Tech. (Honors through Innovation) with Specialization; "
        "Honors through Experiential Learning = B.Tech. (Honors through Experiential Learning) with Specialization.\n"
        "Program Add-On Minor: No Major Flexibility = B.Tech. with Minor; "
        "Honors = B.Tech. (Honors) with Minor; "
        "Honors through Research = B.Tech. (Honors through Research) with Minor; "
        "Honors through Innovation = B.Tech. (Honors through Innovation) with Minor; "
        "Honors through Experiential Learning = B.Tech. (Honors through Experiential Learning) with Minor.\n"
        "Program Add-On Double Major: No Major Flexibility = B.Tech. with Second Major; "
        "Honors = B.Tech. (Honors) with Second Major; "
        "Honors through Research = B.Tech. (Honors through Research) with Second Major; "
        "Honors through Innovation = B.Tech. (Honors through Innovation) with Second Major; "
        "Honors through Experiential Learning = B.Tech. (Honors through Experiential Learning) with Second Major."
    ),
    15: (
        "\n[Embedded Table — (i) Absolute Grading Scale]\n"
        "Outstanding | Letter Grade: O | Grade Point: 10 | Percentage of marks: 90 - 100\n"
        "Excellent | Letter Grade: A+ | Grade Point: 9 | Percentage of marks: 80 - 89\n"
        "Very Good | Letter Grade: A | Grade Point: 8 | Percentage of marks: 70 - 79\n"
        "Good | Letter Grade: B+ | Grade Point: 7 | Percentage of marks: 60 - 69\n"
        "Above Average | Letter Grade: B | Grade Point: 6 | Percentage of marks: 50 - 59\n"
        "Average | Letter Grade: C | Grade Point: 5 | Percentage of marks: 46 - 49\n"
        "Pass | Letter Grade: P | Grade Point: 4 | Percentage of marks: 40 - 45\n"
        "Fail | Letter Grade: F | Grade Point: 0 | Percentage of marks: 0 - 39\n"
        "Absent | Letter Grade: AB | Grade Point: 0 | Percentage of marks: Absent\n"
        "\n[Embedded Table — (ii) Relative Grading Scale]\n"
        "Letter Grade: O | Grade Point: 10 | Grade Calculation: total marks >= 90% and total marks >= mean + 1.50σ\n"
        "Letter Grade: A+ | Grade Point: 9 | Grade Calculation: μ + 0.50σ <= total marks < μ + 1.50σ\n"
        "Letter Grade: A | Grade Point: 8 | Grade Calculation: μ <= total marks < μ + 0.50σ\n"
        "Letter Grade: B+ | Grade Point: 7 | Grade Calculation: μ - 0.50σ <= total marks < μ\n"
        "Letter Grade: B | Grade Point: 6 | Grade Calculation: μ - 1.00σ <= total marks < μ - 0.50σ\n"
        "Letter Grade: C | Grade Point: 5 | Grade Calculation: μ - 1.25σ <= total marks < μ - 1.00σ\n"
        "Letter Grade: P | Grade Point: 4 | Grade Calculation: μ - 1.50σ <= total marks < μ - 1.25σ or >= 40\n"
        "Letter Grade: F | Grade Point: 0 | Grade Calculation: total marks < μ - 1.50σ or total marks <= 39\n"
        "Letter Grade: AB | Grade Point: 0 | Grade Calculation: Absent\n"
        "Note: μ (mu) is the mean mark of the class excluding marks >= 90% and <= 40% after rounding "
        "percentages to the next highest integer. σ (sigma) is the standard deviation of the marks."
    ),
}

# Known major section headings in KLH_Document.pdf for accurate source attribution
KNOWN_SECTIONS = [
    "Program Educational Objectives (PEOs)",
    "Program Outcomes & Program Specific Outcomes (PO & PSO)",
    "Program Rules & Regulations",
    "Admission Eligibility Criteria",
    "Program Structure and Curriculum",
    "Academic Flexibilities",
    "Major Flexibilities",
    "Program Add-ons",
    "Registration Process",
    "Special Purpose Semesters",
    "Summer Term Registration",
    "Course Categories",
    "Requirements for the award of Degree",
    "Multiple Entry and Exit System",
    "Branch Transfer",
    "Academic Bank of Credits",
    "Award of Class",
    "Award of Medals",
    "Course Flexibilities",
    "Attendance calculation in a course",
    "Attendance requirements leading to promotion",
    "Attendance-based marks",
    "Attendance waiver",
    "Compensatory (Extra) attendance policy",
    "Course-based promotion and detention policy",
    "Eligibility for appearing Sem-End Examination",
    "Assessment & Evaluation",
    "Semester-In Evaluation",
    "Semester-End Evaluation",
    "Absence in Assessment and Examination",
    "Make-up Exams",
    "Remedial Exams",
    "Remedial Classes Policy",
    "Assessment of Project/Research based Courses",
    "Grading Process",
    "Course handout",
    "Betterment",
    "Supplementary",
    "Revaluation",
    "Credit Transfer",
    "Semester Promotion policy",
    "Counselling procedure",
    "Academic Counselling",
    "Career Counselling",
    "Psychological Counselling",
    "Mentor-Mentee allocation",
    "Academic Counselling Board",
    "Rustication policy",
    "Malpractice penalty policy",
    "Plagiarism Penalty Policy",
    "Terminology",
    "FAQs",
]
_KNOWN_SECTION_MAP = {s.lower().rstrip(":"): s for s in KNOWN_SECTIONS}


def _match_section_heading(line: str) -> str | None:
    cleaned = re.sub(r"\s+", " ", line).strip().rstrip(":")
    if not cleaned:
        return None
    low = cleaned.lower()
    if low in _KNOWN_SECTION_MAP:
        return _KNOWN_SECTION_MAP[low]
    # Also match "Clause N: ..." headings inside Malpractice penalty policy
    return None


def _clean_page_lines(raw_text: str) -> tuple[list[str], int | None]:
    """Strip repeated headers/footers and extract printed document page number."""
    lines = [ln.rstrip() for ln in raw_text.splitlines()]
    cleaned: list[str] = []
    printed_page: int | None = None

    for idx, line in enumerate(lines):
        stripped = line.strip()
        if not stripped:
            cleaned.append("")
            continue
        if RUNNING_HEADER_RE.match(stripped):
            continue
        # The printed page number appears right at the top (first 4 lines) as a bare integer
        if idx < 5 and printed_page is None and re.fullmatch(r"\d{1,3}", stripped):
            printed_page = int(stripped)
            continue
        # Fix orphan bullet symbol placed on its own line by PyMuPDF
        if stripped == "•" and cleaned:
            cleaned[-1] = cleaned[-1].rstrip()
            continue
        cleaned.append(re.sub(r"[ \t]+", " ", stripped))

    return cleaned, printed_page


def _normalize_pdf_text(lines: list[str]) -> list[str]:
    """Join wrapped lines while preserving section headings, bullets, and tables."""
    normalized: list[str] = []
    for line in lines:
        if not line:
            if normalized and normalized[-1] != "":
                normalized.append("")
            continue
        # Keep explicit embedded-table markers and FAQ lines intact
        if (
            _match_section_heading(line)
            or line.startswith("[Embedded Table")
            or line.startswith("Q:")
            or line.startswith("A:")
            or line.startswith("Clause ")
            or line.startswith("Penalty:")
            or line.startswith("Note:")
            or line.startswith("PO")
            or line.startswith("PSO")
            or "|" in line
            or line.endswith(":")
        ):
            normalized.append(line)
        else:
            normalized.append(line)
    return normalized


def _split_page_into_sections(
    pdf_page: int,
    printed_page: int | None,
    lines: list[str],
    carry_section: str,
) -> tuple[list[dict[str, Any]], str]:
    """Group page lines by detected section heading."""
    sections: list[dict[str, Any]] = []
    current_section = carry_section
    buffer: list[str] = []

    def flush() -> None:
        text = "\n".join(buffer).strip()
        if text:
            sections.append(
                {
                    "pdf_page": pdf_page,
                    "document_page": printed_page,
                    "section": current_section,
                    "text": text,
                }
            )
        buffer.clear()

    for i, line in enumerate(lines):
        heading = _match_section_heading(line)
        # Avoid falsely splitting the page-12 passing-percent table on its column header
        if (
            heading == "Semester-In Evaluation"
            and i + 1 < len(lines)
            and "(Weightage in percent)" in lines[i + 1]
        ):
            heading = None
        if heading:
            # Flush previous section content only if we have accumulated real text
            if "\n".join(buffer).strip():
                flush()
            current_section = heading
            buffer.append(heading)
        else:
            buffer.append(line)

    flush()
    return sections, current_section


def _chunk_text(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[str]:
    """
    Split text into overlapping chunks preferring paragraph / sentence / FAQ boundaries.
    """
    cleaned = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(cleaned) <= chunk_size:
        return [cleaned] if cleaned else []

    # Split into logical units (blank-line paragraphs, lines starting with Q:, Clause, or bullet-like entries)
    units: list[str] = []
    current_unit: list[str] = []
    for line in cleaned.splitlines():
        if line == "":
            if current_unit:
                units.append(" ".join(current_unit).strip())
                current_unit = []
        elif (
            line.startswith("Q:")
            or line.startswith("Clause ")
            or line.startswith("[Embedded Table")
            or line.startswith("First Offense:")
            or line.startswith("Second Offense:")
            or line.startswith("Third Offense:")
            or line.startswith("Repeated Violations:")
            or re.match(r"^[A-Z][A-Za-z &/\-()]{2,55}:\s", line)
            and len(current_unit) > 0
            and "|" not in line
        ):
            if current_unit:
                units.append(" ".join(current_unit).strip())
                current_unit = []
            current_unit.append(line)
        else:
            current_unit.append(line)
    if current_unit:
        units.append(" ".join(current_unit).strip())

    # If a single unit is still huge (e.g. a very long paragraph), split on sentence boundaries
    split_units: list[str] = []
    for unit in units:
        if len(unit) <= chunk_size:
            split_units.append(unit)
        else:
            sentences = re.split(r"(?<=[.!?])\s+", unit)
            buf = ""
            for sent in sentences:
                if buf and len(buf) + len(sent) + 1 > chunk_size:
                    split_units.append(buf.strip())
                    buf = sent
                else:
                    buf = f"{buf} {sent}".strip()
            if buf:
                split_units.append(buf.strip())

    # Pack units into chunks with character overlap
    chunks: list[str] = []
    current_chunk: list[str] = []
    current_len = 0

    for unit in split_units:
        unit_len = len(unit)
        if current_chunk and current_len + unit_len + 1 > chunk_size:
            chunk_str = "\n".join(current_chunk).strip()
            if chunk_str:
                chunks.append(chunk_str)

            # Build overlap tail from the previous chunk
            overlap_parts: list[str] = []
            overlap_len = 0
            for prev_unit in reversed(current_chunk):
                if overlap_len + len(prev_unit) <= chunk_overlap:
                    overlap_parts.insert(0, prev_unit)
                    overlap_len += len(prev_unit) + 1
                elif not overlap_parts:
                    # Take tail snippet of the last unit
                    snippet = prev_unit[-chunk_overlap:].lstrip()
                    space_idx = snippet.find(" ")
                    if space_idx != -1:
                        snippet = snippet[space_idx + 1 :]
                    overlap_parts.insert(0, snippet)
                    overlap_len = len(snippet)
                    break
                else:
                    break

            current_chunk = overlap_parts
            current_len = sum(len(p) + 1 for p in current_chunk)

        current_chunk.append(unit)
        current_len += unit_len + 1

    if current_chunk:
        chunk_str = "\n".join(current_chunk).strip()
        if chunk_str:
            chunks.append(chunk_str)

    return chunks


def _extract_passing_table_summary(pdf_page: int, text: str) -> str:
    """Clarify the college passing requirement table extracted on PDF page 12."""
    if pdf_page == 12 and "College of Engineering" in text and "Semester-In Evaluation" in text:
        return (
            text
            + "\n[Structured Table — Minimum Passing Requirements (Pass Percent)]\n"
            + "College of Engineering passing requirements: Semester-In Evaluation Weightage (A) = 60%, "
            + "Semester-End Examination Weightage (B) = 40%, "
            + "Minimum Pass Percent in Aggregate (A+B) = 40%, "
            + "Minimum Pass Percent in Sem End Examination (B) = 40%."
        )
    return text


def extract_chunks_from_pdf(
    pdf_path: Path = PDF_PATH,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Parse the PDF into section-aware overlapping chunks and capture PDF metadata."""
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF file not found at {pdf_path}")

    doc = pymupdf.open(str(pdf_path))
    raw_meta = doc.metadata or {}
    total_pages = len(doc)
    file_size = pdf_path.stat().st_size

    all_chunks: list[dict[str, Any]] = []
    carry_section = "Program Overview"
    section_names_seen: list[str] = []

    for page_idx in range(total_pages):
        pdf_page = page_idx + 1
        page = doc[page_idx]
        raw_text = page.get_text("text")
        lines, printed_page = _clean_page_lines(raw_text)
        lines = _normalize_pdf_text(lines)

        page_sections, carry_section = _split_page_into_sections(
            pdf_page=pdf_page,
            printed_page=printed_page,
            lines=lines,
            carry_section=carry_section,
        )

        # Append verified table transcriptions for image-based tables on pages 4 & 15
        if pdf_page in EMBEDDED_TABLE_TRANSCRIPTIONS:
            if page_sections:
                page_sections[-1]["text"] += "\n" + EMBEDDED_TABLE_TRANSCRIPTIONS[pdf_page]
            else:
                page_sections.append(
                    {
                        "pdf_page": pdf_page,
                        "document_page": printed_page,
                        "section": carry_section,
                        "text": EMBEDDED_TABLE_TRANSCRIPTIONS[pdf_page],
                    }
                )

        # Make the page 12 passing-percent table unambiguous for retrieval & LLM
        for sec in page_sections:
            sec["text"] = _extract_passing_table_summary(pdf_page, sec["text"])
            if sec["section"] not in section_names_seen:
                section_names_seen.append(sec["section"])

            pieces = _chunk_text(sec["text"], chunk_size=chunk_size, chunk_overlap=chunk_overlap)
            for piece_idx, piece in enumerate(pieces):
                if len(piece.strip()) < 30:
                    continue
                # Include section heading context inside embedding text so retrieval is sharper
                enriched_text = f"Section: {sec['section']}\n{piece}"
                all_chunks.append(
                    {
                        "chunk_id": len(all_chunks),
                        "pdf_page": pdf_page,
                        "document_page": printed_page,
                        "section": sec["section"],
                        "part": piece_idx + 1,
                        "text": piece.strip(),
                        "embed_text": enriched_text.strip(),
                        "char_count": len(piece.strip()),
                    }
                )

    doc.close()

    pdf_metadata = {
        "filename": pdf_path.name,
        "file_size_bytes": file_size,
        "total_pages": total_pages,
        "format": raw_meta.get("format") or "PDF",
        "title": raw_meta.get("title") or "Y25: B.Tech. - Artificial Intelligence and Data Science (KLH Academic Rules & Regulations)",
        "author": raw_meta.get("author") or "Koneru Lakshmaiah Education Foundation (Deemed to be University)",
        "subject": raw_meta.get("subject") or "Program Rules & Regulations, Assessment, Grading, Attendance, and FAQs",
        "creator": raw_meta.get("creator") or "",
        "producer": raw_meta.get("producer") or "",
        "creation_date": raw_meta.get("creationDate") or "",
        "mod_date": raw_meta.get("modDate") or "",
        "sections_count": len(section_names_seen),
        "sections": section_names_seen,
    }

    return all_chunks, pdf_metadata


def build_vector_store(
    pdf_path: Path = PDF_PATH,
    embedding_model_name: str = DEFAULT_EMBEDDING_MODEL,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
    embedder: SentenceTransformer | None = None,
) -> dict[str, Any]:
    """Run full ingestion: extract -> chunk -> embed -> FAISS IndexFlatIP -> persist."""
    VECTOR_STORE_DIR.mkdir(parents=True, exist_ok=True)

    print(f"[Ingest] Extracting text and chunks from: {pdf_path}")
    chunks, pdf_metadata = extract_chunks_from_pdf(
        pdf_path=pdf_path,
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )
    print(f"[Ingest] Extracted {len(chunks)} chunks across {pdf_metadata['total_pages']} pages.")

    if not chunks:
        raise ValueError("No text chunks could be extracted from the PDF.")

    print(f"[Ingest] Loading embedding model: {embedding_model_name}")
    model = embedder or SentenceTransformer(embedding_model_name)

    texts_to_embed = [c["embed_text"] for c in chunks]
    print(f"[Ingest] Generating embeddings for {len(texts_to_embed)} chunks...")
    embeddings = model.encode(
        texts_to_embed,
        batch_size=32,
        show_progress_bar=False,
        normalize_embeddings=True,
        convert_to_numpy=True,
    ).astype(np.float32)

    dimension = int(embeddings.shape[1])
    # IndexFlatIP over L2-normalized vectors gives exact cosine similarity scores in [-1, 1]
    index = faiss.IndexFlatIP(dimension)
    index.add(embeddings)

    # Remove embed_text before persisting to keep chunks.json clean and compact
    persisted_chunks = [
        {k: v for k, v in chunk.items() if k != "embed_text"} for chunk in chunks
    ]

    faiss.write_index(index, str(INDEX_PATH))
    CHUNKS_PATH.write_text(
        json.dumps(persisted_chunks, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    indexed_at = datetime.now(timezone.utc).isoformat()
    metadata = {
        "status": "indexed",
        "last_indexing_status": "success",
        "indexed_at": indexed_at,
        "embedding_model": embedding_model_name,
        "embedding_dimension": dimension,
        "vector_db": "FAISS (IndexFlatIP - Cosine Similarity)",
        "total_chunks": len(persisted_chunks),
        "chunk_size": chunk_size,
        "chunk_overlap": chunk_overlap,
        "embedded_table_pages_transcribed": sorted(EMBEDDED_TABLE_TRANSCRIPTIONS.keys()),
        "pdf": pdf_metadata,
    }
    METADATA_PATH.write_text(
        json.dumps(metadata, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(f"[Ingest] Saved FAISS index ({index.ntotal} vectors, dim={dimension}) to {INDEX_PATH}")
    return metadata


if __name__ == "__main__":
    result = build_vector_store()
    print(
        f"[Ingest] Complete! Pages: {result['pdf']['total_pages']}, "
        f"Chunks: {result['total_chunks']}, Model: {result['embedding_model']}"
    )
