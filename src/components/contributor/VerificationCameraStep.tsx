import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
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
  docType: DocumentKind;
  activeSide: DocumentSide;
  onActiveSideChange: (side: DocumentSide) => void;
  captures: Partial<Record<DocumentSide, EphemeralCapture>>;
  onCaptureSave: (capture: EphemeralCapture) => void;
  onCaptureRemove: (side: DocumentSide) => void;
  onBack: () => void;
  onContinue: () => void;
}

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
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
          // Ignore track teardown errors.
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
    // Switching sides shuts down the live feed cleanly until requested again.
    stopCameraTracks();
    setCameraError(null);
  }, [activeSide, docType, stopCameraTracks]);

  const startCamera = useCallback(
    async (opts?: { facing?: 'environment' | 'user'; deviceId?: string }) => {
      stopCameraTracks();
      setCameraError(null);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraStatus('unavailable');
        setCameraError(
          'Your browser does not support camera capture in this context. Use the file-upload option instead.',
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
            'Camera permission was denied. Allow camera access in your browser site settings and retry, or upload a photo from your device.',
          );
        } else if (
          name === 'NotFoundError' ||
          name === 'DevicesNotFoundError' ||
          name === 'OverconstrainedError'
        ) {
          setCameraStatus('unavailable');
          setCameraError(
            'No compatible camera was detected on this device. Upload a clear image of your document instead.',
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setCameraStatus('unavailable');
          setCameraError(
            'Your camera is currently in use by another application. Close the other app or upload an image file.',
          );
        } else {
          setCameraStatus('error');
          setCameraError(
            'Unable to start the camera preview. You can try again or upload a document image directly.',
          );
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

  const handleTakePhoto = async () => {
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
      if (!ctx) {
        throw new Error('Canvas capture unavailable.');
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9),
      );
      if (!blob) {
        throw new Error('Unable to capture frame.');
      }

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
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCameraError(null);
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setCameraError('Unsupported file format. Please choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setCameraError('Image exceeds the 10 MB limit. Please upload a smaller clear photo.');
      return;
    }

    stopCameraTracks();
    const objectUrl = URL.createObjectURL(file);
    const dims = await measureImage(objectUrl);
    if (dims.width === 0 || dims.height === 0) {
      URL.revokeObjectURL(objectUrl);
      setCameraError('This image could not be decoded. Please select another JPEG, PNG, or WebP file.');
      return;
    }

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
  };

  const frameAspectClass = docType === 'passport' ? 'aspect-[1.42/1]' : 'aspect-[1.586/1]';
  const sideLabel = activeSide === 'front' ? 'Front Side' : 'Back Side';

  return (
    <div className="space-y-5">
      {/* Front / Back Selector when back side is required */}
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

      {/* Zero browser storage honesty note */}
      <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] px-4 py-3 text-xs text-[#4C5570]">
        Captured or uploaded images remain strictly in ephemeral page memory for preview only and are <strong className="text-[#192448]">never written to localStorage, sessionStorage, or IndexedDB</strong>. Camera tracks stop immediately after capture or when you leave this step.
      </div>

      {/* Viewport */}
      {currentCapture ? (
        <div className="rounded-2xl border border-[#ECECF5] bg-[#F8F8FF] p-4 sm:p-5 space-y-4">
          <div className={`relative w-full max-w-xl mx-auto ${frameAspectClass} rounded-xl overflow-hidden bg-[#192448]/5 border border-[#ECECF5]`}>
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
              · {currentCapture.source === 'camera' ? 'Camera capture' : 'File upload'}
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
        <div className="rounded-2xl border border-[#ECECF5] bg-[#192448] p-3 sm:p-5 space-y-4">
          <div className={`relative w-full max-w-xl mx-auto ${frameAspectClass} rounded-xl overflow-hidden bg-[#0F1730] flex items-center justify-center`}>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
            />

            {cameraStatus === 'active' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 sm:inset-6 rounded-xl border-2 border-dashed border-white/80"
              />
            )}

            {cameraStatus !== 'active' && (
              <div className="p-6 text-center space-y-3 text-white max-w-sm">
                <div className="w-12 h-12 rounded-2xl bg-white/10 inline-flex items-center justify-center">
                  {cameraStatus === 'denied' || cameraStatus === 'unavailable' ? (
                    <VideoOff className="w-6 h-6 text-amber-300" />
                  ) : (
                    <Camera className="w-6 h-6 text-white" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="font-display text-sm sm:text-base font-semibold">
                    {cameraStatus === 'requesting'
                      ? 'Waiting for camera permission...'
                      : cameraStatus === 'denied'
                        ? 'Camera access denied'
                        : cameraStatus === 'unavailable'
                          ? 'Camera unavailable'
                          : `Ready to capture ${sideLabel.toLowerCase()}`}
                  </p>
                  <p className="text-xs text-white/75 leading-relaxed">
                    {cameraStatus === 'idle'
                      ? 'Use your device camera to frame the document cleanly, or upload a JPEG, PNG, or WebP photo.'
                      : cameraError || 'Check browser permissions or switch to file upload below.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {cameraStatus === 'active' ? (
              <>
                <Button
                  variant="primary"
                  size="md"
                  loading={capturing}
                  onClick={handleTakePhoto}
                >
                  <Camera className="w-4 h-4" />
                  Capture {sideLabel}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={handleSwitchCamera}
                >
                  <RefreshCw className="w-4 h-4" />
                  Switch Camera
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={stopCameraTracks}
                >
                  Stop Camera
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="primary"
                  size="md"
                  loading={cameraStatus === 'requesting'}
                  onClick={() => void startCamera()}
                >
                  <Camera className="w-4 h-4" />
                  {cameraStatus === 'denied' || cameraStatus === 'error'
                    ? 'Retry Camera'
                    : 'Enable Camera'}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-4 h-4" />
                  Upload Image File
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileUpload}
        className="sr-only"
        aria-label={`Upload ${sideLabel.toLowerCase()} image`}
      />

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
            <Button
              variant="primary"
              size="md"
              onClick={() => onActiveSideChange('back')}
            >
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
