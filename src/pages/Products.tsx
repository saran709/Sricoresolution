import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ExternalLink, Layers, Search, ShieldCheck } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';
import { useSoftwareProductsCatalog } from '../hooks/useRevenueQueries';
import { OrderCheckoutItem, OrderCheckoutModal } from '../components/payments/OrderCheckoutModal';
import { SoftwareProduct } from '../types';

type BillingChoice = 'monthly' | 'annual' | 'one_time';

export default function Products() {
  const { data: products = [], isLoading } = useSoftwareProductsCatalog();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [billingChoice, setBillingChoice] = useState<BillingChoice>('monthly');
  const [checkoutItem, setCheckoutItem] = useState<OrderCheckoutItem | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ['All', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = selectedCategory === 'All' || p.category === selectedCategory;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q));
      return catOk && qOk;
    });
  }, [products, selectedCategory, searchQuery]);

  const resolvePrice = (product: SoftwareProduct): { amount: number; label: string; cycle: 'monthly' | 'annual' | 'one_time' } => {
    if (billingChoice === 'one_time' && product.oneTimePriceInr) {
      return { amount: product.oneTimePriceInr, label: 'One-Time License', cycle: 'one_time' };
    }
    if (billingChoice === 'annual' && product.annualPriceInr) {
      return { amount: product.annualPriceInr, label: '/ year', cycle: 'annual' };
    }
    if (product.monthlyPriceInr) {
      return { amount: product.monthlyPriceInr, label: '/ month', cycle: 'monthly' };
    }
    return {
      amount: product.oneTimePriceInr || 9999,
      label: 'One-Time License',
      cycle: 'one_time',
    };
  };

  const handleOrder = (product: SoftwareProduct) => {
    const resolved = resolvePrice(product);
    setCheckoutItem({
      orderType: 'software_product',
      itemId: product.id || product.slug,
      itemSlug: product.slug,
      itemName: `${product.name} (${resolved.label.replace('/ ', '')})`,
      amount: resolved.amount,
      billingCycle: resolved.cycle,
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
        title="Software Products & SaaS Marketplace | Sri Core Solutions"
        description="Ready-to-deploy inventory, GST billing, campus management, HR, appointment booking, CRM, and POS software built for Indian businesses."
        canonicalPath="/products"
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              Software Products &amp; Ready SaaS
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
              Production Software Ready for Your Business
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              Deploy proven inventory, GST billing, campus, HR, CRM, and appointment systems in days instead of months. Choose predictable monthly SaaS subscriptions or one-time self-hosted licenses.
            </p>
          </div>
        </Container>
      </div>

      <Container className="py-10 space-y-8">
        {/* Search, Filter & Billing Controls */}
        <div className="space-y-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search software products, features, or stack..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 w-fit">
            {(
              [
                { id: 'monthly', label: 'Monthly SaaS' },
                { id: 'annual', label: 'Annual (Save ~16%)' },
                { id: 'one_time', label: 'One-Time License' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBillingChoice(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  billingChoice === opt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          </div>
        </div>

        {/* Products Grid */}
        {isLoading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => {
              const price = resolvePrice(product);
              return (
                <article
                  key={product.id || product.slug}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {product.category} · {product.deploymentType}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                      {product.name}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {product.description}
                    </p>
                    <ul className="space-y-1.5 pt-2 text-xs text-slate-700 dark:text-slate-300">
                      {product.features.slice(0, 4).map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                      Stack: {product.techStack.join(' · ')}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                          ₹{price.amount.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">
                          {price.label}
                        </span>
                      </div>
                      {product.demoUrl && (
                        <Link
                          to={product.demoUrl}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Preview <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button onClick={() => handleOrder(product)} className="flex-1 text-xs">
                        Order Software
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                      <Link to={`/products/${product.slug}`}>
                        <Button variant="outline" className="text-xs">
                          Full Specs
                        </Button>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Trust & Onboarding Note */}
        <div className="grid md:grid-cols-2 gap-5 pt-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Transparent Manual Payment Verification
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Pay via UPI QR or NEFT/IMPS with zero gateway surcharges. Once verified by our finance desk, your subscription or deployment license activates directly inside your dashboard.
              </p>
            </div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
            <Layers className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Need Custom Branding or Extra Modules?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Every product can be customized with your company domain, custom roles, GST format, or integrations.{' '}
                <Link to="/enquiry" className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">
                  Request a customization quote
                </Link>
                .
              </p>
            </div>
          </div>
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
