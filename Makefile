BUN ?= bun
WRANGLER ?= bunx wrangler

install:
	$(BUN) install

dev-api:
	cd api && envi workers dev

secrets-push:
	cd api && envi workers push

secrets-status:
	cd api && envi workers status

dev-web:
	cd web && envi run -- $(BUN) run dev

build:
	$(BUN) run build

db-generate:
	$(BUN) --filter './packages/db' db-generate

db-migrate:
	$(BUN) --filter './packages/db' db-migrate

deploy-api:
	envi workers deploy -c api/wrangler.toml

deploy-prod:
	envi workers deploy -c api/wrangler.toml --origin production --env production

deploy-web:
	cd web && envi run -- $(BUN) x next build --webpack && envi run -- $(BUN) x opennextjs-cloudflare build --skipNextBuild && $(BUN) x opennextjs-cloudflare deploy

deploy-all: deploy-api deploy-web

ci:
	bash scripts/ci-check.sh

typecheck:
	$(BUN) run typecheck

clean:
	rm -rf api/dist packages/db/dist packages/contracts/dist web/.open-next

agent:
	muse resume 01a21efa-9748-73b3-9e11-35e57bacdf96