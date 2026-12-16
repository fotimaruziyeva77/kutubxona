#!/usr/bin/env bash
# Kutubxona fondini tozalash (kitoblarni boshqatdan kiritish uchun).
#   sudo bash /srv/kutubxona/deploy/clear-books.sh
# Avval ro'yxatni ko'rsatadi, zaxira oladi va OCHIRISH so'zini yozdiradi.
set -euo pipefail
cd "$(dirname "$0")"

read -rp "Kutubxona kodi [LIB-SCH-07002-001]: " LIBRARY_CODE
export LIBRARY_CODE="${LIBRARY_CODE:-LIB-SCH-07002-001}"
echo "Nimani o'chiramiz?"
echo "  1) Faqat bitta fayldan yuklangan ro'yxat (ISBN 9789943000...)"
echo "  2) Barcha kitoblar"
read -rp "Tanlang [1]: " R
case "${R:-1}" in
  1) export SCOPE=sample ;;
  2) export SCOPE=all ;;
  *) echo "1 yoki 2 ni tanlang"; exit 1 ;;
esac

run() { docker compose run --rm -e LIBRARY_CODE -e SCOPE -e APPLY tools node prisma/clear-books.js; }

APPLY=0 run
read -rp "Davom etish uchun OCHIRISH deb yozing: " OK
[ "$OK" = "OCHIRISH" ] || { echo "Bekor qilindi, hech narsa o'chmadi."; exit 0; }

bash backup.sh
APPLY=1 run
