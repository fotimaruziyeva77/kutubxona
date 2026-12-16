"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isValidEan13 } from "@/lib/scan-batch";

/**
 * Kamera oqimi + EAN-13 o'qish. Chrome/Android — BarcodeDetector; iOS
 * Safari/Firefox — zxing. Faqat EAN-13 qidiriladi: kitob orqasida shtrix-kod
 * yonida ko'pincha QR ham bor va umumiy o'quvchi avval o'shani topib, ISBN'ni
 * o'tkazib yuborardi.
 */
type ZxingReaderLike = { decodeFromCanvas(canvas: HTMLCanvasElement): { getText(): string } };
type DetectorLike = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };

let zxingLoader: Promise<ZxingReaderLike | null> | null = null;
const loadZxing = () =>
  (zxingLoader ??= Promise.all([import("@zxing/browser"), import("@zxing/library")])
    .then(
      ([b, l]) =>
        new b.BrowserMultiFormatReader(
          new Map<number, unknown>([
            [l.DecodeHintType.POSSIBLE_FORMATS, [l.BarcodeFormat.EAN_13]],
            [l.DecodeHintType.TRY_HARDER, true],
          ]) as ConstructorParameters<typeof b.BrowserMultiFormatReader>[0],
        ),
    )
    .catch(() => {
      zxingLoader = null; // tarmoq uzilgan bo'lishi mumkin — keyingi safar qayta yuklansin
      return null;
    }));

const ZXING_THROTTLE_MS = 150;

export type CameraError = "" | "denied" | "unsupported" | "stopped";

export function useBarcodeCamera({
  onCode,
  scanning = true,
}: {
  /** Kod ko'rinib turgan har kadrda chaqiriladi — takrorni chaqiruvchi saralaydi. */
  onCode: (code: string) => void;
  /** false — kamera yoniq, lekin kod o'qilmaydi (muqova suratga olinayotganda). */
  scanning?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  const scanningRef = useRef(scanning);
  const [error, setError] = useState<CameraError>("");
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onCodeRef.current = onCode;
    scanningRef.current = scanning;
  }, [onCode, scanning]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    let lastZxing = 0;
    let detector: DetectorLike | null = null;
    const canvas = document.createElement("canvas");

    const Native = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => DetectorLike })
      .BarcodeDetector;
    if (Native) {
      try {
        detector = new Native({ formats: ["ean_13"] });
      } catch {
        detector = null;
      }
    }

    /** true — davom etish mumkin, false — bu brauzerda o'qib bo'lmaydi. */
    const readFrame = async (video: HTMLVideoElement): Promise<boolean> => {
      if (!detector && Date.now() - lastZxing < ZXING_THROTTLE_MS) return true;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return false;
      ctx.drawImage(video, 0, 0);
      let code: string | undefined;
      if (detector) {
        code = (await detector.detect(canvas)).map((b) => b.rawValue).find(isValidEan13);
      } else {
        lastZxing = Date.now();
        const reader = await loadZxing();
        if (!reader) return false;
        try {
          code = reader.decodeFromCanvas(canvas).getText();
        } catch {
          /* bu kadrda kod topilmadi */
        }
      }
      if (code && isValidEan13(code) && !stopped && scanningRef.current) onCodeRef.current(code);
      return true;
    };

    const loop = async () => {
      if (stopped) return;
      const video = videoRef.current;
      if (scanningRef.current && video && video.readyState === video.HAVE_ENOUGH_DATA) {
        let ok = true;
        try {
          ok = await readFrame(video);
        } catch {
          // BarcodeDetector ba'zi qurilmalarda e'lon qilingan, lekin ishlamaydi — zxing'ga o'tamiz.
          detector = null;
        }
        if (stopped) return;
        if (!ok) {
          setError("unsupported");
          return;
        }
      }
      raf = requestAnimationFrame(() => void loop());
    };

    (async () => {
      setError("");
      setReady(false);
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("unsupported");
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        stream = s;
        if (stopped) {
          s.getTracks().forEach((tr) => tr.stop());
          return;
        }
        // Telefon boshqa ilovaga o'tganda kamerani uzib qo'yishi mumkin.
        s.getVideoTracks()[0]?.addEventListener("ended", () => {
          if (!stopped) {
            setReady(false);
            setError("stopped");
          }
        });
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => undefined);
          if (stopped) return;
          setReady(true);
          void loop();
        }
      } catch {
        if (!stopped) setError("denied");
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [attempt]);

  const restart = useCallback(() => setAttempt((n) => n + 1), []);
  return { videoRef, error, ready, restart };
}
