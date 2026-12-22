FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 CAMP_BIND=0.0.0.0 CAMP_DATA=/app/data
WORKDIR /app
COPY requirements.txt ai.txt ./
RUN pip install --no-cache-dir -r ai.txt && useradd -m -u 10001 camp && mkdir /app/data && chown camp /app/data
COPY *.py index.html ./
COPY static ./static
USER camp
EXPOSE 8040
CMD ["python","run.py"]
