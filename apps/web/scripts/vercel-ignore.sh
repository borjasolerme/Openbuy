#!/bin/sh
# Vercel's "Ignored Build Step" (ignoreCommand in vercel.json): exit 0 skips
# the build, exit 1 runs it. Only production, from main, is built.
echo "VERCEL_ENV=${VERCEL_ENV:-unset} VERCEL_GIT_COMMIT_REF=${VERCEL_GIT_COMMIT_REF:-unset}"
if [ "$VERCEL_ENV" = "production" ] || [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then
  echo "Production: build."
  exit 1
fi
echo "Not production: skipped. Only main deploys."
exit 0
