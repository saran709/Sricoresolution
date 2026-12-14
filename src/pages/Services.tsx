import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { CTASection } from '../components/ui/CTASection';
import { ServicesSection } from '../components/ServicesSection';
import { TechStackMatrix } from '../components/TechStackMatrix';
import { ServiceSchema } from '../components/seo/ServiceSchema';
import { ServiceFAQSection } from '../components/seo/FAQSchema';
import { useWebsiteSettings } from '../contexts/WebsiteSettingsContext';
import { CUSTOM_SOFTWARE_SERVICES } from '../data/revenueCatalogData';

export default function Services() {
  const { settings } = useWebsiteSettings();
  const primaryColor = settings?.theme?.primary || '#d97706';
  const brandName = settings?.brandName || 'Sricore Solutions';
  const servicesContent = settings?.services;
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = ['All', 'Web & Commerce', 'Business Systems', 'Mobile & Cloud', 'Automation & APIs'];

  const filteredSoftwareServices = useMemo(() => {
    if (selectedCategory === 'All') return CUSTOM_SOFTWARE_SERVICES;
    return CUSTOM_SOFTWARE_SERVICES.filter((s) => s.category === selectedCategory);
  }, [selectedCategory]);

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen">
      <ServiceSchema serviceKey="services-hub" />
      <div className="bg-slate-900 text-white py-10 md:py-16">
        <Container>
          <div className="max-w-3xl">
            <div 
              className="text-xs font-bold tracking-wide mb-2"
              style={{ color: primaryColor }}
            >
              Engineering Capabilities · 12 Custom Software Solutions &amp; R&amp;D
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-bold tracking-tight mb-2">
              {servicesContent?.heroTitle || 'Custom Software & Engineering Services'}
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              {servicesContent?.introDescription || `${brandName} builds production websites, e-commerce stores, business ERP/CRM systems, Android apps, APIs, embedded IoT systems, and automation workflows with transparent milestone billing.`}
            </p>
          </div>
        </Container>
      </div>

      {/* 12 Custom Software Development Solutions Directory */}
      <section className="py-12 md:py-16 border-b border-slate-200 dark:border-slate-800">
        <Container>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                Custom Software Development Catalog
              </p>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mt-1">
                12 Dedicated Software Solutions
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Explore scope, typical timelines, and indicative pricing. Request a written PDF quotation directly online without phone calls.
              </p>
            </div>
            <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    selectedCategory === cat
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredSoftwareServices.map((service) => (
              <div
                key={service.slug}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-blue-400 dark:hover:border-blue-600 transition-colors"
              >
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {service.category} · {service.typicalTimeline}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {service.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {service.tagline}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Starting from</p>
                    <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      ₹{service.startingPriceInr.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <Link
                      to={`/services/${service.slug}`}
                      className="text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      Scope
                    </Link>
                    <Link
                      to={`/enquiry?service=${service.slug}`}
                      className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Get Quote
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <ServicesSection />

      <TechStackMatrix />

      <ServiceFAQSection serviceKey="services-hub" />

      <CTASection 
        title="Ready to Start Your Project?"
        description="Submit structured project requirements and receive a written architecture summary and PDF quotation in your dashboard."
        primaryAction={{ label: "Request a Quote", href: "/enquiry" }}
        secondaryAction={{ label: "Browse Ready Software", href: "/products" }}
      />
    </div>
  );
}

