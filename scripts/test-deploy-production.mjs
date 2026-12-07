import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const image = process.argv[2];
if (!image) throw new Error('Provide the application image to test');
const script = readFileSync(new URL('./deploy-production.sh', import.meta.url)).toString('base64');
const fixture = `
set -eu
mkdir -p /opt/apps/sistem-safar-gold /tmp/safar-bin
cd /opt/apps/sistem-safar-gold
mkdir .git
printf 'SAFAR_HOST=safargold.com\\n' > .env.production
printf '%s' '${script}' | base64 -d > /tmp/deploy.sh
cat > /tmp/safar-bin/git <<'EOF'
#!/bin/sh
if [ "$1" = remote ]; then echo https://github.com/kotagedejewellery/safar-gold.git; fi
exit 0
EOF
cat > /tmp/safar-bin/docker <<'EOF'
#!/bin/sh
printf '%s\\n' "$*" >> /tmp/safar-trace
case "$1" in
  inspect)
    case "\${3-}" in
      *project*) echo safar-gold ;;
      *service*) echo app ;;
      *Running*) echo true ;;
      *Health*) echo healthy ;;
    esac ;;
  compose)
    case "$*" in *' ps -q app') echo synthetic-container ;; esac
    case "$*" in *compose.preflight.yml*' up '*) [ "\${MODE}" != preflight-fail ] || exit 1 ;; esac ;;
esac
exit 0
EOF
cat > /tmp/safar-bin/curl <<'EOF'
#!/bin/sh
printf 'curl\\n' >> /tmp/safar-trace
[ "\${MODE}" != cutover-fail ] || exit 1
if [ "\${MODE}" = proxy-delay ]; then
  count=$(cat /tmp/safar-curl-count 2>/dev/null || printf 0)
  count=$((count + 1))
  printf '%s' "$count" > /tmp/safar-curl-count
  [ "$count" -gt 2 ] || exit 22
fi
case "$*" in *www.safargold.com*) printf '%s' 'https://safargold.com/api/health' ;; esac
EOF
cat > /tmp/safar-bin/sleep <<'EOF'
#!/bin/sh
exit 0
EOF
cat > /tmp/safar-bin/openssl <<'EOF'
#!/bin/sh
count=$(cat /tmp/safar-random-count 2>/dev/null || printf 0)
count=$((count + 1))
printf '%s' "$count" > /tmp/safar-random-count
printf '%064d\\n' "$count"
EOF
chmod +x /tmp/safar-bin/*
export PATH="/tmp/safar-bin:$PATH" DEPLOY_SHA=synthetic
rm .env.production
MODE=success bash /tmp/deploy.sh >/dev/null
[ "$(stat -c %a .env.production)" = 600 ]
[ "$(grep -c '^SAFAR_HOST=safargold.com$' .env.production)" = 1 ]
[ "$(grep -E '^(BETTER_AUTH_SECRET|SAFAR_POSTGRES_PASSWORD|SAFAR_APP_PASSWORD)=' .env.production | cut -d= -f2 | sort -u | wc -l)" = 3 ]
env_checksum=$(sha256sum .env.production)
MODE=success bash /tmp/deploy.sh >/dev/null
[ "$(sha256sum .env.production)" = "$env_checksum" ]
for mode in success proxy-delay preflight-fail cutover-fail; do
  : > /tmp/safar-trace; rm -f /tmp/safar-curl-count
  export MODE="$mode"
  if bash /tmp/deploy.sh; then outcome=ok; else outcome=failed; fi
  case "$mode" in
    success)
      [ "$outcome" = ok ]
      grep -q '^stop safar-gold-app-1$' /tmp/safar-trace
      ! grep -q '^start safar-gold-app-1$' /tmp/safar-trace ;;
    proxy-delay)
      [ "$outcome" = ok ]
      [ "$(grep -c '^curl$' /tmp/safar-trace)" = 4 ]
      ! grep -q '^start safar-gold-app-1$' /tmp/safar-trace ;;
    preflight-fail)
      [ "$outcome" = failed ]
      ! grep -q '^stop safar-gold-app-1$' /tmp/safar-trace ;;
    cutover-fail)
      [ "$outcome" = failed ]
      grep -q '^stop safar-gold-app-1$' /tmp/safar-trace
      grep -q '^start safar-gold-app-1$' /tmp/safar-trace ;;
  esac
done
echo 'Cutover tests passed: success, delayed proxy routing, preflight failure, and rollback.'
`;
const result = spawnSync('docker', ['run', '-i', '--rm', '--network', 'none', '--user', 'root', '--entrypoint', 'bash', image, '-s'], { input: fixture, encoding: 'utf8' });
if (result.error || result.status !== 0) throw new Error(`Cutover test failed: ${result.error?.message ?? result.stderr}`);
console.log(result.stdout.trim());
