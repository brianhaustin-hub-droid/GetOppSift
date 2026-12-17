import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface BaseFieldProps {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
}

type TextFieldProps = BaseFieldProps & React.InputHTMLAttributes<HTMLInputElement>;

export function TextField({
  label,
  error,
  hint,
  required,
  className = '',
  id,
  ...rest
}: TextFieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={fieldId}
        className="block text-sm font-medium text-[#18213F]"
      >
        {label}
        {required && <span className="text-[#713CEB] ml-0.5" aria-hidden="true">*</span>}
      </label>
      <input
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border text-[15px] text-[#18213F] placeholder:text-[#737B91]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4055F5]/25 ${
          error
            ? 'border-rose-400 focus-visible:border-rose-500'
            : 'border-[#ECECF5] hover:border-[#4055F5]/40 focus-visible:border-[#4055F5]'
        } ${className}`}
        {...rest}
      />
      {hint && !error && (
        <p id={hintId} className="text-xs text-[#737B91]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

export function PasswordField({
  label,
  error,
  hint,
  required,
  className = '',
  id,
  ...rest
}: TextFieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={fieldId}
        className="block text-sm font-medium text-[#18213F]"
      >
        {label}
        {required && <span className="text-[#713CEB] ml-0.5" aria-hidden="true">*</span>}
      </label>
      <div className="relative">
        <input
          id={fieldId}
          type={visible ? 'text' : 'password'}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl bg-white border text-[15px] text-[#18213F] placeholder:text-[#737B91]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4055F5]/25 ${
            error
              ? 'border-rose-400 focus-visible:border-rose-500'
              : 'border-[#ECECF5] hover:border-[#4055F5]/40 focus-visible:border-[#4055F5]'
          } ${className}`}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#737B91] hover:text-[#18213F] hover:bg-[#F8F8FF] focus-visible:outline-2 focus-visible:outline-[#4055F5] cursor-pointer"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {hint && !error && (
        <p id={hintId} className="text-xs text-[#737B91]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

type SelectFieldProps = BaseFieldProps &
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    options: Array<{ value: string; label: string }>;
  };

export function SelectField({
  label,
  error,
  hint,
  required,
  options,
  className = '',
  id,
  ...rest
}: SelectFieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const errorId = `${fieldId}-error`;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={fieldId}
        className="block text-sm font-medium text-[#18213F]"
      >
        {label}
        {required && <span className="text-[#713CEB] ml-0.5" aria-hidden="true">*</span>}
      </label>
      <select
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border text-[15px] text-[#18213F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4055F5]/25 ${
          error
            ? 'border-rose-400 focus-visible:border-rose-500'
            : 'border-[#ECECF5] hover:border-[#4055F5]/40 focus-visible:border-[#4055F5]'
        } ${className}`}
        {...rest}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {hint && !error && <p className="text-xs text-[#737B91]">{hint}</p>}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

type TextareaFieldProps = BaseFieldProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextareaField({
  label,
  error,
  hint,
  required,
  className = '',
  id,
  ...rest
}: TextareaFieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const errorId = `${fieldId}-error`;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={fieldId}
        className="block text-sm font-medium text-[#18213F]"
      >
        {label}
        {required && <span className="text-[#713CEB] ml-0.5" aria-hidden="true">*</span>}
      </label>
      <textarea
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`w-full px-3.5 py-2.5 rounded-xl bg-white border text-[15px] text-[#18213F] placeholder:text-[#737B91]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4055F5]/25 ${
          error
            ? 'border-rose-400 focus-visible:border-rose-500'
            : 'border-[#ECECF5] hover:border-[#4055F5]/40 focus-visible:border-[#4055F5]'
        } ${className}`}
        {...rest}
      />
      {hint && !error && <p className="text-xs text-[#737B91]">{hint}</p>}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

interface CheckboxFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  error?: string;
}

export function CheckboxField({
  label,
  error,
  id,
  className = '',
  ...rest
}: CheckboxFieldProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;

  return (
    <div className="space-y-1">
      <label
        htmlFor={fieldId}
        className={`inline-flex items-start gap-2.5 text-sm text-[#18213F] cursor-pointer select-none ${className}`}
      >
        <input
          id={fieldId}
          type="checkbox"
          className="mt-0.5 w-4 h-4 rounded border-[#ECECF5] text-[#4055F5] focus:ring-[#4055F5] cursor-pointer"
          {...rest}
        />
        <span className="leading-snug text-[#737B91]">{label}</span>
      </label>
      {error && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
