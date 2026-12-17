import React from 'react';
import { Link } from 'react-router-dom';
import { OppSiftLogo } from '../logos/OppSiftLogo';

export function Footer() {
  return (
    <footer className="border-t border-[#ECECF5] bg-[#F8F8FF] text-[#192448]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          <div className="lg:col-span-4 space-y-4">
            <Link to="/" aria-label="OppSift Home" className="inline-block">
              <OppSiftLogo size="md" showSlogan />
            </Link>
            <p className="text-sm leading-relaxed text-[#737B91] max-w-sm">
              OppSift connects organizations developing artificial intelligence with skilled
              global contributors for structured training data, model evaluation, and domain
              expert feedback.
            </p>
            <p className="text-xs font-medium text-[#192448]">
              OppSift is owned and operated by Orvantis Group LLC.
            </p>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#192448]">Platform</h3>
            <ul className="space-y-2.5 text-sm text-[#737B91]">
              <li>
                <Link to="/platform" className="hover:text-[#3B63F5] transition-colors">
                  Platform Overview
                </Link>
              </li>
              <li>
                <Link to="/product-tour" className="hover:text-[#3B63F5] transition-colors">
                  Product Tour
                </Link>
              </li>
              <li>
                <Link to="/demonstrations" className="hover:text-[#3B63F5] transition-colors">
                  Sample Deliverables
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-[#3B63F5] transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/opportunities" className="hover:text-[#3B63F5] transition-colors">
                  Opportunities
                </Link>
              </li>
              <li>
                <Link to="/resources" className="hover:text-[#3B63F5] transition-colors">
                  Resources
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#192448]">
              Solutions &amp; Talent
            </h3>
            <ul className="space-y-2.5 text-sm text-[#737B91]">
              <li>
                <Link to="/solutions" className="hover:text-[#3B63F5] transition-colors">
                  AI Solutions
                </Link>
              </li>
              <li>
                <Link to="/for-companies" className="hover:text-[#3B63F5] transition-colors">
                  For Companies
                </Link>
              </li>
              <li>
                <Link to="/request-pilot" className="hover:text-[#3B63F5] transition-colors">
                  Request Pilot
                </Link>
              </li>
              <li>
                <Link to="/for-contributors" className="hover:text-[#3B63F5] transition-colors">
                  For Contributors
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-[#3B63F5] transition-colors">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#192448]">
              Trust &amp; Quality
            </h3>
            <ul className="space-y-2.5 text-sm text-[#737B91]">
              <li>
                <Link to="/trust" className="hover:text-[#3B63F5] transition-colors">
                  Trust Centre
                </Link>
              </li>
              <li>
                <Link to="/trust/quality" className="hover:text-[#3B63F5] transition-colors">
                  Quality Framework
                </Link>
              </li>
              <li>
                <Link to="/trust/data-handling" className="hover:text-[#3B63F5] transition-colors">
                  Data Handling
                </Link>
              </li>
              <li>
                <Link
                  to="/trust/responsible-work"
                  className="hover:text-[#3B63F5] transition-colors"
                >
                  Responsible Work
                </Link>
              </li>
              <li>
                <Link to="/trust/verification" className="hover:text-[#3B63F5] transition-colors">
                  Verification Standards
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#192448]">Orvantis Group</h3>
            <ul className="space-y-2.5 text-sm text-[#737B91]">
              <li>
                <Link to="/about" className="hover:text-[#3B63F5] transition-colors">
                  About Orvantis
                </Link>
              </li>
              <li>
                <Link to="/investors" className="hover:text-[#3B63F5] transition-colors">
                  Investors &amp; Partners
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#3B63F5] transition-colors">
                  Contact
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-[#3B63F5] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-[#3B63F5] transition-colors">
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-[#ECECF5] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#737B91]">
          <p>
            © 2026 Orvantis Group LLC. All rights reserved. OppSift is owned and operated by
            Orvantis Group LLC.
          </p>
          <p className="font-medium text-[#475577]">
            Human expertise. Better AI.
          </p>
        </div>
      </div>
    </footer>
  );
}
