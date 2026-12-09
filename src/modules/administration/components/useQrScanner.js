// Lector QR con la cámara trasera (BarcodeDetector) y extracción de RUT o código de credencial.
import { onBeforeUnmount, ref } from 'vue';

export function extractIdentifier(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return '';
  const tocal = txt.match(/TOCAL-[A-Z]?-?\d+/i);
  if (tocal) return tocal[0].toUpperCase();
  // QR de la cédula chilena: URL del Registro Civil con ?RUN=12345678-5
  const run = txt.match(/[?&]RUN=([0-9]{7,8}-?[0-9kK])/i);
  if (run) return run[1].toUpperCase();
  const rut = txt.match(/\b(\d{1,2}\.?\d{3}\.?\d{3}-?[\dkK])\b/);
  if (rut) return rut[1].toUpperCase();
  return txt;
}

export function useQrScanner(onRead) {
  const video = ref(null);
  const active = ref(false);
  const error = ref('');
  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  let stream = null;

  function stop() {
    active.value = false;
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
  }

  async function start() {
    error.value = '';
    if (!navigator?.mediaDevices?.getUserMedia) {
      error.value = 'Este navegador no permite usar la cámara. Pega el contenido del QR en el campo.';
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      active.value = true;
      requestAnimationFrame(() => {
        if (!video.value || !stream) return;
        video.value.srcObject = stream;
        video.value.play().catch(() => {});
      });
      if (!supported) return;
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const loop = async () => {
        if (!active.value || !video.value) return;
        try {
          const codes = await detector.detect(video.value);
          if (codes?.[0]?.rawValue) {
            stop();
            onRead(extractIdentifier(codes[0].rawValue));
            return;
          }
        } catch { /* se sigue intentando en el próximo cuadro */ }
        if (active.value) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    } catch {
      error.value = 'No se pudo abrir la cámara. Pega el contenido del QR en el campo.';
    }
  }

  onBeforeUnmount(stop);
  return { video, active, error, supported, start, stop };
}
