from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from fastapi import HTTPException


def parse(name, raw):
    ext = Path(name).suffix.lower()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(413, "文件超过 5 MB")
    try:
        if ext in (".txt", ".md"):
            content = raw.decode("utf-8-sig")
        elif ext == ".pdf":
            from pypdf import PdfReader

            reader = PdfReader(BytesIO(raw))
            if reader.is_encrypted or len(reader.pages) > 60:
                raise ValueError
            parts = []
            for page in reader.pages:
                parts.append(page.extract_text() or "")
                if sum(map(len, parts)) > 16000:
                    break
            content = "\n".join(parts)
        elif ext == ".docx":
            from docx import Document

            with ZipFile(BytesIO(raw)) as z:
                if sum(i.file_size for i in z.infolist()) > 25000000:
                    raise ValueError
            d = Document(BytesIO(raw))
            content = "\n".join(
                [p.text for p in d.paragraphs]
                + [
                    " | ".join(c.text for c in row.cells)
                    for t in d.tables
                    for row in t.rows
                ]
            )
        else:
            raise ValueError
    except Exception:
        raise HTTPException(
            422, "请检查格式、编码和文件内容。PDF 最多 60 页，不支持加密文件。"
        )
    content = content.strip()
    if not content or len(content) > 12000 or "\x00" in content:
        raise HTTPException(
            422, "需要 1–12000 字可读正文。扫描件请先做 OCR，长文请拆分。"
        )
    return content
