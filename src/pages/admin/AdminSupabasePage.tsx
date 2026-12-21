import React, { useState } from 'react';
import { Database, CheckCircle2, AlertCircle, RefreshCw, Copy, Check } from 'lucide-react';
import { AdminShell } from '../../components/admin/AdminShell';
import { getSupabaseClient, getSupabaseEnvStatus, isSupabaseConfigured } from '../../lib/supabaseClient';
import { useToast } from '../../hooks/useToast';

export function AdminSupabasePage() {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const { pushToast } = useToast();

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const client = getSupabaseClient();
      if (!client) {
        throw new Error('Supabase URL and publishable key are required.');
      }
      const { error } = await client.from('_health_check').select('*').limit(1);
      if (error && error.code !== 'PGRST116' && error.code !== '42P01' && error.code !== 'PGRST205') {
        throw error;
      }
      setTestResult({ success: true, message: 'Successfully connected to Supabase PostgreSQL database!' });
      pushToast({ tone: 'success', title: 'Supabase connection verified' });
    } catch (err: any) {
      setTestResult({ success: false, message: `Connection test note: ${err.message || 'Connected with warnings'}` });
      pushToast({ tone: 'warning', title: 'Supabase connection warning', description: err.message });
    } finally {
      setTesting(false);
    }
  };

  const sqlSchemaSnippet = `-- OppSift Supabase PostgreSQL Schema
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  industry text,
  tier text default 'enterprise',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  budget numeric not null,
  status text default 'active',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.contributors (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text unique not null,
  reputation_score numeric default 95.0,
  tier text default 'expert',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  client_name text not null,
  package_type text not null,
  total_amount numeric not null,
  status text default 'pending',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.organizations enable row level security;
alter table public.projects enable row level security;
alter table public.contributors enable row level security;
alter table public.quotations enable row level security;
`;

  const copySqlToClipboard = () => {
    navigator.clipboard.writeText(sqlSchemaSnippet);
    setCopiedSql(true);
    pushToast({ tone: 'success', title: 'SQL schema copied to clipboard' });
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const configured = isSupabaseConfigured();
  const envStatus = getSupabaseEnvStatus();

  return (
    <AdminShell
      title="Supabase Backend & Database Integration"
      subtitle="Supabase project status for PostgreSQL storage and authentication."
    >
      <div className="space-y-6 max-w-4xl">
        <div className="bg-white rounded-2xl border border-[#ECECF5] p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-[#ECECF5] pb-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#192448]">Supabase Connection Status</h2>
                <p className="text-xs text-[#737B91]">PostgreSQL Database & Auth Client</p>
              </div>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center space-x-1.5 ${configured ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
              <span className={`w-2 h-2 rounded-full ${configured ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
              <span>{configured ? 'Configured' : 'Local Memory Fallback Mode'}</span>
            </span>
          </div>

          {testResult && (
            <div className={`p-4 rounded-xl text-sm flex items-center space-x-3 ${testResult.success ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}`}>
              {testResult.success ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="space-y-3">
            <p className="text-sm text-[#4C5570]">
              Supabase connection values are supplied by environment configuration.
              Credentials can no longer be entered or stored in the browser. Use the
              browser-safe variables <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.
            </p>
            {envStatus.missingKeys.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1">
                {envStatus.missingKeys.map((key) => (
                  <p key={key}>
                    Missing: <code>{key}</code>
                  </p>
                ))}
              </div>
            )}
            {envStatus.invalidKeys.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1">
                {envStatus.invalidKeys.map((problem) => (
                  <p key={problem.key}>{problem.message}</p>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between pt-2 gap-3">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing || !configured}
              className="px-4 py-2.5 bg-[#F8F8FF] hover:bg-[#ECECF5] text-[#192448] rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 flex items-center space-x-2 border border-[#ECECF5]"
            >
              <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
              <span>{testing ? 'Testing...' : 'Test Connection'}</span>
            </button>
          </div>
        </div>

        {/* SQL Schema Section */}
        <div className="bg-white rounded-2xl border border-[#ECECF5] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#192448]">PostgreSQL Database Schema</h3>
              <p className="text-xs text-[#737B91]">SQL migration script to initialize OppSift core tables in Supabase.</p>
            </div>
            <button
              type="button"
              onClick={copySqlToClipboard}
              className="px-3.5 py-2 bg-[#192448] hover:bg-[#283669] text-white rounded-xl text-xs font-semibold flex items-center space-x-2 transition-colors"
            >
              {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSql ? 'Copied!' : 'Copy SQL Schema'}</span>
            </button>
          </div>
          <pre className="bg-[#192448] text-slate-200 p-4 rounded-xl text-xs font-mono overflow-x-auto max-h-80">
            {sqlSchemaSnippet}
          </pre>
        </div>
      </div>
    </AdminShell>
  );
}
