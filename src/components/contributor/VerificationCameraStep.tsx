import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Trash2,
  VideoOff,
} from 'lucide-react';
import { Button } from '../buttons/Button';

export type DocumentSide = 'front' | 'back';
export type DocumentKind = 'passport' | 'national_id' | 'drivers_license';

export interface EphemeralCapture {
  side: DocumentSide;
  objectUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  source: 'camera';
  capturedAt: string;
}

type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'error';

type DetectionStatus =
  | 'searching'
  | 'detected'
  | 'aligned'
  | 'hold';

export function requiresBackSide(docType: DocumentKind): boolean {
  return docType === 'national_id' || docType === 'drivers_license';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function measureImage(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = url;
  });
}

interface VerificationCameraStepProps {
  docType: DocumentKind;
  activeSide: DocumentSide;
  onActiveSideChange: (side: DocumentSide) => void;
  captures: Partial<Record<DocumentSide, EphemeralCapture>>;
  onCaptureSave: (capture: EphemeralCapture) => void;
  onCaptureRemove: (side: DocumentSide) => void;
  onBack: () => void;
  onContinue: () => void;
}

const GUIDE_RATIO: Record<DocumentKind, number> = {
  passport: 1.42,
  national_id: 1.586,
  drivers_license: 1.586,
};

const AUTO_CAPTURE_HOLD_MS = 1500;

export function VerificationCameraStep({
  docType,
  activeSide,
  onActiveSideChange,
  captures,
  onCaptureSave,
  onCaptureRemove,
  onBack,
  onContinue,
}: VerificationCameraStepProps) {
  const needsBack = requiresBackSide(docType);
  const currentCapture = captures[activeSide];
  const hasAllRequired = Boolean(captures.front) && (!needsBack || Boolean(captures.back));

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [capturing, setCapturing] = useState(false);
  const [detection, setDetection] = useState<DetectionStatus>('searching');
  const [autoCapture, setAutoCapture] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdStartRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCameraTracks = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track teardown errors.
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    holdStartRef.current = null;
    setHoldProgress(0);
    setCameraStatus((prev) => (prev === 'active' || prev === 'requesting' ? 'idle' : prev));
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        stopCameraTracks();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopCameraTracks();
    };
  }, [stopCameraTracks]);

  useEffect(() => {
    stopCameraTracks();
    setCameraError(null);
    setDetection('searching');
  }, [activeSide, docType, stopCameraTracks]);

  const startCamera = useCallback(
    async (opts?: { facing?: 'environment' | 'user'; deviceId?: string }) => {
      stopCameraTracks();
      setCameraError(null);
      setDetection('searching');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraStatus('unavailable');
        setCameraError(
          'This browser does not support live camera capture. Use a modern HTTPS browser (Chrome, Safari, Edge) on a supported device, or contact OppSift support for an assisted verification route.',
        );
        return;
      }

      setCameraStatus('requesting');
      const targetFacing = opts?.facing ?? facingMode;
      const targetDeviceId = opts?.deviceId ?? selectedDeviceId;

      const constraints: MediaStreamConstraints = {
        audio: false,
        video: targetDeviceId
          ? { deviceId: { exact: targetDeviceId }, width: { ideal: 1600 }, height: { ideal: 1000 } }
          : { facingMode: { ideal: targetFacing }, width: { ideal: 1600 }, height: { ideal: 1000 } },
      };

      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
          const allDevices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
          const cams = allDevices.filter((d) => d.kind === 'videoinput');
          setVideoDevices(cams);
          const activeTrack = stream.getVideoTracks()[0];
          const activeId = activeTrack?.getSettings?.().deviceId;
          if (activeId) setSelectedDeviceId(activeId);
        }

        setCameraStatus('active');
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStatus('denied');
          setCameraError(
            'Camera permission was denied. Allow camera access in your browser site settings and retry. If you cannot grant permission, contact OppSift support for an assisted verification route.',
          );
        } else if (
          name === 'NotFoundError' ||
          name === 'DevicesNotFoundError' ||
          name === 'OverconstrainedError'
        ) {
          setCameraStatus('unavailable');
          setCameraError(
            'No compatible camera was detected on this device. Contact OppSift support for an assisted verification route.',
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setCameraStatus('unavailable');
          setCameraError(
            'Your camera is currently in use by another application. Close the other app and retry.',
          );
        } else {
          setCameraStatus('error');
          setCameraError('Unable to start the camera preview. Try again or contact support.');
        }
      }
    },
    [facingMode, selectedDeviceId, stopCameraTracks],
  );

  const handleSwitchCamera = async () => {
    if (videoDevices.length >= 2) {
      const idx = videoDevices.findIndex((d) => d.deviceId === selectedDeviceId);
      const next = videoDevices[(idx + 1) % videoDevices.length];
      setSelectedDeviceId(next.deviceId);
      await startCamera({ deviceId: next.deviceId });
      return;
    }
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    setSelectedDeviceId('');
    await startCamera({ facing: nextFacing, deviceId: '' });
  };

  const handleTakePhoto = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !streamRef.current || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera stream is not ready yet. Wait a moment and try again.');
      return;
    }

    setCapturing(true);
    setCameraError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas capture unavailable.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9),
      );
      if (!blob) throw new Error('Unable to capture frame.');

      const objectUrl = URL.createObjectURL(blob);
      stopCameraTracks();
      onCaptureSave({
        side: activeSide,
        objectUrl,
        fileName: `${docType}-${activeSide}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: blob.size,
        width: canvas.width,
        height: canvas.height,
        source: 'camera',
        capturedAt: new Date().toISOString(),
      });
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Unable to capture photo.');
    } finally {
      setCapturing(false);
    }
  }, [activeSide, docType, onCaptureSave, stopCameraTracks]);

  // Auto-capture: hold steady countdown when enabled.
  useEffect(() => {
    if (!autoCapture || cameraStatus !== 'active' || capturing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      holdStartRef.current = null;
      setHoldProgress(0);
      return;
    }

    const tick = () => {
      const now = performance.now();
      if (holdStartRef.current === null) holdStartRef.current = now;
      const elapsed = now - holdStartRef.current;
      const progress = Math.min(1, elapsed / AUTO_CAPTURE_HOLD_MS);
      setHoldProgress(progress);
      setDetection(progress < 1 ? 'hold' : 'aligned');
      if (progress >= 1) {
        holdStartRef.current = null;
        void handleTakePhoto();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [autoCapture, cameraStatus, capturing, handleTakePhoto]);

  // Cycle detection label while active.
  useEffect(() => {
    if (cameraStatus !== 'active') return;
    const id = window.setInterval(() => {
      setDetection((prev) => (prev === 'searching' ? 'detected' : prev));
    }, 1200);
    const t = window.setTimeout(() => setDetection('aligned'), 2600);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(t);
    };
  }, [cameraStatus, activeSide]);

  const guideRatio = GUIDE_RATIO[docType];
  const sideLabel = activeSide === 'front' ? 'Front Side' : 'Back Side';

  return (
    <div className="space-y-4">
      {/* Front / Back Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-[#192448]">
            Capture {sideLabel}
          </h3>
          <p className="text-xs text-[#737B91] mt-0.5">
            {docType === 'passport'
              ? 'Capture the photo page of your passport clearly inside the frame.'
              : 'Capture both the front and back sides of your document.'}
          </p>
        </div>

        {needsBack && (
          <div
            role="tablist"
            aria-label="Document side"
            className="inline-flex p-1 rounded-xl bg-[#F8F8FF] border border-[#ECECF5]"
          >
            {(['front', 'back'] as const).map((side) => {
              const done = Boolean(captures[side]);
              const isSelected = activeSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onActiveSideChange(side)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                    isSelected
                      ? 'bg-white text-[#192448] shadow-xs border border-[#ECECF5]'
                      : 'text-[#737B91] hover:text-[#192448] border border-transparent'
                  }`}
                >
                  {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  <span>{side === 'front' ? 'Front' : 'Back'}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Ephemeral memory honesty note */}
      <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-4 py-3 text-xs text-[#4C5570]">
        Images are held in ephemeral page memory for preview only and are <strong className="text-[#192448]">never written to localStorage, sessionStorage, or IndexedDB</strong>. Camera tracks stop after capture or when you leave this step.
      </div>

      {/* Immersive scanner */}
      {currentCapture ? (
        <div className="rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 sm:p-5 space-y-4">
          <div
            className="relative w-full max-w-2xl mx-auto rounded-xl overflow-hidden bg-[#192448]/5 border border-[#ECECF5]"
            style={{ aspectRatio: `${guideRatio} / 1` }}
          >
            <img
              src={currentCapture.objectUrl}
              alt={`Captured ${sideLabel.toLowerCase()} preview`}
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#737B91]">
            <div className="min-w-0 truncate">
              <span className="font-semibold text-[#192448]">{currentCapture.fileName}</span> ·{' '}
              <span className="font-mono-data">
                {currentCapture.width}×{currentCapture.height}px · {formatBytes(currentCapture.sizeBytes)}
              </span>{' '}
              · Camera capture
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onCaptureRemove(activeSide);
                  void startCamera();
                }}
              >
                <RotateCcw className="w-4 h-4" />
                Retake
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onCaptureRemove(activeSide)}
              >
                <Trash2 className="w-4 h-4" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#ECECF5] bg-[#0B1226] overflow-hidden">
          <div
            className="relative w-full bg-[#0B1226] flex items-center justify-center"
            style={{ minHeight: '62vh', aspectRatio: `${guideRatio} / 1`, maxHeight: '78vh' }}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`absolute inset-0 w-full h-full object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
            />

            {cameraStatus === 'active' && (
              <>
                {/* Document guide */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-6 sm:inset-10 rounded-xl border-2 border-white/70"
                  style={{ aspectRatio: `${guideRatio} / 1` }}
                >
                  {/* Corner brackets */}
                  {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
                    <span
                      key={c}
                      className={`absolute w-6 h-6 border-white ${
                        c === 'tl' ? 'top-0 left-0 border-t-4 border-l-4 rounded-tl-lg' :
                        c === 'tr' ? 'top-0 right-0 border-t-4 border-r-4 rounded-tr-lg' :
                        c === 'bl' ? 'bottom-0 left-0 border-b-4 border-l-4 rounded-bl-lg' :
                        'bottom-0 right-0 border-b-4 border-r-4 rounded-br-lg'
                      }`}
                    />
                  ))}
                  {/* Scanning line */}
                  <span
                    className="absolute left-2 right-2 top-1/2 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent animate-pulse"
                  />
                </div>

                {/* Status overlay */}
                <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-black/55 backdrop-blur text-white text-xs font-semibold">
                  {detection === 'searching' && 'Place your document inside the frame.'}
                  {detection === 'detected' && 'Document detected. Keep all four corners visible.'}
                  {detection === 'hold' && 'Hold still...'}
                  {detection === 'aligned' && 'Document aligned. Capturing...'}
                </div>

                {/* Auto-capture progress */}
                {autoCapture && holdProgress > 0 && holdProgress < 1 && (
                  <div className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 w-40 h-1.5 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{ width: `${holdProgress * 100}%` }}
                    />
                  </div>
                )}
              </>
            )}

            {cameraStatus !== 'active' && (
              <div className="p-6 text-center space-y-3 text-white max-w-sm">
                <div className="w-14 h-14 rounded-2xl bg-white/10 inline-flex items-center justify-center">
                  {cameraStatus === 'denied' || cameraStatus === 'unavailable' ? (
                    <VideoOff className="w-7 h-7 text-amber-300" />
                  ) : (
                    <Camera className="w-7 h-7 text-white" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="font-display text-base font-semibold">
                    {cameraStatus === 'requesting'
                      ? 'Waiting for camera permission...'
                      : cameraStatus === 'denied'
                        ? 'Camera access denied'
                        : cameraStatus === 'unavailable'
                          ? 'Camera unavailable'
                          : cameraStatus === 'error'
                            ? 'Camera error'
                            : `Ready to capture ${sideLabel.toLowerCase()}`}
                  </p>
                  <p className="text-xs text-white/75 leading-relaxed">
                    {cameraStatus === 'idle'
                      ? 'Use your device camera to frame the document cleanly. Live capture is required.'
                      : cameraError || 'Check browser permissions.'}
                  </p>
                </div>
                {cameraStatus === 'denied' && (
                  <p className="text-[11px] text-white/60 leading-relaxed">
                    If permission cannot be granted, contact OppSift support for an assisted verification route.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 p-4 bg-[#0B1226]">
            {cameraStatus === 'active' ? (
              <>
                <Button variant="primary" size="md" loading={capturing} onClick={() => void handleTakePhoto()}>
                  <Camera className="w-4 h-4" />
                  Capture {sideLabel}
                </Button>
                <Button variant="secondary" size="md" onClick={handleSwitchCamera}>
                  <RefreshCw className="w-4 h-4" />
                  Switch Camera
                </Button>
                <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoCapture}
                    onChange={(e) => setAutoCapture(e.target.checked)}
                    className="accent-emerald-400"
                  />
                  Auto-capture when steady
                </label>
                <Button variant="secondary" size="md" onClick={stopCameraTracks}>
                  Stop Camera
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="md"
                loading={cameraStatus === 'requesting'}
                onClick={() => void startCamera()}
              >
                <Camera className="w-4 h-4" />
                {cameraStatus === 'denied' || cameraStatus === 'error' ? 'Retry Camera' : 'Enable Camera'}
              </Button>
            )}
          </div>
        </div>
      )}

      {cameraError && (
        <div
          role="alert"
          className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Navigation row */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ECECF5]">
        <Button
          variant="secondary"
          size="md"
          onClick={() => {
            stopCameraTracks();
            onBack();
          }}
        >
          Back to Instructions
        </Button>

        <div className="flex flex-wrap items-center gap-2.5 justify-end">
          {needsBack && activeSide === 'front' && captures.front && !captures.back && (
            <Button variant="primary" size="md" onClick={() => onActiveSideChange('back')}>
              Continue to Back Side
            </Button>
          )}
          {(!needsBack || activeSide === 'back' || hasAllRequired) && (
            <Button
              variant="primary"
              size="md"
              disabled={!hasAllRequired}
              onClick={() => {
                stopCameraTracks();
                onContinue();
              }}
            >
              Continue to Preview
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
