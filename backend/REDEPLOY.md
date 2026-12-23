# Redeploy the backend

How to ship a backend code change to production. Do the steps in order and
check that each one worked before you start the next.

Production is one VM running Docker Compose (backend, Celery worker, Celery
beat, Redis, Caddy, Cloud SQL proxy). The VM pulls the backend image from
Artifact Registry. A redeploy is: push the code, build and push a new image
from WSL, then pull it on the server and restart.

| Thing | Value |
|---|---|
| Image | `northamerica-northeast2-docker.pkg.dev/homeatlas-513912/homeatlasdbrepository/mls-backend:latest` |
| GCP project | `homeatlas-513912` |
| Server | `ssh patelneil912@100.126.139.57` |
| App folder on the server | `/opt/mls-backend` |
| Public API | `https://api.estate-4u.com` |

---

## 0. (Recommended) Run the tests first, in the Windows terminal

Blank the CRM variables first, otherwise test runs can send real leads to the CRM.

```powershell
cd C:\Users\bisht\Desktop\ravanAi\mls-backend\mls-backend
$env:GHL_API_KEY = ""; $env:GHL_LOCATION_ID = ""; $env:REALTOR_INBOX_EMAIL = ""
python manage.py test homepage mls
```

## 1. Commit and push, in the Windows terminal

Backend:

```powershell
cd C:\Users\bisht\Desktop\ravanAi\mls-backend\mls-backend
git status
git add <the files you changed>
git commit -m "Describe the change"
git push
```

Frontend, if it changed too:

```powershell
cd C:\Users\bisht\Desktop\ravanAi\mls-v3-frontend
git status
git add <the files you changed>
git commit -m "Describe the change"
git push
```

Use `git status` to pick the files. Name them one by one instead of `git add .`
so `.env` files and scratch files stay out.

## 2. Build and push the backend image, in the Ubuntu (WSL) terminal

```bash
cd /mnt/c/Users/bisht/Desktop/ravanAi/mls-backend/mls-backend
docker build -t northamerica-northeast2-docker.pkg.dev/homeatlas-513912/homeatlasdbrepository/mls-backend:latest . && \
docker push northamerica-northeast2-docker.pkg.dev/homeatlas-513912/homeatlasdbrepository/mls-backend:latest
```

Wait until the push prints `latest: digest: sha256:...`. That means the image
is in the registry.

## 3. Deploy on the server

SSH in:

```bash
ssh patelneil912@100.126.139.57
```

Then:

```bash
cd /opt/mls-backend
sudo docker compose -f docker-compose.prod.yml --env-file .env.prod pull backend worker beat
sudo docker compose -f docker-compose.prod.yml --env-file .env.prod up -d backend worker beat
sudo docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend python manage.py migrate
sudo docker compose -f docker-compose.prod.yml --env-file .env.prod ps
sudo docker image prune -f
```

In the `ps` output, `backend`, `worker` and `beat` should show CREATED as
"seconds ago". `migrate` is safe to run every time; it says "No migrations to
apply" when there are none.

## 4. Check it worked

From your laptop:

```powershell
curl https://api.estate-4u.com/health/
curl https://api.estate-4u.com/health/ready/
```

`health/ready/` should return `{"status":"ok","database":"ok"}`. Then open the
site and check the change you shipped.

## If something broke

Logs on the server:

```bash
cd /opt/mls-backend
sudo docker compose -f docker-compose.prod.yml --env-file .env.prod logs --tail=200 backend
sudo docker compose -f docker-compose.prod.yml --env-file .env.prod logs --tail=200 worker
```

To go back to the previous code: in the Windows terminal, run `git revert <bad commit>`
and `git push`. Then repeat steps 2 and 3. A migration that already ran is not
undone by this.
