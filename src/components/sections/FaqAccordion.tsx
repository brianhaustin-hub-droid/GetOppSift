import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { COMPANY_FAQS, CONTRIBUTOR_FAQS, FaqEntry } from '../../data/platformContent';

function FaqList({ items, prefix }: { items: FaqEntry[]; prefix: string }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="divide-y divide-[#ECECF5] rounded-2xl border border-[#ECECF5] bg-white">
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        const buttonId = `${prefix}-faq-btn-${index}`;
        const panelId = `${prefix}-faq-panel-${index}`;

        return (
          <div key={item.question}>
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : index)}
                className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-4.5 text-left text-[15px] font-semibold text-[#18213F] hover:bg-[#F8F8FF]/70 transition-colors cursor-pointer"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-[#737B91] transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-[#4055F5]' : ''
                  }`}
                />
              </button>
            </h3>
            {isOpen && (
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className="px-5 sm:px-6 pb-5 text-sm leading-relaxed text-[#737B91]"
              >
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function FaqAccordion() {
  const [audience, setAudience] = useState<'contributors' | 'companies'>('contributors');

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="py-20 sm:py-24 bg-[#F8F8FF]/65 border-t border-[#ECECF5]"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-semibold tracking-wide text-[#4055F5] mb-2">
            Frequently Asked Questions
          </p>
          <h2
            id="faq-heading"
            className="font-display text-3xl sm:text-4xl font-bold text-[#18213F] text-balance"
          >
            Clear answers for contributors and organizations
          </h2>
        </div>

        <div className="flex justify-center mb-8">
          <div
            role="tablist"
            aria-label="FAQ audience selector"
            className="inline-flex max-w-full p-1 rounded-xl bg-white border border-[#ECECF5] shadow-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={audience === 'contributors'}
              onClick={() => setAudience('contributors')}
              className={`px-3 py-2.5 rounded-lg text-xs sm:px-5 sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                audience === 'contributors'
                  ? 'oppsift-primary-gradient text-white shadow-xs'
                  : 'text-[#737B91] hover:text-[#18213F]'
              }`}
            >
              Contributor Questions
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={audience === 'companies'}
              onClick={() => setAudience('companies')}
              className={`px-3 py-2.5 rounded-lg text-xs sm:px-5 sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                audience === 'companies'
                  ? 'oppsift-primary-gradient text-white shadow-xs'
                  : 'text-[#737B91] hover:text-[#18213F]'
              }`}
            >
              Company Questions
            </button>
          </div>
        </div>

        {audience === 'contributors' ? (
          <FaqList items={CONTRIBUTOR_FAQS} prefix="contributor" />
        ) : (
          <FaqList items={COMPANY_FAQS} prefix="company" />
        )}
      </div>
    </section>
  );
}
