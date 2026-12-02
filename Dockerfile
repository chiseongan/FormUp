# Cloud Run 배포용. DATABASE_URL 은 이미지에 넣지 않고 실행 환경(Secret Manager)에서 전달한다.
FROM node:24-slim
WORKDIR /app
# 영상 변환
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY lib ./lib
COPY db ./db
COPY public ./public
USER node
CMD ["node", "server.js"]
