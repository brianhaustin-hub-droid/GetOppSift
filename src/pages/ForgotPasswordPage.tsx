import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCardLayout } from '../components/auth/AuthCardLayout';
import { Button, LinkButton } from '../components/buttons/Button';
import { PasswordField, TextField } from '../components/forms/FormField';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { isValidEmail, validatePasswordStrength } from '../lib/security';
import { getSupabaseClient } from '../lib/supabaseClient';
import { OppSiftAuthError, logoutAccount, updatePassword } from '../services/authService';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { requestPasswordReset } = useAuth();
  const { pushToast } = useToast();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Password recovery: the email link returns here with a recovery session.
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updating, setUpdating] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    if ((window.location.hash || '').includes('type=recovery')) {
      setRecoveryMode(true);
    }
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      const msg =
        err instanceof OppSiftAuthError || err instanceof Error
          ? err.message
          : 'Unable to send password reset email.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      setResetError(strength.issues.join(' '));
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match.');
      return;
    }
    setUpdating(true);
    try {
      await updatePassword(newPassword);
      await logoutAccount();
      pushToast({
        tone: 'success',
        title: 'Password updated',
        description: 'Sign in with your new password.',
      });
      window.history.replaceState(null, '', '/forgot-password');
      navigate('/login');
    } catch (err) {
      setResetError(
        err instanceof OppSiftAuthError || err instanceof Error
          ? err.message
          : 'Unable to update password.',
      );
    } finally {
      setUpdating(false);
    }
  };

  if (recoveryMode) {
    return (
      <AuthCardLayout
        eyebrow="Password Recovery"
        title="Set a new password"
        subtitle="Choose a new password for your OppSift account."
      >
        <form onSubmit={handleUpdatePassword} className="space-y-4" noValidate>
          {resetError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700"
            >
              {resetError}
            </div>
          )}

          <PasswordField
            label="New Password"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="Minimum 8 characters, including at least one letter and one number."
          />

          <PasswordField
            label="Confirm New Password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <Button type="submit" variant="primary" size="lg" loading={updating} className="w-full">
            Update Password
          </Button>
        </form>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout
      eyebrow="Password Recovery"
      title="Reset your password"
      subtitle="Enter the email address associated with your OppSift account and we will send password reset instructions."
    >
      {sent ? (
        <div className="text-center space-y-4 py-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <p className="text-sm text-[#737B91] leading-relaxed">
            If an email/password account exists for <strong className="text-[#18213F]">{email}</strong>, a
            password reset link has been sent.
          </p>
          <LinkButton to="/login" variant="primary" className="w-full">
            Return to Log In
          </LinkButton>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          <TextField
            label="Email Address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />

          <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
            Send Password Reset Link
          </Button>

          <p className="text-center text-sm text-[#737B91] pt-1">
            Remembered your password?{' '}
            <Link to="/login" className="font-semibold text-[#4055F5] hover:underline">
              Back to Log In
            </Link>
          </p>
        </form>
      )}
    </AuthCardLayout>
  );
}
