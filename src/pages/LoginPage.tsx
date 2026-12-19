import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthCardLayout } from '../components/auth/AuthCardLayout';
import { GoogleAuthButton } from '../components/auth/GoogleAuthButton';
import { Button } from '../components/buttons/Button';
import { CheckboxField, PasswordField, TextField } from '../components/forms/FormField';
import { useAuth } from '../hooks/useAuth';
import { usePlatformSession } from '../hooks/usePlatformSession';
import { useToast } from '../hooks/useToast';
import { isValidEmail } from '../lib/security';
import { OppSiftAuthError } from '../services/authService';
import { PlatformAccountRole } from '../types/platformExtended';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect') || '/contributor/dashboard';
  const { signInGoogle, signInEmail } = useAuth();
  const { canUseDevPreview, enterPreviewAs } = usePlatformSession();
  const { pushToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);
  const [previewLoadingRole, setPreviewLoadingRole] = useState<PlatformAccountRole | null>(null);

  const handleSuccessRedirect = (emailVerified: boolean) => {
    if (!emailVerified) {
      navigate('/verify-email');
    } else {
      navigate(redirectTarget.startsWith('/') ? redirectTarget : '/platform');
    }
  };

  const handleGoogleLogin = async () => {
    setFormError(null);
    setSubmittingGoogle(true);
    try {
      const profile = await signInGoogle();
      pushToast({ tone: 'success', title: 'Signed in with Google' });
      handleSuccessRedirect(profile.emailVerified);
    } catch (error) {
      const message =
        error instanceof OppSiftAuthError || error instanceof Error
          ? error.message
          : 'Unable to sign in with Google.';
      setFormError(message);
    } finally {
      setSubmittingGoogle(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const nextErrors: Record<string, string> = {};
    if (!isValidEmail(email)) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your password.';
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmittingEmail(true);
    try {
      const profile = await signInEmail(email, password, rememberMe);
      pushToast({ tone: 'success', title: 'Signed in successfully' });
      handleSuccessRedirect(profile.emailVerified);
    } catch (error) {
      const message =
        error instanceof OppSiftAuthError || error instanceof Error
          ? error.message
          : 'Unable to log in.';
      setFormError(message);
    } finally {
      setSubmittingEmail(false);
    }
  };

  return (
    <AuthCardLayout
      eyebrow="OppSift Account Access"
      title="Log in to OppSift"
      subtitle="Sign in with your Google account or verified email and password."
    >
      <GoogleAuthButton
        label="Continue with Google"
        onClick={handleGoogleLogin}
        loading={submittingGoogle}
      />

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-[#ECECF5]" />
        <span className="shrink-0 mx-3 text-xs text-[#737B91]">or with email</span>
        <div className="flex-grow border-t border-[#ECECF5]" />
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700 leading-relaxed"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleEmailLogin} className="space-y-4" noValidate>
        <TextField
          label="Email Address"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          placeholder="you@example.com"
        />

        <PasswordField
          label="Password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          placeholder="Enter your password"
        />

        <div className="flex items-center justify-between gap-4">
          <CheckboxField
            label="Remember me on this device"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />
          <Link
            to="/forgot-password"
            className="text-xs font-medium text-[#4055F5] hover:underline whitespace-nowrap"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submittingEmail}
          className="w-full"
        >
          Log In
        </Button>
      </form>

      <div className="pt-2 text-center text-sm text-[#737B91]">
        New to OppSift?{' '}
        <Link to="/register" className="font-semibold text-[#4055F5] hover:underline">
          Get Started
        </Link>
      </div>

      {import.meta.env.DEV && canUseDevPreview && (
        <div className="pt-4 border-t border-[#ECECF5] space-y-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#7143EC]">
              Preview Workspaces (Development Mode)
            </p>
            <p className="text-xs text-[#737B91] leading-relaxed">
              Enter an in-memory workspace session backed by the local Express preview API. Disabled in production builds.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {(
              [
                ['contributor', 'Enter Contributor Preview', '/contributor/dashboard'],
                ['company', 'Enter Company Preview', '/company/dashboard'],
                ['admin', 'Enter Administrator Preview', '/admin/dashboard'],
              ] as const
            ).map(([role, label, destination]) => (
              <Button
                key={role}
                variant="outline"
                size="md"
                loading={previewLoadingRole === role}
                className="w-full"
                onClick={async () => {
                  setPreviewLoadingRole(role);
                  const account = await enterPreviewAs(role);
                  setPreviewLoadingRole(null);
                  if (account) {
                    pushToast({
                      tone: 'info',
                      title: `Entered ${role} preview`,
                      description: `Signed in as ${account.displayName}.`,
                    });
                    const previewDestination =
                      searchParams.get('redirect') || destination;
                    navigate(
                      previewDestination.startsWith('/')
                        ? previewDestination
                        : destination,
                    );
                  } else {
                    setFormError('Unable to initialize development preview session.');
                  }
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </AuthCardLayout>
  );
}
