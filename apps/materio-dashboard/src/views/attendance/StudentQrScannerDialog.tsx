'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';

import { attendanceQrOrigin } from '@/configs/attendanceQr';
import { parseScannedAttendanceQr } from '@/utils/student-qr-flow';

function cameraError(error: unknown) {
  const name = error instanceof DOMException ? error.name : '';

  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'El acceso a la cámara está denegado. Permítelo en el navegador y vuelve a abrir el lector.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No se encontró la cámara solicitada.';
  if (name === 'NotReadableError' || name === 'AbortError')
    return 'No se pudo iniciar la cámara. Comprueba si otra aplicación la está usando.';

  return 'No se pudo iniciar el lector QR. Puedes usar la cámara de tu teléfono.';
}

export function StudentQrScannerDialog({ idSession, onClose }: { idSession: number; onClose: () => void }) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [deviceId, setDeviceId] = useState('');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeDevice, setActiveDevice] = useState('');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const stopCamera = useRef<(() => void) | null>(null);
  const attachVideo = useCallback((element: HTMLVideoElement | null) => setVideo(element), []);

  useEffect(() => {
    if (!video) return;

    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const canvas = document.createElement('canvas');

    const stop = () => {
      if (stopped) return;

      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      canvas.width = 0;
      canvas.height = 0;
    };

    stopCamera.current = stop;

    const start = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError('La cámara requiere un navegador compatible y acceso por HTTPS o localhost.');

        return;
      }

      const { default: decodeQR } = await import('qr/decode.js');

      if (stopped) return;
      const context = canvas.getContext('2d', { willReadFrequently: true });

      if (!context) throw new Error('Canvas unavailable');

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
          width: { ideal: 1280 },
        },
      });

      if (stopped) {
        stream.getTracks().forEach((track) => track.stop());

        return;
      }

      video.srcObject = stream;
      await video.play();
      if (stopped) return;

      const track = stream.getVideoTracks()[0];

      setActiveDevice(track.getSettings().deviceId ?? '');
      setReady(true);

      void navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          if (!stopped) setCameras(devices.filter((device) => device.kind === 'videoinput' && device.deviceId));
        })
        .catch(() => {
          // Scanning still works when device enumeration is unavailable.
        });

      track.addEventListener(
        'ended',
        () => {
          if (stopped) return;
          stop();
          setReady(false);
          setError('La cámara dejó de estar disponible. Cierra y vuelve a abrir el lector.');
        },
        { once: true },
      );

      const configuredOrigin = attendanceQrOrigin();
      const origin = window.location.origin;

      const scan = () => {
        if (stopped) return;

        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight) {
          const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
          const width = Math.max(1, Math.round(video.videoWidth * scale));
          const height = Math.max(1, Math.round(video.videoHeight * scale));

          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }

          context.drawImage(video, 0, 0, width, height);
          let value: string | undefined;

          try {
            value = decodeQR(context.getImageData(0, 0, width, height));
          } catch {
            // Most frames do not contain a readable QR code.
          }

          if (value) {
            const parsed = parseScannedAttendanceQr(value, origin, configuredOrigin);

            if (parsed?.id === idSession) {
              stop();
              onClose();
              window.location.assign(`/attendance/qr#t=${encodeURIComponent(parsed.token)}`);

              return;
            }

            setError(
              parsed
                ? 'El código QR corresponde a otra sesión de asistencia.'
                : 'El código QR no es de asistencia UATF.',
            );
          }
        }

        timer = window.setTimeout(scan, 150);
      };

      scan();
    };

    void start().catch((failure: unknown) => {
      if (stopped) return;
      stop();
      setReady(false);
      setError(cameraError(failure));
    });

    return stop;
  }, [deviceId, idSession, video, onClose]);

  const close = () => {
    stopCamera.current?.();
    onClose();
  };

  const changeCamera = () => {
    const current = cameras.findIndex((camera) => camera.deviceId === activeDevice);
    const next = cameras[(current + 1) % cameras.length];

    stopCamera.current?.();
    setReady(false);
    setError('');
    setDeviceId(next.deviceId);
  };

  return (
    <Dialog open onClose={close} fullWidth maxWidth='sm' aria-labelledby='attendance-qr-scanner-title'>
      <DialogTitle id='attendance-qr-scanner-title'>Escanear QR</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography>
            Enfoca el código de esta sesión. También puedes escanearlo con la cámara de tu teléfono.
          </Typography>
          <Box
            component='video'
            ref={attachVideo}
            autoPlay
            muted
            playsInline
            aria-label='Vista previa de la cámara'
            sx={{
              width: '100%',
              maxHeight: '55dvh',
              aspectRatio: '4 / 3',
              objectFit: 'contain',
              bgcolor: 'common.black',
              borderRadius: 1,
            }}
          />
          {!ready && !error && <Typography role='status'>Iniciando cámara…</Typography>}
          {error && <Alert severity='warning'>{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        {ready && cameras.length > 1 && <Button onClick={changeCamera}>Cambiar cámara</Button>}
        <Button onClick={close}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}
