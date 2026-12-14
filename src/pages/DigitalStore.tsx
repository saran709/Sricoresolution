import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Code2, Eye, Lock, Search, ShieldCheck, X } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';
import { useDigitalProductsCatalog } from '../hooks/useRevenueQueries';
import { OrderCheckoutItem, OrderCheckoutModal } from '../components/payments/OrderCheckoutModal';
import { DigitalProduct } from '../types';

export default function DigitalStore() {
  const { data: products = [], isLoading } = useDigitalProductsCatalog();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailProduct, setDetailProduct] = useState<DigitalProduct | null>(null);
  const [checkoutItem, setCheckoutItem] = useState<OrderCheckoutItem | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ['All', ...unique];
  }, [products]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = selectedCategory === 'All' || p.category === selectedCategory;
      const qOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q));
      return catOk && qOk;
    });
  }, [products, selectedCategory, searchQuery]);

  const handlePurchase = (product: DigitalProduct) => {
    setCheckoutItem({
      orderType: 'digital_product',
      itemId: product.id || product.slug,
      itemSlug: product.slug,
      itemName: product.title,
      amount: product.priceInr,
      billingCycle: 'one_time',
      subtitle: `${product.version} · ${product.licenseType}`,
      metadata: {
        version: product.version,
        licenseType: product.licenseType,
        category: product.category,
      },
    });
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen pb-16">
      <PageMeta
        title="Digital Products & Source-Code Store | Sri Core Solutions"
        description="Production-grade React, TypeScript, Firebase Spark, and Node.js templates, starter kits, UI kits, and automation scripts with protected buyer delivery."
        canonicalPath="/digital-store"
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              Digital Products &amp; Source-Code Store
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
              Engineering Templates, Boilerplates &amp; Automation Kits
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              Save weeks of architecture work with clean, tested TypeScript source code, commercial PDF billing kits, and Firebase Spark starter repositories. Every license is delivered securely inside your verified buyer dashboard.
            </p>
          </div>
        </Container>
      </div>

      <Container className="py-10 space-y-8">
        {/* Security Notice */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Lock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-600 dark:text-slate-400">
              <strong className="text-slate-900 dark:text-white">Protected Entitlement Delivery:</strong>{' '}
              Download URLs are never exposed publicly. Once your payment is verified by our finance desk, your unique license key and protected package access appear automatically in{' '}
              <Link to="/dashboard" className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">
                My Digital Downloads
              </Link>
              .
            </p>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 w-fit">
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
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates, kits, tech..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Catalog Grid */}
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
            {filtered.map((item) => (
              <article
                key={item.id || item.slug}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {item.category} · {item.version} · {item.licenseType}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {item.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.description}
                  </p>

                  <div className="space-y-1.5 pt-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">What’s Included:</p>
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {item.includedItems.slice(0, 4).map((inc) => (
                        <li key={inc} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{inc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Tech: {item.techStack.join(' · ')}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        ₹{item.priceInr.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs text-slate-500 ml-1">one-time</span>
                    </div>
                    {item.previewUrl && (
                      <Link
                        to={item.previewUrl}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Live Preview
                      </Link>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={() => handlePurchase(item)} className="flex-1 text-xs">
                      Purchase License
                      <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setDetailProduct(item)}
                      className="text-xs px-3"
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      Specs
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Licensing Clarification */}
        <div className="grid md:grid-cols-2 gap-5 pt-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
            <Code2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Clean Commercial Licensing</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Use purchased kits in production client or commercial projects per the stated license tier. Redistribution or resale of the raw template package as a competing template is prohibited.
              </p>
            </div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Version Updates &amp; Refund Policy</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Verified buyers receive minor version updates in their dashboard vault. See our{' '}
                <Link to="/refund-policy" className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">
                  Refund Policy
                </Link>{' '}
                for digital product licensing terms.
              </p>
            </div>
          </div>
        </div>
      </Container>

      {/* Digital Product Details Modal (Zero private download URLs) */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-6">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <p className="text-xs text-amber-400">
                  {detailProduct.category} · {detailProduct.version}
                </p>
                <h3 className="text-base font-bold">{detailProduct.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="text-slate-300 hover:text-white p-1"
                aria-label="Close specifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {detailProduct.description}
              </p>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Complete Package Contents
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {detailProduct.includedItems.map((inc) => (
                    <li key={inc} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">
                  License Tier: {detailProduct.licenseType}
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  Stack: {detailProduct.techStack.join(' · ')}
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  Protected download link + unique license key unlock in your Dashboard immediately after manual payment verification.
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                  ₹{detailProduct.priceInr.toLocaleString('en-IN')}
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setDetailProduct(null)}>
                    Close
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      const chosen = detailProduct;
                      setDetailProduct(null);
                      handlePurchase(chosen);
                    }}
                  >
                    Purchase License
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <OrderCheckoutModal
        isOpen={Boolean(checkoutItem)}
        onClose={() => setCheckoutItem(null)}
        item={checkoutItem}
      />
    </div>
  );
}
