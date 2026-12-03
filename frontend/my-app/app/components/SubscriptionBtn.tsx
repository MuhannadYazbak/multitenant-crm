// components/SubscribeButton.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

interface SubscribeButtonProps {
  tenantId: string;
  priceId: string;
  subscription_status: string;
  currentPeriodEnd: string;
  crmApiUrl?: string;
}

export const SubscribeButton: React.FC<SubscribeButtonProps> = ({
  tenantId,
  priceId = 'price_1U3CjSFReYuSySfNQ5U1EQUV',
  subscription_status = 'INACTIVE',
  currentPeriodEnd,
  crmApiUrl = process.env.NEXT_PUBLIC_CRM_API_URL || '',
}) => {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(subscription_status);
  const [periodEnd, setPeriodEnd] = useState(currentPeriodEnd);

  const STRIPE_SERVICE_URL =
    process.env.NEXT_PUBLIC_STRIPE_SERVICE_URL ||
    'https://paymentsmicroservice.onrender.com';
  const isPro = status?.toUpperCase() === 'ACTIVE';
  const t = useTranslations('Clients');

  useEffect(() => {
    setStatus(subscription_status);
  }, [subscription_status]);

  useEffect(() => {
    setPeriodEnd(currentPeriodEnd);
  }, [currentPeriodEnd]);

  useEffect(() => {
    if (!crmApiUrl || !tenantId) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${crmApiUrl}/api/tenants/${tenantId}`, {
          headers: { 'X-Tenant': tenantId },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        if (data.subscription_status) setStatus(data.subscription_status);
        if (data.current_period_end) setPeriodEnd(data.current_period_end);
      } catch (err) {
        console.error('Failed to load tenant subscription status:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [crmApiUrl, tenantId]);

  const handleSubscribe = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${STRIPE_SERVICE_URL}/api/v1/subscriptions/create-checkout-session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenantId,
        },
        body: JSON.stringify({
          price_id: priceId,
          success_url: `${window.location.origin}/${tenantId}/mypage`,
          cancel_url: `${window.location.origin}/dashboard?payment=cancelled`,
        }),
      });

      const data = await response.json();
      if (data.checkout_url) {
        window.location.href = data.checkout_url;
        //subscriptionStatus
      }
    } catch (err) {
      console.error('Checkout error:', err);
    } finally {
      setLoading(false);
    }
  };

  // If the tenant is already active, render a badge or portal button instead of "Subscribe"
  if ((new Date(currentPeriodEnd) >= new Date()) && isPro) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ 
          padding: '6px 12px', 
          backgroundColor: '#e6fffa', 
          color: '#234e52', 
          borderRadius: '16px', 
          fontSize: '13px', 
          fontWeight: 'bold',
          border: '1px solid #38b2ac' 
        }}>
          ✨ {t("proActive")}
        </span>
        {currentPeriodEnd && (
          <span style={{ fontSize: '12px', color: '#666' }}>
            {t("renews")}: {new Date(currentPeriodEnd).toLocaleDateString()}
          </span>
        )}
      </div>
    );
  }

  // Active / Unpaid tenant view
  return (
    <button
      onClick={handleSubscribe}
      disabled={loading}
      style={{
        padding: '10px 18px',
        backgroundColor: '#635BFF',
        color: '#fff',
        border: 'none',
        borderRadius: '6px',
        fontWeight: 'bold',
        cursor: loading ? 'not-allowed' : 'pointer',
      }}
    >
      {loading ? t("openCheck") : t("upgrade")}
    </button>
  );
};

export default SubscribeButton;