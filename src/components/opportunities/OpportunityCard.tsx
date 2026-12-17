import React from 'react';
import { ArrowRight, Globe2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Opportunity } from '../../types/opportunity';
import {
  formatCompensationModel,
  formatCompensationRange,
  formatExperienceLevel,
  formatInternationalDate,
} from '../../utils/formatters';

export function OpportunityCard({ opportunity }: { opportunity: Opportunity }) {
  const compensationLabel = formatCompensationRange(
    opportunity.compensationMin,
    opportunity.compensationMax,
    opportunity.currency,
    opportunity.compensationModel,
  );

  return (
    <article className="rounded-2xl bg-white border border-[#ECECF5] p-6 hover:border-[#4055F5]/40 hover:shadow-[0_14px_34px_-16px_rgba(64,85,245,0.18)] transition-all duration-200 flex flex-col justify-between gap-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#737B91]">
          <span className="font-semibold text-[#4055F5]">{opportunity.category}</span>
          <span aria-hidden="true">·</span>
          <span>{formatExperienceLevel(opportunity.experienceLevel)}</span>
          <span aria-hidden="true">·</span>
          <span>{opportunity.isRemote ? 'Remote' : 'Location Specific'}</span>
        </div>

        <h2 className="font-display text-lg font-bold text-[#18213F] leading-snug">
          <Link
            to={`/opportunities/${opportunity.slug}`}
            className="hover:text-[#4055F5] transition-colors focus-visible:outline-2 focus-visible:outline-[#4055F5] rounded"
          >
            {opportunity.title}
          </Link>
        </h2>

        <p className="text-sm text-[#737B91] leading-relaxed line-clamp-3">
          {opportunity.description}
        </p>

        {opportunity.requiredSkills.length > 0 && (
          <p className="text-xs text-[#737B91]">
            <span className="font-medium text-[#18213F]">Skills: </span>
            {opportunity.requiredSkills.slice(0, 4).join(' · ')}
          </p>
        )}
      </div>

      <div className="pt-4 border-t border-[#ECECF5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-sm font-semibold font-mono-data text-[#18213F]">
            {compensationLabel}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[#737B91]">
            <Globe2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {formatCompensationModel(opportunity.compensationModel)}
              {opportunity.eligibleCountries.length > 0
                ? ` · ${opportunity.eligibleCountries.slice(0, 2).join(', ')}${
                    opportunity.eligibleCountries.length > 2
                      ? ` +${opportunity.eligibleCountries.length - 2}`
                      : ''
                  }`
                : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4">
          <span className="text-xs text-[#737B91]">
            {formatInternationalDate(opportunity.publishedAt)}
          </span>
          <Link
            to={`/opportunities/${opportunity.slug}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4055F5] hover:text-[#713CEB] whitespace-nowrap"
          >
            View Role
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}
