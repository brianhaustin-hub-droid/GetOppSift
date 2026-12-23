import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  VideoOff,
} from 'lucide-react';
import { Button } from '../buttons/Button';

export type DocumentSide = 'front' | 'back' | 'selfie';
export type DocumentKind = 'passport' | 'national_id' | 'drivers_license';

export interface EphemeralCapture {
  side: DocumentSide;
  objectUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  source: 'camera' | 'upload';
  capturedAt: string;
}

type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'error';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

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
  mode?: 'document' | 'selfie';
  docType: DocumentKind;
  activeSide: DocumentSide;
  stepBadge?: string;
  consentRecorded?: boolean;
  capture?: EphemeralCapture;
  onCaptureSave: (capture: EphemeralCapture) => void;
  onCaptureRemove: (side: DocumentSide) => void;
  onBack?: () => void;
  onContinue: () => void;
  continueLabel?: string;
  onRequestManualReview?: () => void;
}

export function VerificationCameraStep({
  mode = 'document',
  docType,
  activeSide,
  stepBadge,
  consentRecorded = false,
  capture,
  onCaptureSave,
  onCaptureRemove,
  onBack,
  onContinue,
  continueLabel,
  onRequestManualReview,
}: VerificationCameraStepProps) {
  const isSelfie = mode === 'selfie' || activeSide === 'selfie';
  const sideLabel = isSelfie
    ? 'selfie'
    : activeSide === 'front'
      ? 'front side'
      : 'back side';

  const frameAspectClass = isSelfie
    ? 'aspect-[4/3] max-w-md'
    : docType === 'passport'
      ? 'aspect-[1.42/1] max-w-lg'
      : 'aspect-[1.586/1] max-w-lg';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    isSelfie ? 'user' : 'environment',
  );
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [capturing, setCapturing] = useState(false);

  const stopCameraTracks = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore teardown errors.
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStatus((prev) => (prev === 'active' || prev === 'requesting' ? 'idle' : prev));
  }, []);

  useEffect(() => {
    setFacingMode(isSelfie ? 'user' : 'environment');
    stopCameraTracks();
    setCameraError(null);
  }, [activeSide, isSelfie, stopCameraTracks]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) stopCameraTracks();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopCameraTracks();
    };
  }, [stopCameraTracks]);

  const startCamera = useCallback(
    async (overrideFacing?: 'environment' | 'user', overrideDeviceId?: string) => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraStatus('unavailable');
        setCameraError('Camera access is not supported in this browser. Upload a photo instead.');
        return;
      }

      stopCameraTracks();
      setCameraStatus('requesting');
      setCameraError(null);

      try {
        const targetFacing = overrideFacing || facingMode;
        const videoConstraints: MediaTrackConstraints = overrideDeviceId
          ? { deviceId: { exact: overrideDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: targetFacing }, width: { ideal: 1280 }, height: { ideal: 720 } };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraStatus('active');

        if (navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const cams = devices.filter((d) => d.kind === 'videoinput');
          setVideoDevices(cams);
          const activeTrack = stream.getVideoTracks()[0];
          const settings = activeTrack?.getSettings?.();
          if (settings?.deviceId) setSelectedDeviceId(settings.deviceId);
        }
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStatus('denied');
          setCameraError('Camera permission denied. Allow camera access or upload an image file.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraStatus('unavailable');
          setCameraError('No camera detected on this device. Upload an image file or request manual review.');
        } else {
          setCameraStatus('error');
          setCameraError('Could not start the camera stream. Retry or upload an image file.');
        }
      }
    },
    [facingMode, stopCameraTracks],
  );

  const handleSwitchCamera = useCallback(() => {
    if (videoDevices.length > 1) {
      const idx = videoDevices.findIndex((d) => d.deviceId === selectedDeviceId);
      const next = videoDevices[(idx + 1) % videoDevices.length];
      setSelectedDeviceId(next.deviceId);
      void startCamera(undefined, next.deviceId);
    } else {
      const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
      setFacingMode(nextFacing);
      void startCamera(nextFacing);
    }
  }, [facingMode, selectedDeviceId, startCamera, videoDevices]);

  const handleTakePhoto = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    setCapturing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          setCapturing(false);
          if (!blob) {
            setCameraError('Failed to capture image frame. Please try again.');
            return;
          }
          const objectUrl = URL.createObjectURL(blob);
          stopCameraTracks();
          onCaptureSave({
            side: activeSide,
            objectUrl,
            fileName: `${activeSide}-capture.jpg`,
            mimeType: blob.type || 'image/jpeg',
            sizeBytes: blob.size,
            width: canvas.width,
            height: canvas.height,
            source: 'camera',
            capturedAt: new Date().toISOString(),
          });
        },
        'image/jpeg',
        0.92,
      );
    } catch {
      setCapturing(false);
      setCameraError('Failed to capture image frame.');
    }
  }, [activeSide, onCaptureSave, stopCameraTracks]);

  const handleFileUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setCameraError('Upload a JPEG, PNG, or WebP image file.');
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setCameraError('File exceeds 10 MB limit. Choose a smaller image.');
        return;
      }

      setCameraError(null);
      stopCameraTracks();
      const objectUrl = URL.createObjectURL(file);
      const dims = await measureImage(objectUrl);
      onCaptureSave({
        side: activeSide,
        objectUrl,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        width: dims.width,
        height: dims.height,
        source: 'upload',
        capturedAt: new Date().toISOString(),
      });
    },
    [activeSide, onCaptureSave, stopCameraTracks],
  );

  const checklist = isSelfie
    ? [
        'Face a light source',
        'Keep your full face visible',
        'Follow only active method prompts',
      ]
    : [
        'Avoid glare and reflections',
        'Keep text and photo in focus',
        'Do not crop document edges',
        'Hold your device steady',
      ];

  const badgeText =
    cameraStatus === 'active'
      ? 'CAMERA ACTIVE'
      : capture
        ? 'CAPTURED'
        : cameraStatus === 'denied'
          ? 'PERMISSION DENIED'
          : cameraStatus === 'unavailable'
            ? 'CAMERA UNAVAILABLE'
            : 'CAMERA READY';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Left: Dark Live Camera Preview Frame (matches PDF Screens 5, 6, 10) */}
      <div className="lg:col-span-8 rounded-2xl bg-[#0F1730] border border-[#192448] p-4 sm:p-5 flex flex-col justify-between gap-4 min-h-[340px] sm:min-h-[420px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wider uppercase text-white/70">
            Live camera preview
          </span>
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              cameraStatus === 'active' || capture
                ? 'bg-emerald-50 text-emerald-700'
                : cameraStatus === 'denied' || cameraStatus === 'unavailable'
                  ? 'bg-amber-50 text-amber-800'
                  : 'bg-white/15 text-white'
            }`}
          >
            {badgeText}
          </span>
        </div>

        <div className="flex-1 flex items-center justify-center py-2">
          <div
            className={`relative w-full ${frameAspectClass} rounded-2xl overflow-hidden flex items-center justify-center ${
              capture ? 'bg-[#192448]' : 'bg-[#162040]/90'
            }`}
          >
            {capture ? (
              <img
                src={capture.objectUrl}
                alt={`Captured ${sideLabel} preview`}
                className="w-full h-full object-contain"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
                />

                {/* Frame guide */}
                {isSelfie ? (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 flex items-center justify-center ${
                      cameraStatus === 'active' ? '' : ''
                    }`}
                  >
                    <div className="w-44 h-56 sm:w-52 sm:h-64 rounded-full border-2 border-[#A688FF] shadow-[0_0_0_9999px_rgba(15,23,48,0.35)]" />
                  </div>
                ) : (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-4 sm:inset-6 rounded-xl border-2 border-[#A688FF]/85 bg-[#7143EC]/10"
                  >
                    <span className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-3 border-l-3 border-white rounded-tl-lg" />
                    <span className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-3 border-r-3 border-white rounded-tr-lg" />
                    <span className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-3 border-l-3 border-white rounded-bl-lg" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-3 border-r-3 border-white rounded-br-lg" />
                  </div>
                )}

                {cameraStatus !== 'active' && (
                  <div className="relative z-10 p-6 text-center space-y-2.5 text-white max-w-xs">
                    <div className="w-11 h-11 rounded-xl bg-white/15 inline-flex items-center justify-center">
                      {cameraStatus === 'denied' || cameraStatus === 'unavailable' ? (
                        <VideoOff className="w-5 h-5 text-amber-300" />
                      ) : (
                        <Camera className="w-5 h-5 text-white" />
                      )}
                    </div>
                    <p className="font-display text-sm font-semibold">
                      {cameraStatus === 'requesting'
                        ? 'Waiting for camera permission...'
                        : cameraStatus === 'denied'
                          ? 'Camera access denied'
                          : cameraStatus === 'unavailable'
                            ? 'Camera unavailable'
                            : isSelfie
                              ? 'Enable camera for selfie'
                              : `Enable camera for ${sideLabel}`}
                    </p>
                    {cameraError && (
                      <p className="text-xs text-white/80 leading-relaxed">{cameraError}</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/70">
          <span>
            {capture
              ? `${capture.fileName} · ${capture.width}×${capture.height}px · ${formatBytes(capture.sizeBytes)}`
              : isSelfie
                ? 'Align your face inside the guide. Keep steady and use even lighting.'
                : 'Align your document inside the guide. Keep steady and use even lighting.'}
          </span>
          {cameraStatus === 'active' && !capture && (
            <button
              type="button"
              onClick={handleSwitchCamera}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-[#D9CEFF] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Switch camera
            </button>
          )}
        </div>
      </div>

      {/* Right: Guidance & Actions Card */}
      <div className="lg:col-span-4 rounded-2xl bg-white border border-[#ECECF5] p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-[#192448]">
                {isSelfie
                  ? 'Selfie capture'
                  : activeSide === 'front'
                    ? 'Front side'
                    : 'Back side'}
              </h3>
              <p className="text-xs text-[#737B91] mt-1 leading-relaxed">
                {isSelfie
                  ? 'Remove anything obscuring your face and keep your face within the guide.'
                  : activeSide === 'front'
                    ? 'Keep all corners visible. Place the document on a plain, flat surface.'
                    : 'Capture the reverse side only when required for this document type.'}
              </p>
            </div>
            {isSelfie && consentRecorded ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold whitespace-nowrap shrink-0">
                Consent recorded
              </span>
            ) : stepBadge ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F0EBFF] text-[#7143EC] text-[11px] font-semibold whitespace-nowrap shrink-0">
                {stepBadge}
              </span>
            ) : null}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#ECECF5]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#737B91]">
              {isSelfie ? 'Selfie guide' : 'Capture quality checks'}
            </p>
            <ul className="space-y-2">
              {checklist.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-xs font-medium text-[#192448]">
                  <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 inline-flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-[#F0EBFF]/60 border border-[#7143EC]/15 p-3.5 text-xs text-[#4C5570] leading-relaxed">
            {isSelfie
              ? 'Only the real status returned by the verification process is recorded. No simulated liveness check runs in the browser.'
              : 'Images remain strictly in page memory until you confirm and submit. Manual capture and file upload remain available.'}
          </div>

          {cameraError && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}
        </div>

        <div className="space-y-2.5 pt-2">
          {capture ? (
            <>
              <Button
                variant="primary"
                size="md"
                className="w-full justify-center"
                onClick={() => {
                  stopCameraTracks();
                  onContinue();
                }}
              >
                {continueLabel || 'Continue'}
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="justify-center"
                  onClick={() => {
                    onCaptureRemove(activeSide);
                    void startCamera();
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retake
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="justify-center"
                  onClick={() => onCaptureRemove(activeSide)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </Button>
              </div>
            </>
          ) : cameraStatus === 'active' ? (
            <>
              <Button
                variant="primary"
                size="md"
                loading={capturing}
                className="w-full justify-center"
                onClick={handleTakePhoto}
              >
                <Camera className="w-4 h-4" />
                Capture {sideLabel}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-center"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-4 h-4" />
                Upload image instead
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="primary"
                size="md"
                loading={cameraStatus === 'requesting'}
                className="w-full justify-center"
                onClick={() => void startCamera()}
              >
                <Camera className="w-4 h-4" />
                {cameraStatus === 'denied' || cameraStatus === 'error'
                  ? 'Retry camera'
                  : 'Enable camera'}
              </Button>
              {!isSelfie && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-center"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-4 h-4" />
                  Upload image file
                </Button>
              )}
            </>
          )}

          {onRequestManualReview && (
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center"
              onClick={() => {
                stopCameraTracks();
                onRequestManualReview();
              }}
            >
              {isSelfie ? 'Stop and use manual review' : 'Use manual review'}
            </Button>
          )}

          {onBack && (
            <button
              type="button"
              onClick={() => {
                stopCameraTracks();
                onBack();
              }}
              className="w-full text-center text-xs font-medium text-[#737B91] hover:text-[#192448] pt-1 cursor-pointer"
            >
              Back
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileUpload}
        className="sr-only"
        aria-label={`Upload ${sideLabel} image`}
      />
    </div>
  );
}
