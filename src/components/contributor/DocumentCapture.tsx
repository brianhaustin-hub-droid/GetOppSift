import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, ImageUp, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import { Button } from '../buttons/Button';
import { useContributorSession } from '../../hooks/useContributorSession';

interface CaptureStep {
  side: 'front' | 'back' | 'passport' | 'selfie';
  label: string;
  hint: string;
  optional?: boolean;
}

function stepsForDocument(documentType: string): CaptureStep[] {
  if (documentType === 'passport') {
    return [
      {
        side: 'passport',
        label: 'Passport photo page',
        hint: 'Place the photo page inside the frame. Keep all four corners visible and avoid glare.',
      },
      {
        side: 'selfie',
        label: 'Live selfie (optional)',
        hint: 'Face the camera in good light. This photo is used only for manual review where supported.',
        optional: true,
      },
    ];
  }
  return [
    {
      side: 'front',
      label: 'Front of document',
      hint: 'Place the front side inside the frame. Keep all four corners visible and avoid glare.',
    },
    {
      side: 'back',
      label: 'Back of document',
      hint: 'Place the back side inside the frame. Keep all four corners visible and avoid glare.',
    },
    {
      side: 'selfie',
      label: 'Live selfie (optional)',
      hint: 'Face the camera in good light. This photo is used only for manual review where supported.',
      optional: true,
    },
  ];
}

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 1600;

export function DocumentCapture({
  caseId,
  documentType,
  encryptionAvailable,
  onUploaded,
}: {
  caseId: string;
  documentType: string;
  encryptionAvailable: boolean;
  onUploaded: () => Promise<void> | void;
}) {
  const { adapter } = useContributorSession();
  const steps = stepsForDocument(documentType);
  const [activeSide, setActiveSide] = useState<CaptureStep['side']>(steps[0].side);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    side: CaptureStep['side'];
    filename: string;
    contentType: string;
    base64: string;
    dataUrl: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeStep = steps.find((s) => s.side === activeSide) || steps[0];

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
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

  useEffect(() => {
    if (!steps.some((s) => s.side === activeSide)) {
      setActiveSide(steps[0].side);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentType]);

  useEffect(() => {
    setPreview(null);
    setError(null);
    setNotice(null);
    setCameraError(null);
    stopCamera();
  }, [activeSide, stopCamera]);

  async function startCamera() {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('This browser cannot open the camera. Use the photo upload option instead.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: activeSide === 'selfie' ? 'user' : { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraActive(true);
    } catch (err) {
      stopCamera();
      setCameraError(
        err instanceof Error
          ? `Unable to open the camera: ${err.message}. Use the photo upload option instead.`
          : 'Unable to open the camera. Use the photo upload option instead.',
      );
    }
  }

  function acceptImage(dataUrl: string, contentType: string, side: CaptureStep['side']) {
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    if (!base64) {
      setError('The image could not be read. Try again.');
      return;
    }
    const approxBytes = Math.round((base64.length * 3) / 4);
    if (approxBytes > MAX_BYTES) {
      setError('The photo is larger than 5 MB. Retake the photo closer or with lower resolution.');
      return;
    }
    setError(null);
    setNotice(null);
    setPreview({
      side,
      filename: `${side}-${Date.now()}.${contentType === 'image/png' ? 'png' : 'jpg'}`,
      contentType,
      base64,
      dataUrl,
    });
  }

  function captureFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError('The camera has no frame yet. Wait a moment and try again.');
      return;
    }
    const scale = Math.min(1, MAX_DIMENSION / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('The browser cannot process the camera image.');
      return;
    }
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    acceptImage(dataUrl, 'image/jpeg', activeSide);
  }

  async function handleFile(file: File | null) {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Use a JPEG or PNG photo.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('The photo is larger than 5 MB. Choose a smaller photo.');
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('file_read_failed'));
      reader.readAsDataURL(file);
    }).catch(() => '');
    if (!dataUrl) {
      setError('The photo could not be read. Try again.');
      return;
    }
    stopCamera();
    acceptImage(dataUrl, file.type, activeSide);
  }

  async function handleUpload() {
    if (!preview) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    const res = await adapter.verification.uploadIdentityEvidence(
      caseId,
      preview.side,
      preview.filename,
      preview.contentType,
      preview.base64,
    );
    setUploading(false);
    if (!res.ok) {
      setError(res.error?.message || 'Secure evidence upload failed.');
      return;
    }
    setPreview(null);
    setNotice('Photo uploaded to encrypted private storage. It is linked to your case for review.');
    await onUploaded();
  }

  if (!encryptionAvailable) {
    return (
      <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 text-xs text-[#4C5570] flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-[#192448]">Secure evidence upload is disabled</p>
          <p>
            Identity evidence encryption is not configured for this environment. Secure photo upload stays
            disabled until encryption configuration is available. You can still enter document details
            manually for review.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="document-capture">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="tablist" aria-label="Document photo steps">
        {steps.map((step) => {
          const selected = step.side === activeStep.side;
          return (
            <button
              key={step.side}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveSide(step.side)}
              className={`rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                selected
                  ? 'bg-[#F0EBFF]/60 border-[#7143EC]/40 text-[#192448] font-semibold'
                  : 'bg-[#F8F8FF] border-[#ECECF5] text-[#737B91] hover:border-[#3B63F5]/40'
              }`}
            >
              {step.label}
            </button>
          );
        })}
      </div>

      <div className="rounded-xl bg-[#F8F8FF] border border-[#ECECF5] p-4 space-y-3">
        <p className="text-xs text-[#737B91] leading-relaxed">{activeStep.hint}</p>

        {!preview && (
          <div className="space-y-3">
            {cameraActive ? (
              <div className="space-y-3">
                <div className="rounded-xl overflow-hidden bg-black border border-[#ECECF5]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full max-h-[360px] object-contain"
                    aria-label="Camera preview"
                  />
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Button type="button" variant="primary" size="sm" onClick={captureFrame}>
                    <Camera className="w-4 h-4" />
                    Take Photo
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={stopCamera}>
                    Close Camera
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                <Button type="button" variant="primary" size="sm" onClick={startCamera}>
                  <Camera className="w-4 h-4" />
                  {activeSide === 'selfie' ? 'Open Selfie Camera' : 'Open Document Camera'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImageUp className="w-4 h-4" />
                  Upload a Photo Instead
                </Button>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              capture={activeSide === 'selfie' ? 'user' : 'environment'}
              className="hidden"
              aria-label={`Upload ${activeStep.label}`}
              onChange={(e) => {
                void handleFile(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />
            {cameraError && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}
          </div>
        )}

        {preview && (
          <div className="space-y-3">
            <div className="rounded-xl overflow-hidden bg-white border border-[#ECECF5]">
              <img
                src={preview.dataUrl}
                alt={`Preview of ${activeStep.label}`}
                className="w-full max-h-[320px] object-contain"
              />
            </div>
            <p className="text-xs text-[#737B91]">
              {activeStep.label} ready to upload. This preview stays in page memory only and is cleared
              after upload or when you leave this page.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button type="button" variant="primary" size="sm" disabled={uploading} onClick={handleUpload}>
                <Upload className="w-4 h-4" />
                {uploading ? 'Uploading...' : 'Upload Securely'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={uploading}
                onClick={() => setPreview(null)}
              >
                <RefreshCw className="w-4 h-4" />
                Retake / Choose Another
              </Button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}
      </div>
    </div>
  );
}
