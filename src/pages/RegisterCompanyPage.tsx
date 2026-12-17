import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCardLayout } from '../components/auth/AuthCardLayout';
import { GoogleAuthButton } from '../components/auth/GoogleAuthButton';
import { Button } from '../components/buttons/Button';
import { CheckboxField, PasswordField, TextField } from '../components/forms/FormField';
import { useAuth } from '../hooks/useAuth';
import { usePlatformSession } from '../hooks/usePlatformSession';
import { useToast } from '../hooks/useToast';
import { isValidEmail, validatePasswordStrength } from '../lib/security';
import { OppSiftAuthError } from '../services/authService';

export function RegisterCompanyPage() {
  const navigate = useNavigate();
  const { signInGoogle, registerEmail } = useAuth();
  const { canUseDevPreview, registerPreviewAccount } = usePlatformSession();
  const { pushToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [countryCode, setCountryCode] = useState('United States');
  const [creatingPreview, setCreatingPreview] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);

  const handleGoogleSignUp = async () => {
    setFormError(null);
    const nextErrors: Record<string, string> = {};
    if (organizationName.trim().length < 2) {
      nextErrors.organizationName = 'Enter your organization name before continuing with Google.';
    }
    if (!acceptedTerms || !acceptedPrivacy) {
      nextErrors.consent = 'Please accept the Terms of Service and Privacy Policy.';
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmittingGoogle(true);
    try {
      const profile = await signInGoogle('company', organizationName.trim());
      pushToast({ tone: 'success', title: 'Organization account created' });
      navigate(profile.emailVerified ? '/platform' : '/verify-email');
    } catch (error) {
      const message =
        error instanceof OppSiftAuthError || error instanceof Error
          ? error.message
          : 'Unable to continue with Google.';
      setFormError(message);
    } finally {
      setSubmittingGoogle(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const nextErrors: Record<string, string> = {};

    if (fullName.trim().length < 2) {
      nextErrors.fullName = 'Enter the authorized representative’s full name.';
    }
    if (organizationName.trim().length < 2) {
      nextErrors.organizationName = 'Enter your organization name.';
    }
    if (!isValidEmail(email)) nextErrors.email = 'Enter a valid work email address.';

    const strength = validatePasswordStrength(password);
    if (!strength.valid) nextErrors.password = strength.issues.join(' ');
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    if (!acceptedTerms || !acceptedPrivacy) {
      nextErrors.consent = 'Please accept both the Terms of Service and Privacy Policy.';
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmittingEmail(true);
    try {
      await registerEmail({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        accountType: 'company',
        organizationName: organizationName.trim(),
        acceptedTerms,
        acceptedPrivacy,
      });
      pushToast({
        tone: 'success',
        title: 'Verification email sent',
        description: 'Confirm your email address to activate your organization account.',
      });
      navigate('/verify-email');
    } catch (error) {
      const message =
        error instanceof OppSiftAuthError || error instanceof Error
          ? error.message
          : 'Unable to create company account.';
      setFormError(message);
    } finally {
      setSubmittingEmail(false);
    }
  };

  return (
    <AuthCardLayout
      eyebrow="Company Registration"
      title="Register your organization"
      subtitle="Set up an account for your AI engineering, research, or data operations team."
    >
      {formError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700 leading-relaxed"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleEmailRegister} className="space-y-4" noValidate>
        <TextField
          label="Organization Name"
          required
          value={organizationName}
          onChange={(e) => setOrganizationName(e.target.value)}
          error={fieldErrors.organizationName}
          placeholder="Acme AI Research Ltd."
        />

        <TextField
          label="Authorized Representative Full Name"
          autoComplete="name"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={fieldErrors.fullName}
          placeholder="Morgan Chen"
        />

        <TextField
          label="Work Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          placeholder="morgan@company.com"
        />

        <PasswordField
          label="Password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          hint="Minimum 8 characters, including at least one letter and one number."
        />

        <PasswordField
          label="Confirm Password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={fieldErrors.confirmPassword}
        />

        <div className="space-y-2.5 pt-1">
          <CheckboxField
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            label={
              <>
                I agree to the{' '}
                <Link to="/terms" className="text-[#4055F5] hover:underline">
                  Terms of Service
                </Link>
                .
              </>
            }
          />
          <CheckboxField
            checked={acceptedPrivacy}
            onChange={(e) => setAcceptedPrivacy(e.target.checked)}
            error={fieldErrors.consent}
            label={
              <>
                I have read and accept the{' '}
                <Link to="/privacy" className="text-[#4055F5] hover:underline">
                  Privacy Policy
                </Link>
                .
              </>
            }
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submittingEmail}
          className="w-full"
        >
          Create Company Account
        </Button>
      </form>

      {import.meta.env.DEV && canUseDevPreview && (
        <div className="pt-4 border-t border-[#ECECF5] space-y-3">
          <p className="text-xs font-semibold text-[#7143EC]">
            Temporary Organization Preview (Development Mode)
          </p>
          <TextField
            label="Country / Region"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            placeholder="United States"
          />
          <Button
            variant="outline"
            size="md"
            loading={creatingPreview}
            className="w-full"
            onClick={async () => {
              setFormError(null);
              const safeName = fullName.trim() || 'Organization Lead (Preview)';
              const safeOrg = organizationName.trim() || 'Preview AI Organization';
              const safeEmail = isValidEmail(email)
                ? email.trim()
                : 'company.session@oppsift.local';
              setCreatingPreview(true);
              const res = await registerPreviewAccount({
                fullName: safeName,
                email: safeEmail,
                accountType: 'company',
                countryCode: countryCode.trim() || 'United States',
                organizationName: safeOrg,
              });
              setCreatingPreview(false);
              if (res.account) {
                pushToast({
                  tone: 'success',
                  title: 'Temporary organization workspace ready',
                  description: `Signed in for ${res.account.organizationName}.`,
                });
                navigate('/company/onboarding');
              } else {
                setFormError(res.error || 'Unable to start preview registration.');
              }
            }}
          >
            Create Temporary Preview Organization &amp; Enter Onboarding
          </Button>
        </div>
      )}

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-[#ECECF5]" />
        <span className="shrink-0 mx-3 text-xs text-[#737B91]">or register via Google</span>
        <div className="flex-grow border-t border-[#ECECF5]" />
      </div>

      <GoogleAuthButton
        label="Continue with Google"
        onClick={handleGoogleSignUp}
        loading={submittingGoogle}
      />

      <div className="pt-2 text-center text-xs text-[#737B91] space-y-1">
        <p>
          Joining as an individual contributor?{' '}
          <Link to="/register/contributor" className="font-semibold text-[#4055F5] hover:underline">
            Register as a Contributor
          </Link>
        </p>
        <p>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#4055F5] hover:underline">
            Log In
          </Link>
        </p>
      </div>
    </AuthCardLayout>
  );
}
