# Seven Days keep-alive (§16.5): one GET of /api/health, then exit. Railway runs it on the cron in railway.json.
# RAILWAY_HEALTH_URL is set in the Railway service variables, e.g. https://<prod>/api/health
FROM curlimages/curl:8.11.1
USER curl_user
ENTRYPOINT ["/bin/sh", "-c", "test -n \"$RAILWAY_HEALTH_URL\" || { echo 'RAILWAY_HEALTH_URL is not set' >&2; exit 1; }; curl -fsS --retry 3 --retry-delay 20 --max-time 30 \"$RAILWAY_HEALTH_URL\" && echo"]
