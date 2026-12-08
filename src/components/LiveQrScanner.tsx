import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, QrCode, Search, Upload } from 'lucide-react';

interface LiveQrScannerProps {
  onVerifyCode: (code: string) => Promise<void> | void;
  loading?: boolean;
  demoCardCode?: string;
}

export function LiveQrScanner({
  onVerifyCode,
  loading = false,
  demoCardCode = 'JMC-2026-1001',
}: LiveQrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string>('');
  const [manualCode, setManualCode] = useState<string>('');
  const [lastScanned, setLastScanned] = useState<string>('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });
        if (code && code.data && code.data !== lastScanned) {
          setLastScanned(code.data);
          setManualCode(code.data);
          stopCamera();
          void onVerifyCode(code.data);
          return;
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }, [lastScanned, onVerifyCode, stopCamera]);

  const startCamera = async () => {
    setCameraError('');
    setLastScanned('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('المتصفح لا يدعم تشغيل الكاميرا مباشرة. يمكنك رفع صورة QR أو إدخال الرقم يدوياً.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setCameraError(
        'تعذر الوصول إلى الكاميرا (يرجى منح صلاحية الكاميرا أو استخدام خيار رفع صورة البطاقة).'
      );
      stopCamera();
    }
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setCameraError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded && decoded.data) {
          setManualCode(decoded.data);
          void onVerifyCode(decoded.data);
        } else {
          setCameraError('لم يتم العثور على رمز QR واضح داخل الصورة المرفوعة.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    void onVerifyCode(manualCode.trim());
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            ماسح رمز QR المباشر للتحقق من البطاقة
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            وجّه كاميرا الجهاز نحو بطاقة المواطن أو ارفع صورة الرمز أو أدخل رقم البطاقة للتحقق الفوري.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!cameraActive ? (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              <Camera className="h-4 w-4" />
              تشغيل ماسح الكاميرا
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-800 whitespace-nowrap shrink-0"
            >
              <CameraOff className="h-4 w-4" />
              إيقاف الكاميرا
            </button>
          )}

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0">
            <Upload className="h-4 w-4" />
            قراءة من صورة QR
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleImageUpload(e.target.files?.[0])}
            />
          </label>
        </div>
      </div>

      {cameraActive && (
        <div className="mt-4 overflow-hidden rounded-xl border border-emerald-700/30 bg-slate-950 p-3">
          <div className="relative mx-auto max-w-md overflow-hidden rounded-lg">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-64 w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-emerald-400/80" />
          </div>
          <p className="mt-2 text-center text-xs text-slate-300">
            يتم المسح التلقائي للرمز أمام الكاميرا...
          </p>
          <canvas ref={canvasRef} className="hidden" />
        </div>
      )}

      {cameraError && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {cameraError}
        </div>
      )}

      <form onSubmit={handleManualSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <label htmlFor="qr-manual-input" className="sr-only">
            رقم البطاقة أو رمز QR
          </label>
          <QrCode className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="qr-manual-input"
            type="text"
            dir="ltr"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="JMC-2026-1001 أو JMC-CARD|..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-3 pr-10 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !manualCode.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Search className="h-4 w-4" />
          {loading ? 'جاري التحقق...' : 'تحقق من البطاقة'}
        </button>
        <button
          type="button"
          onClick={() => {
            setManualCode(demoCardCode);
            void onVerifyCode(demoCardCode);
          }}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          تجربة بطاقة فعالة ({demoCardCode})
        </button>
      </form>
    </div>
  );
}
