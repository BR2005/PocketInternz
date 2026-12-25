FROM docker:28-cli AS cli
FROM python:3.12-slim
COPY --from=cli /usr/local/bin/docker /usr/local/bin/docker
WORKDIR /worker
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd -m worker
COPY main.py broker.py seccomp_profile.json ./
USER worker
EXPOSE 8000
CMD ["uvicorn","main:app","--host","0.0.0.0","--port","8000","--limit-concurrency","6"]
