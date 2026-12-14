import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Headphones,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';
import { useSoftwareProductsCatalog } from '../hooks/useRevenueQueries';
import { OrderCheckoutItem, OrderCheckoutModal } from '../components/payments/OrderCheckoutModal';

type BillingOption = 'monthly' | 'annual' | 'one_time';

export default function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { data: products = [], isLoading } = useSoftwareProductsCatalog();
  const [billing, setBilling] = useState<BillingOption>('monthly');
  const [checkoutItem, setCheckoutItem] = useState<OrderCheckoutItem | null>(null);

  const product = products.find((p) => p.slug === slug);

  if (isLoading) {
    return (
      <div className="min-h-[60vh] bg-slate-50 dark:bg-slate-950 py-16">
        <Container className="max-w-4xl">
          <div className="h-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
        </Container>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-[65vh] bg-slate-50 dark:bg-slate-950 py-20">
        <Container className="max-w-xl text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Software Product Not Found
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            The requested software product could not be located in our catalog.
          </p>
          <Link to="/products">
            <Button>Browse Software Marketplace</Button>
          </Link>
        </Container>
      </div>
    );
  }

  const resolvePrice = () => {
    if (billing === 'one_time' && product.oneTimePriceInr) {
      return { amount: product.oneTimePriceInr, label: 'One-Time Self-Hosted License', cycle: 'one_time' as const };
    }
    if (billing === 'annual' && product.annualPriceInr) {
      return { amount: product.annualPriceInr, label: 'per year (Annual SaaS)', cycle: 'annual' as const };
    }
    if (product.monthlyPriceInr) {
      return { amount: product.monthlyPriceInr, label: 'per month (Monthly SaaS)', cycle: 'monthly' as const };
    }
    return {
      amount: product.oneTimePriceInr || 9999,
      label: 'One-Time License',
      cycle: 'one_time' as const,
    };
  };

  const activePrice = resolvePrice();

  const handleCheckout = () => {
    setCheckoutItem({
      orderType: 'software_product',
      itemId: product.id || product.slug,
      itemSlug: product.slug,
      itemName: `${product.name} (${activePrice.cycle})`,
      amount: activePrice.amount,
      billingCycle: activePrice.cycle,
      subtitle: `${product.deploymentType} · Manual UPI/Bank Verification`,
      metadata: {
        category: product.category,
        deploymentType: product.deploymentType,
      },
    });
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen pb-16">
      <PageMeta
        title={`${product.name} | Sri Core Solutions`}
        description={product.tagline}
        canonicalPath={`/products/${product.slug}`}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: product.name,
          applicationCategory: product.category,
          operatingSystem: 'Web',
          description: product.description,
          offers: {
            '@type': 'Offer',
            price: String(activePrice.amount),
            priceCurrency: 'INR',
          },
        }}
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white mb-6"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Software Products
          </Link>

          <div className="grid lg:grid-cols-3 gap-8 items-start">
            <div className="lg:col-span-2 space-y-3">
              <p className="text-xs font-semibold text-amber-400">
                {product.category} · {product.deploymentType}
              </p>
              <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
                {product.name}
              </h1>
              <p className="text-base text-slate-300 leading-relaxed max-w-2xl">
                {product.description}
              </p>
              <div className="flex flex-wrap gap-2 pt-2 text-xs text-slate-300">
                {product.techStack.map((tech) => (
                  <span
                    key={tech}
                    className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>

            {/* Pricing & Order Card */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-5 space-y-4">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-900 border border-slate-700">
                {product.monthlyPriceInr && (
                  <button
                    type="button"
                    onClick={() => setBilling('monthly')}
                    className={`px-2 py-1.5 text-xs font-semibold rounded-md ${
                      billing === 'monthly' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                    }`}
                  >
                    Monthly
                  </button>
                )}
                {product.annualPriceInr && (
                  <button
                    type="button"
                    onClick={() => setBilling('annual')}
                    className={`px-2 py-1.5 text-xs font-semibold rounded-md ${
                      billing === 'annual' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                    }`}
                  >
                    Annual
                  </button>
                )}
                {product.oneTimePriceInr && (
                  <button
                    type="button"
                    onClick={() => setBilling('one_time')}
                    className={`px-2 py-1.5 text-xs font-semibold rounded-md ${
                      billing === 'one_time' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                    }`}
                  >
                    One-Time
                  </button>
                )}
              </div>

              <div>
                <p className="text-3xl font-bold font-mono tabular-nums text-white">
                  ₹{activePrice.amount.toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-slate-400 mt-1">{activePrice.label}</p>
              </div>

              <div className="space-y-2">
                <Button onClick={handleCheckout} fullWidth>
                  Order License Now
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
                <Link to="/enquiry?service=custom-enterprise-software" className="block">
                  <Button
                    fullWidth
                    variant="outline"
                    className="border-slate-600 text-slate-200 hover:bg-slate-700"
                  >
                    Request Custom Modules
                  </Button>
                </Link>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Zero gateway fees. Pay via UPI QR or NEFT/IMPS and submit your UTR; access &amp; subscription renewal tracking unlock in your dashboard upon finance verification.
              </p>
            </div>
          </div>
        </Container>
      </div>

      <Container className="py-12 space-y-10">
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Core Operational Capabilities
              </h2>
              <ul className="grid sm:grid-cols-2 gap-3 text-sm text-slate-700 dark:text-slate-300">
                {product.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-600" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Documentation &amp; Onboarding Handover
                </h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {product.documentationSummary ||
                  'Includes deployment checklist, role setup guide, data import templates, and written onboarding documentation accessible in your customer portal.'}
              </p>
            </section>
          </div>

          <aside className="space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Licensing &amp; Ownership Clarity
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                SaaS subscriptions cover hosted operation and routine updates during active billing. One-time licenses grant commercial deployment rights for your organization with full handover checklist.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <Headphones className="w-5 h-5 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Ongoing Maintenance &amp; Support
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Pair any one-time deployment with our Basic (₹499/mo), Standard (₹999/mo), or Premium (₹2,499/mo) care plan for scheduled backups, uptime monitoring, and bug fixes.
              </p>
              <Link
                to="/maintenance"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                View Maintenance Plans <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
              <Layers className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Explore Case Studies
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Inspect real engineering deployments delivered by Sri Core Solutions.
              </p>
              <Link
                to="/projects"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Browse Engineering Portfolio <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </aside>
        </div>
      </Container>

      <OrderCheckoutModal
        isOpen={Boolean(checkoutItem)}
        onClose={() => setCheckoutItem(null)}
        item={checkoutItem}
      />
    </div>
  );
}
