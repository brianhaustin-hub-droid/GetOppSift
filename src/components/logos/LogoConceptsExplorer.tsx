import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { OppSiftLogo } from './OppSiftLogo';

interface LogoConceptSpec {
  id: 'concept_clasp' | 'concept_harmonic' | 'concept_keystone';
  name: string;
  subtitle: string;
  rationale: string;
  selected: boolean;
  scores: {
    memorability: number;
    simplicity: number;
    smallSizeRecognition: number;
    corporateProfessionalism: number;
    relevanceToOppSift: number;
    originality: number;
    scalability: number;
  };
}

const CONCEPTS: LogoConceptSpec[] = [
  {
    id: 'concept_clasp',
    name: 'Concept 01: Dual-Faceted O/S Clasp (Selected)',
    subtitle: 'Abstract handshake integrated into angled O/S clasp geometry',
    rationale:
      'Selected for active platform deployment. Two distinct forms enter from opposite vectors (#3B63F5 -> #7143EC and #7143EC -> #A64EDB), locking across a subtle negative-space clasp that forms an implicit O/S silhouette. Recognizable at 16px favicon scale and crisp in solid #192448 monochrome.',
    selected: true,
    scores: {
      memorability: 9.5,
      simplicity: 9.4,
      smallSizeRecognition: 9.6,
      corporateProfessionalism: 9.7,
      relevanceToOppSift: 9.8,
      originality: 9.3,
      scalability: 9.8,
    },
  },
  {
    id: 'concept_harmonic',
    name: 'Concept 02: Harmonic Axis Monogram',
    subtitle: 'Twin counter-balanced O and S pill bridges on an evaluation axis',
    rationale:
      'Balanced architectural look communicating structured rubric calibration, though horizontal bar clearances lose negative-space distinction below 20px.',
    selected: false,
    scores: {
      memorability: 8.4,
      simplicity: 8.8,
      smallSizeRecognition: 7.9,
      corporateProfessionalism: 9.0,
      relevanceToOppSift: 8.6,
      originality: 8.2,
      scalability: 8.5,
    },
  },
  {
    id: 'concept_keystone',
    name: 'Concept 03: Keystone Nexus Seal',
    subtitle: 'Chamfered hexagonal two-half vault meeting in a central notch',
    rationale:
      'Conveys enterprise security and trust strongly, yet reads closer to cybersecurity infrastructure than a dual-sided human intelligence marketplace.',
    selected: false,
    scores: {
      memorability: 8.2,
      simplicity: 8.5,
      smallSizeRecognition: 8.4,
      corporateProfessionalism: 9.1,
      relevanceToOppSift: 8.1,
      originality: 8.4,
      scalability: 9.0,
    },
  },
];

export function LogoConceptsExplorer() {
  const [surface, setSurface] = useState<'light' | 'tinted' | 'monochrome'>('light');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-bold text-[#192448]">
            OppSift Brand Exploration &amp; Scoring Matrix
          </h3>
          <p className="text-xs text-[#737B91] mt-1">
            Evaluation of three distinct O/S clasp concepts across seven enterprise identity criteria.
          </p>
        </div>
        <div className="inline-flex p-1 rounded-xl bg-[#F8F8FF] border border-[#ECECF5]">
          {(['light', 'tinted', 'monochrome'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSurface(mode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                surface === mode
                  ? 'bg-white text-[#192448] shadow-xs border border-[#ECECF5]'
                  : 'text-[#737B91] hover:text-[#192448]'
              }`}
            >
              {mode} preview
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {CONCEPTS.map((c) => (
          <div
            key={c.id}
            className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 ${
              c.selected
                ? 'bg-white border-[#3B63F5]/45 shadow-[0_12px_32px_-16px_rgba(59,99,245,0.25)]'
                : 'bg-[#F8F8FF]/60 border-[#ECECF5]'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#192448]">{c.name}</div>
                  <div className="text-xs text-[#737B91] mt-0.5">{c.subtitle}</div>
                </div>
                {c.selected && (
                  <CheckCircle2 className="w-5 h-5 text-[#3B63F5] shrink-0" />
                )}
              </div>

              <div
                className={`h-32 rounded-xl border border-[#ECECF5] flex items-center justify-center gap-6 px-4 ${
                  surface === 'tinted' ? 'bg-[#F8F8FF]' : 'bg-white'
                }`}
              >
                {c.id === 'concept_clasp' && (
                  <OppSiftLogo
                    variant={surface === 'monochrome' ? 'monochrome' : 'horizontal'}
                    size="md"
                    showSlogan
                  />
                )}
                {c.id === 'concept_harmonic' && (
                  <div className="inline-flex items-center gap-3">
                    <svg viewBox="0 0 64 64" className="w-10 h-10" fill="none" aria-hidden="true">
                      <rect
                        x="10"
                        y="14"
                        width="24"
                        height="24"
                        rx="12"
                        stroke={surface === 'monochrome' ? '#192448' : '#3B63F5'}
                        strokeWidth="6.5"
                      />
                      <rect
                        x="30"
                        y="26"
                        width="24"
                        height="24"
                        rx="12"
                        stroke={surface === 'monochrome' ? '#192448' : '#7143EC'}
                        strokeOpacity={surface === 'monochrome' ? 0.78 : 1}
                        strokeWidth="6.5"
                      />
                      <line
                        x1="22"
                        y1="32"
                        x2="42"
                        y2="32"
                        stroke="#192448"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="font-display font-extrabold text-xl text-[#192448]">
                      OppSift
                    </span>
                  </div>
                )}
                {c.id === 'concept_keystone' && (
                  <div className="inline-flex items-center gap-3">
                    <svg viewBox="0 0 64 64" className="w-10 h-10" fill="none" aria-hidden="true">
                      <path
                        d="M32 8L12 19V35L28 45L28 31L20 26.5V22L32 15.5L44 22V25H52V19L32 8Z"
                        fill={surface === 'monochrome' ? '#192448' : '#3B63F5'}
                      />
                      <path
                        d="M32 56L52 45V29L36 19V33L44 37.5V42L32 48.5L20 42V39H12V45L32 56Z"
                        fill={surface === 'monochrome' ? '#192448' : '#A64EDB'}
                        fillOpacity={surface === 'monochrome' ? 0.78 : 1}
                      />
                    </svg>
                    <span className="font-display font-extrabold text-xl text-[#192448]">
                      OppSift
                    </span>
                  </div>
                )}
              </div>

              <p className="text-xs leading-relaxed text-[#475577]">{c.rationale}</p>
            </div>

            <div className="border-t border-[#ECECF5] pt-3 space-y-1.5 text-xs">
              {(
                [
                  ['Memorability', c.scores.memorability],
                  ['Simplicity', c.scores.simplicity],
                  ['Small Size (16px)', c.scores.smallSizeRecognition],
                  ['Corporate Professionalism', c.scores.corporateProfessionalism],
                  ['Relevance to OppSift', c.scores.relevanceToOppSift],
                  ['Originality', c.scores.originality],
                  ['Scalability', c.scores.scalability],
                ] as const
              ).map(([label, score]) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <span className="text-[#737B91]">{label}</span>
                  <span className="font-mono-data font-semibold text-[#192448]">
                    {score.toFixed(1)} / 10
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
