# QuantScholar 화면 + REST API. 의존성이 없어 npm install이 필요 없습니다.
#   docker build -t quantscholar . && docker run --rm -p 127.0.0.1:6901:6901 quantscholar
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY config ./config
COPY site ./site
USER node
EXPOSE 6901
HEALTHCHECK CMD wget -qO- http://127.0.0.1:6901/health || exit 1
CMD ["node", "src/api/server.mjs", "--host", "0.0.0.0"]
