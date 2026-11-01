# syntax=docker/dockerfile:1.7
FROM golang:1.27.4-bookworm AS source
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/go/pkg/mod go mod download

FROM source AS development
EXPOSE 8080
CMD ["go", "run", "-mod=mod", "./cmd/api"]

FROM source AS test
CMD ["go", "test", "-mod=mod", "-race", "-count=1", "./..."]

FROM source AS integration-test
CMD ["go", "test", "-mod=mod", "-race", "-tags=integration", "-count=1", "./..."]

FROM source AS build
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -mod=mod -trimpath -ldflags="-s -w" -o /out/api ./cmd/api && \
    CGO_ENABLED=0 go build -mod=mod -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate && \
    CGO_ENABLED=0 go build -mod=mod -trimpath -ldflags="-s -w" -o /out/admin ./cmd/admin && \
    CGO_ENABLED=0 go build -mod=mod -trimpath -ldflags="-s -w" -o /out/worker ./cmd/worker

FROM gcr.io/distroless/static-debian12:nonroot AS production
WORKDIR /app
COPY --from=build /out/ /app/
ENV APP_ENV=production LISTEN_ADDR=:8080
USER 65532:65532
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["/app/api", "healthcheck"]
ENTRYPOINT ["/app/api"]
