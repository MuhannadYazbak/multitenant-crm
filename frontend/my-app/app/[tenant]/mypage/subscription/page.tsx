'use client'

import { useState } from "react"
import { useTranslations } from "next-intl"
import Navbar from "@/app/components/Navbar";
import { useParams, useRouter } from "next/navigation";
import { PermissionGate } from "@/app/components/PermissionGate";

export default function Subscription() {
    const tCommon = useTranslations("Common");
    const t = useTranslations("Subscription");
    const [duration, setDuration] = useState(1);
    const params = useParams();
    const router = useRouter();
    const tenant = params?.tenant as string;
    const price = 29;
    const STRIPE_SERVICE_URL =
        process.env.NEXT_PUBLIC_STRIPE_SERVICE_URL ||
        "https://paymentsmicroservice.onrender.com";

    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const submit = async () => {
        if (!tenant) return;
        setSubmitting(true);
        setErrorMsg(null);

        try {
            const response = await fetch(
                `${STRIPE_SERVICE_URL}/api/v1/subscriptions/create-checkout-session`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "X-Tenant-ID": tenant,
                    },
                    body: JSON.stringify({
                        price_id: "price_1U3CjSFReYuSySfNQ5U1EQUV",
                        duration_months: duration,
                        success_url: `${window.location.origin}/${tenant}/mypage`,
                        cancel_url: `${window.location.origin}/${tenant}/mypage/subscription?payment=cancelled`,
                    }),
                }
            );

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data?.detail || "Failed to start checkout session.");
            }

            if (data.checkout_url) {
                window.location.href = data.checkout_url;
            } else {
                throw new Error("Checkout URL was not returned.");
            }
        } catch (err: any) {
            setErrorMsg(err?.message || "Something went wrong starting checkout.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="bg-slate-50 min-h-screen overflow-x-hidden">
            <Navbar tenantName={tenant} />
            <PermissionGate permission="billing:write" fallback={
                <div className="flex flex-col justify-center items-center p-3 sm:p-6 max-w-7xl mx-auto">
                    <span className="text-red-400 bg-red-950/30 border border-red-800 p-4 rounded-lg text-sm">{t("notAuthorized")}</span>
                    <button suppressHydrationWarning className="mt-2 bg-sky-200 hover:bg-sky-400 shadow-md rounded" onClick={() => router.back()}>{tCommon("back")}</button>
                </div>
            }>
                <div className="flex flex-col justify-center items-center p-3 sm:p-6 max-w-7xl mx-auto">
                    <h2 className="font-semibold">{t("title")}</h2>
                    <div className="flex flex-row gap-2">
                        <span className="text-indigo-300">{t("span")}: </span>
                        <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}
                            className="border-solid text-indigo-300 hover:bg-black">
                            <option value={1}>{t("1")}</option>
                            <option value={3}>{t("3")}</option>
                            <option value={6}>{t("6")}</option>
                            <option value={12}>{t("12")}</option>
                        </select>
                    </div>

                    <div className="flex flex-col gap-3">
                        <span>{t("price")}: {duration * price}</span>
                        {errorMsg && <p className="text-red-500 text-sm">{errorMsg}</p>}
                        <button
                            suppressHydrationWarning
                            disabled={submitting}
                            className="bg-green-200 hover:bg-green-400 shadow-md rounded disabled:opacity-50"
                            onClick={submit}
                        >
                            {submitting ? tCommon("loading") : tCommon("save")}
                        </button>
                        <button suppressHydrationWarning className="bg-sky-200 hover:bg-sky-400 shadow-md rounded" onClick={() => router.back()}>{tCommon("back")}</button>
                    </div>
                </div>
            </PermissionGate>
        </div>
    )
}