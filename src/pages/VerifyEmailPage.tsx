import React, { useState } from 'react';
import { CheckCircle2, MailCheck, RefreshCw } from 'lucide-react';
import { AuthCardLayout } from '../components/auth/AuthCardLayout';
import { Button, LinkButton } from '../components/buttons/Button';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

export function VerifyEmailPage() {
  const { user, resendVerification, refreshVerification, logout } = useAuth();
  const { pushToast } = useToast();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleResend = async () => {
    setSending(true);
    try {
      await resendVerification();
      pushToast({
        tone: 'success',
        title: 'Verification email sent',
        description: 'Check your inbox and spam folder.',
      });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: 'Unable to send email',
        description: error instanceof Error ? error.message : 'Try again shortly.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    try {
      const verified = await refreshVerification();
      if (verified) {
        pushToast({
          tone: 'success',
          title: 'Email verified',
          description: 'Your account has passed email verification.',
        });
      } else {
        pushToast({
          tone: 'info',
          title: 'Still pending verification',
          description: 'Open the link in your verification email, then check again.',
        });
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <AuthCardLayout
      eyebrow="Email Verification"
      title="Verify your email address"
      subtitle="OppSift requires verified email ownership before unlocking contributor or organization workspace features."
    >
      {!user ? (
        <div className="space-y-4 text-center">
          <p className="text-sm text-[#737B91]">
            Sign in with your registered email address to view or resend your
            verification status.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <LinkButton to="/login" variant="primary" className="flex-1">
              Log In
            </LinkButton>
            <LinkButton to="/register" variant="secondary" className="flex-1">
              Create Account
            </LinkButton>
          </div>
        </div>
      ) : user.emailVerified ? (
        <div className="text-center space-y-4 py-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <p className="text-sm text-[#737B91]">
            <strong className="text-[#18213F]">{user.email}</strong> is verified and
            ready for Part 2 workspace onboarding.
          </p>
          <LinkButton to="/opportunities" variant="primary" className="w-full">
            Explore Opportunities Directory
          </LinkButton>
        </div>
      ) : (
        <div className="space-y-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#F0EBFF] text-[#4055F5] inline-flex items-center justify-center">
            <MailCheck className="w-6 h-6" />
          </div>
          <p className="text-sm text-[#737B91] leading-relaxed">
            A verification link was sent to{' '}
            <strong className="text-[#18213F]">{user.email}</strong>. Confirm your
            email before proceeding.
          </p>

          <div className="space-y-2.5">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={checking}
              onClick={handleRefresh}
            >
              <RefreshCw className="w-4 h-4" />
              I&apos;ve Verified My Email
            </Button>
            <Button
              variant="secondary"
              size="md"
              className="w-full"
              loading={sending}
              onClick={handleResend}
            >
              Resend Verification Email
            </Button>
            <Button variant="ghost" size="sm" className="w-full" onClick={logout}>
              Sign Out
            </Button>
          </div>
        </div>
      )}
    </AuthCardLayout>
  );
}
