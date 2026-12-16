// Saytning ommaviy manzili (SEO: canonical, OpenGraph, sitemap, robots, JSON-LD).
// NEXT_PUBLIC_SITE_URL build paytida beriladi (deploy: https://sifatlibrary.uz);
// berilmasa — TZ dagi asosiy domen.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://sifat.uz"
).replace(/\/+$/, "");

/** Rasmiy sahifalar — saytdagi barcha aloqa havolalari shu yerdan olinadi. */
export const TELEGRAM_URL = "https://t.me/sifatlibrary";
export const INSTAGRAM_URL = "https://www.instagram.com/sifatlibrary/";
