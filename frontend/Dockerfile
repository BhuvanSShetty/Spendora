FROM node:22-bookworm-slim AS source
WORKDIR /app
COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .

FROM source AS test
CMD ["npm", "run", "test"]

FROM source AS build
ARG VITE_API_BASE_URL=/api
ARG VITE_AUTH_LOGIN_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} VITE_AUTH_LOGIN_URL=${VITE_AUTH_LOGIN_URL}
RUN npm run build

FROM nginx:1.28-alpine AS production
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
ENTRYPOINT ["nginx", "-g", "daemon off;"]
