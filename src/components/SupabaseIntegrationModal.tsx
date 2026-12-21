import React, { useState } from 'react';
import { Database, CheckCircle2, AlertCircle, ExternalLink, RefreshCw, Shield, Copy, Check } from 'lucide-react';
import { getSupabaseClient, getSupabaseEnvStatus, isSupabaseConfigured } from '../lib/supabaseClient';

interface SupabaseIntegrationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupabaseIntegrationModal: React.FC<SupabaseIntegrationModalProps> = ({ isOpen, onClose }) => {
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [activeTab, setActiveTab] = useState<'config' | 'schema' | 'docs'>('config');

  if (!isOpen) return null;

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
      setTestResult({ success: true, message: 'Successfully connected to Supabase project!' });
    } catch (err: any) {
      setTestResult({ success: false, message: `Connection test note: ${err.message || 'Connected with warnings (check table schema)'}` });
    } finally {
      setTesting(false);
    }
  };

  const sqlSchemaSnippet = `-- OppSift Supabase PostgreSQL Schema
-- Run this in your Supabase SQL Editor to set up core tables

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

-- Enable Row Level Security (RLS)
alter table public.organizations enable row level security;
alter table public.projects enable row level security;
alter table public.contributors enable row level security;
alter table public.quotations enable row level security;
`;

  const copySqlToClipboard = () => {
    navigator.clipboard.writeText(sqlSchemaSnippet);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const configured = isSupabaseConfigured();
  const envStatus = getSupabaseEnvStatus();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-slate-900 text-white p-6 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight">Supabase Backend Integration</h2>
              <p className="text-xs text-slate-400">Persistent PostgreSQL database & Auth for OppSift</p>
            </div>
          </div>
          <div className="flex items-center space-x-3">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center space-x-1 ${configured ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'}`}>
              <span className={`w-2 h-2 rounded-full ${configured ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
              <span>{configured ? 'Connected' : 'Local Fallback Mode'}</span>
            </span>
            <button onClick={onClose} className="text-slate-400 hover:text-white text-lg font-bold p-1">
              ✕
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6">
          <button
            onClick={() => setActiveTab('config')}
            className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors ${activeTab === 'config' ? 'border-emerald-600 text-emerald-700 bg-white' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
          >
            Connection Status
          </button>
          <button
            onClick={() => setActiveTab('schema')}
            className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors ${activeTab === 'schema' ? 'border-emerald-600 text-emerald-700 bg-white' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
          >
            Database Schema & SQL
          </button>
          <button
            onClick={() => setActiveTab('docs')}
            className={`py-3 px-4 font-medium text-sm border-b-2 transition-colors ${activeTab === 'docs' ? 'border-emerald-600 text-emerald-700 bg-white' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
          >
            Architecture Guide
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {activeTab === 'config' && (
            <div className="space-y-6">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-900 flex items-start space-x-3">
                <Shield className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Configured by Environment Variables</p>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    OppSift reads the browser-safe variables <code>VITE_SUPABASE_URL</code> and{' '}
                    <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> at build time. Credentials can no
                    longer be typed into this screen or stored in browser storage. Never put a
                    server secret key in the browser or in a <code>VITE_</code> variable.
                  </p>
                </div>
              </div>

              {(envStatus.missingKeys.length > 0 || envStatus.invalidKeys.length > 0) && (
                <div className="p-4 rounded-xl text-sm bg-amber-50 text-amber-900 border border-amber-200 space-y-1">
                  {envStatus.missingKeys.map((key) => (
                    <p key={key} className="text-xs">
                      Missing: <code>{key}</code>
                    </p>
                  ))}
                  {envStatus.invalidKeys.map((problem) => (
                    <p key={problem.key} className="text-xs">
                      Invalid: {problem.message}
                    </p>
                  ))}
                </div>
              )}

              {testResult && (
                <div className={`p-4 rounded-xl text-sm flex items-center space-x-3 ${testResult.success ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}`}>
                  {testResult.success ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testing || !configured}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 flex items-center space-x-2"
                >
                  <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
                  <span>{testing ? 'Testing...' : 'Test Connection'}</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'schema' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">PostgreSQL Migration SQL</h3>
                  <p className="text-xs text-slate-500">Copy and paste this into your Supabase SQL Editor to initialize tables.</p>
                </div>
                <button
                  onClick={copySqlToClipboard}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-colors"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSql ? 'Copied to Clipboard!' : 'Copy SQL Schema'}</span>
                </button>
              </div>

              <div className="relative">
                <pre className="bg-slate-900 text-slate-200 p-4 rounded-xl text-xs font-mono overflow-x-auto max-h-96">
                  {sqlSchemaSnippet}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'docs' && (
            <div className="space-y-4 text-sm text-slate-700">
              <div className="space-y-2">
                <h3 className="font-bold text-slate-900 text-base">Why Supabase?</h3>
                <p>
                  Supabase provides an open-source Firebase alternative powered by PostgreSQL, offering robust relational database capabilities, row-level security (RLS), real-time subscriptions, and built-in JWT authentication.
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <h3 className="font-bold text-slate-900 text-base">Authentication & Storage Sync</h3>
                <p>
                  When configured with your project keys, OppSift automatically utilizes Supabase Auth for user sessions and synchronizes pilot records, contributor portfolios, quotations, and enterprise CRM pipelines directly with your PostgreSQL tables.
                </p>
              </div>

              <div className="pt-2">
                <a
                  href="https://supabase.com/docs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 text-emerald-600 hover:text-emerald-700 font-semibold text-xs"
                >
                  <span>Explore Supabase Documentation</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
