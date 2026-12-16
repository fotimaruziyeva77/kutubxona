#!/usr/bin/env bash
# HAMMA kutubxonani kitoblari va tarixi bilan o'chirish (boshqatdan yaratish uchun).
#   sudo bash /srv/kutubxona/deploy/clear-libraries.sh
# Avval ro'yxatni ko'rsatadi, zaxira oladi va HAMMASINI OCHIRISH deb yozdiradi.
set -euo pipefail
cd "$(dirname "$0")"

run() { docker compose run --rm -e APPLY tools node prisma/clear-libraries.js; }

export APPLY=0
run
read -rp "Davom etish uchun HAMMASINI OCHIRISH deb yozing: " OK
[ "$OK" = "HAMMASINI OCHIRISH" ] || { echo "Bekor qilindi, hech narsa o'chmadi."; exit 0; }

bash backup.sh
export APPLY=1
run
