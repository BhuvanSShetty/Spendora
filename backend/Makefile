.PHONY: up down logs unit integration build fmt

up:
	docker compose up --build -d

down:
	docker compose down

logs:
	docker compose logs -f api

unit:
	docker build --target test -t expense-tracker-tests .
	docker run --rm expense-tracker-tests

integration:
	docker compose -f compose.test.yaml up --build --abort-on-container-exit --exit-code-from tests

build:
	docker build --target production -t expense-tracker-api:release .

fmt:
	gofmt -w cmd internal
