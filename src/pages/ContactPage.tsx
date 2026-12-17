import React, { useState } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import { Button } from '../components/buttons/Button';
import {
  SelectField,
  TextareaField,
  TextField,
} from '../components/forms/FormField';
import { PageLayout } from '../components/layout/PageLayout';
import { useToast } from '../hooks/useToast';
import { isValidEmail } from '../lib/security';
import { submitContactEnquiry } from '../services/contactService';
import { EnquiryTopic } from '../types/company';

export function ContactPage() {
  const { pushToast } = useToast();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [topic, setTopic] = useState<EnquiryTopic>('company_project');
  const [country, setCountry] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    referenceId: string;
    message: string;
  } | null>(null);

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = 'Please enter your full name.';
    if (!isValidEmail(email)) next.email = 'Please enter a valid email address.';
    if (topic === 'company_project' && organizationName.trim().length < 2) {
      next.organizationName = 'Please include your organization name.';
    }
    if (country.trim().length < 2) next.country = 'Please specify your country or region.';
    if (message.trim().length < 15) {
      next.message = 'Please include at least 15 characters describing your enquiry.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const response = await submitContactEnquiry({
        fullName: fullName.trim(),
        email: email.trim(),
        organizationName: organizationName.trim(),
        topic,
        country: country.trim(),
        message: message.trim(),
      });
      setConfirmation({
        referenceId: response.referenceId,
        message: response.message,
      });
      pushToast({
        tone: 'success',
        title: 'Enquiry received',
        description: `Reference ${response.referenceId}`,
      });
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : 'Unable to send enquiry right now.';
      pushToast({
        tone: 'error',
        title: 'Submission error',
        description: errMsg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageLayout title="Contact">
      <section className="oppsift-ambient-hero py-14 sm:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-semibold text-[#4055F5]">Contact OppSift</p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#18213F] text-balance">
              Start a conversation with our team
            </h1>
            <p className="text-[15px] leading-relaxed text-[#737B91]">
              Reach out to discuss AI training project briefs, enterprise model
              evaluation requirements, contributor verification questions, or
              privacy enquiries.
            </p>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#18213F]">
                <Mail className="w-4 h-4 text-[#4055F5]" />
                <span>Direct Enquiries</span>
              </div>
              <p className="text-xs text-[#737B91] leading-relaxed">
                Submissions are validated and assigned an enquiry reference number
                for tracking.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 shadow-[0_18px_45px_-18px_rgba(24,33,63,0.12)]">
              {confirmation ? (
                <div className="py-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h2 className="font-display text-2xl font-bold text-[#18213F]">
                    Thank you for contacting OppSift
                  </h2>
                  <p className="text-sm text-[#737B91] max-w-md mx-auto">
                    {confirmation.message}
                  </p>
                  <p className="text-xs font-mono-data text-[#4055F5]">
                    Reference ID: {confirmation.referenceId}
                  </p>
                  <div className="pt-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setConfirmation(null);
                        setMessage('');
                      }}
                    >
                      Send Another Message
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <TextField
                      label="Full Name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      error={errors.fullName}
                      placeholder="Alex Rivera"
                    />
                    <TextField
                      label="Work or Personal Email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      error={errors.email}
                      placeholder="name@organization.com"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <SelectField
                      label="Enquiry Topic"
                      required
                      value={topic}
                      onChange={(e) => setTopic(e.target.value as EnquiryTopic)}
                      options={[
                        { value: 'company_project', label: 'Company AI Project Brief' },
                        { value: 'enterprise_evaluation', label: 'Enterprise Model Evaluation' },
                        { value: 'contributor_support', label: 'Contributor Support' },
                        { value: 'verification_privacy', label: 'Verification & Privacy' },
                        { value: 'general', label: 'General Enquiry' },
                      ]}
                    />
                    <TextField
                      label="Country / Region"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      error={errors.country}
                      placeholder="United Kingdom"
                    />
                  </div>

                  <TextField
                    label="Organization Name"
                    required={topic === 'company_project'}
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    error={errors.organizationName}
                    placeholder="Optional for individual contributors"
                  />

                  <TextareaField
                    label="How can we help?"
                    required
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    error={errors.message}
                    placeholder="Share details about your AI training workflow, domain needs, or question..."
                  />

                  <div className="pt-2">
                    <Button type="submit" loading={submitting} size="lg" className="w-full sm:w-auto">
                      Submit Enquiry
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
