.PHONY: up down backend-up backend-down backend-unit backend-integration frontend-install frontend-dev frontend-build frontend-test

up:
	docker compose --env-file backend/.env up --build -d

down:
	docker compose --env-file backend/.env down

backend-up:
	$(MAKE) -C backend up

backend-down:
	$(MAKE) -C backend down

backend-unit:
	$(MAKE) -C backend unit

backend-integration:
	$(MAKE) -C backend integration

frontend-install:
	npm --prefix frontend install

frontend-dev:
	npm --prefix frontend run dev

frontend-build:
	npm --prefix frontend run build

frontend-test:
	npm --prefix frontend run test
