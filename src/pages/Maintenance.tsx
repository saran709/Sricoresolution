import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, ShieldCheck, Wrench, XCircle } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';
import { useMaintenancePlansCatalog } from '../hooks/useRevenueQueries';
import { OrderCheckoutItem, OrderCheckoutModal } from '../components/payments/OrderCheckoutModal';
import { MaintenancePlan } from '../types';

export default function Maintenance() {
  const { data: plans = [], isLoading } = useMaintenancePlansCatalog();
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [checkoutItem, setCheckoutItem] = useState<OrderCheckoutItem | null>(null);

  const handleSubscribe = (plan: MaintenancePlan) => {
    const amount = cycle === 'annual' ? plan.annualPriceInr : plan.monthlyPriceInr;
    setCheckoutItem({
      orderType: 'maintenance_plan',
      itemId: plan.id || plan.slug,
      itemSlug: plan.slug,
      itemName: `${plan.name} Maintenance Plan (${cycle === 'annual' ? 'Annual' : 'Monthly'})`,
      amount,
      billingCycle: cycle,
      subtitle: `${plan.monthlySupportHours} hrs/mo support · ${plan.responseSlaHours}h response SLA`,
      metadata: {
        tier: plan.tier,
        slaHours: String(plan.responseSlaHours),
      },
    });
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen pb-16">
      <PageMeta
        title="Software Maintenance & Support Plans | Sri Core Solutions"
        description="Predictable monthly website and software maintenance plans starting at ₹499/month. Security patches, uptime checks, bug fixes, and written SLA support."
        canonicalPath="/maintenance"
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              Ongoing Engineering Care &amp; Reliability
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
              Monthly Software Maintenance Plans
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              Keep your production website, web application, or Firebase deployment secure, fast, and bug-free without hiring a full-time engineer. Clear monthly hours, written SLA response times, and transparent renewal dates.
            </p>
          </div>
        </Container>
      </div>

      <Container className="py-12 space-y-12">
        {/* Billing Cycle Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Choose a Care Plan</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All subscriptions activate after manual payment verification and appear in your Customer Dashboard.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 w-fit">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                cycle === 'monthly'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setCycle('annual')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                cycle === 'annual'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Annual (2 Months Free)
            </button>
          </div>
        </div>

        {/* Plans Grid */}
        {isLoading ? (
          <div className="grid md:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-96 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid md:grid-cols-3 gap-6 items-stretch">
            {plans.map((plan) => {
              const displayAmount = cycle === 'annual' ? plan.annualPriceInr : plan.monthlyPriceInr;
              return (
                <div
                  key={plan.id || plan.slug}
                  className={`bg-white dark:bg-slate-900 rounded-2xl p-6 flex flex-col justify-between gap-6 border ${
                    plan.recommended
                      ? 'border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {plan.recommended ? 'Most Popular · ' : ''}
                        {plan.responseSlaHours}h Response SLA · {plan.monthlySupportHours} hrs/mo
                      </p>
                      <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                        {plan.name}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {plan.tagline}
                      </p>
                    </div>

                    <div className="py-3 border-y border-slate-100 dark:border-slate-800">
                      <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        ₹{displayAmount.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs text-slate-500 ml-1">
                        / {cycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </div>

                    <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    {plan.exclusions.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-500">Not included (quoted separately):</p>
                        {plan.exclusions.map((ex) => (
                          <p key={ex} className="flex items-start gap-2 text-[11px] text-slate-500">
                            <XCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span>{ex}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  <Button
                    onClick={() => handleSubscribe(plan)}
                    variant={plan.recommended ? 'primary' : 'outline'}
                    fullWidth
                  >
                    Subscribe to {plan.name}
                    <ArrowRight className="w-4 h-4 ml-1.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        {/* Scope Separation Section */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 md:p-8 grid md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <Wrench className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Covered Maintenance Tickets
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Submit bug reports, security updates, broken links, content adjustments, or performance checks directly from your dashboard Maintenance Support form.
            </p>
          </div>
          <div className="space-y-2">
            <Clock className="w-5 h-5 text-amber-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Separate New Feature Quotes
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Major new modules, redesigns, or third-party integrations are clearly separated as fixed-price quotations so maintenance budgets stay predictable.
            </p>
          </div>
          <div className="space-y-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Cancel or Renew Anytime
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              No hidden auto-debits. You receive a clear renewal notice before expiration and choose when to renew via verified manual payment.{' '}
              <Link to="/enquiry" className="text-blue-600 dark:text-blue-400 font-semibold hover:underline">
                Need an enterprise SLA?
              </Link>
            </p>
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
