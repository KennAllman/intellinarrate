FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=10000
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng && rm -rf /var/lib/apt/lists/* && useradd --create-home --uid 10001 appuser
WORKDIR /app
COPY IntelliNarrate-hosting-pilot.zip /tmp/IntelliNarrate-hosting-pilot.zip
RUN echo 'eac582fd043d1a20db3e820700a41365e5eb8e9f8d727fb02a72a528afb1a2fd  /tmp/IntelliNarrate-hosting-pilot.zip' | sha256sum -c - && python -m zipfile -e /tmp/IntelliNarrate-hosting-pilot.zip /tmp/source && cp -r /tmp/source/intellinarrate/app.py /tmp/source/intellinarrate/hosted.py /tmp/source/intellinarrate/requirements.txt /tmp/source/intellinarrate/static /app/ && pip install --no-cache-dir -r requirements.txt && rm -rf /tmp/source /tmp/IntelliNarrate-hosting-pilot.zip
USER appuser
EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn hosted:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]
