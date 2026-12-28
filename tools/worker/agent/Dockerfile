FROM node:26-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ripgrep ca-certificates curl mariadb-client && rm -rf /var/lib/apt/lists/* \
    && npm install -g opencode-ai@1.19.6
COPY opencode.json /etc/opencode/opencode.json
COPY ignore /.ignore
ENV OPENCODE_CONFIG=/etc/opencode/opencode.json OPENCODE_DISABLE_AUTOUPDATE=1 OPENCODE_DISABLE_MODELS_FETCH=1
USER node
RUN mkdir -p /home/node/.local/share/opencode
WORKDIR /work
