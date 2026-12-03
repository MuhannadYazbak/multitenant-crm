"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Client } from "../../types/client";
import { fetchAllClients, createClient, deleteClient } from "@/app/lib/api";
import Navbar from "@/app/components/Navbar";
import DashboardStatsWidget from "@/app/components/DashBoardStats";
import SubsribeButton from "@/app/components/SubscriptionBtn";
import { useTranslations } from "next-intl";

export default function Home() {
    const [client, setClient] = useState<Client>({
        name: "",
        phone: "",
        email: "",
        address: "",
    });
    const [clients, setClients] = useState<Client[]>([]);
    const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
    const [searchQuery, setSearchQuery] = useState("");
    const [isAddClientOpen, setIsAddClientOpen] = useState(false);
    const [isManager, setIsManager] = useState(false);
    const [subscriptionStatus, setSubscriptionStatus] = useState<string | undefined>(undefined);
    const [currentPeriodEnd, setCurrentPeriodEnd] = useState<string | undefined>(undefined);

    const router = useRouter();
    const params = useParams();
    const tenant = params.tenant as string;
    const [customFields, setCustomFields] = useState<{ key: string; value: string }[]>([]);
    const tCommon = useTranslations("Common");
    const t = useTranslations("Clients");

    useEffect(() => {
        const API_BASE = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_BASE_API_URL || "";

        if (API_BASE) {
            fetch(`${API_BASE}/api/tenants/${encodeURIComponent(tenant)}`, {
                headers: { "X-Tenant": tenant },
                cache: "no-store",
            })
                .then((res) => (res.ok ? res.json() : null))
                .then((tenantData) => {
                    if (!tenantData) return;
                    if (tenantData.subscription_status) {
                        setSubscriptionStatus(tenantData.subscription_status);
                    }
                    if (tenantData.current_period_end) {
                        setCurrentPeriodEnd(tenantData.current_period_end);
                    }
                })
                .catch((err) => console.error("Failed to fetch tenant subscription status:", err));
        }
        // Check user role from localStorage
        const rawUserData = localStorage.getItem("user_data");
        if (rawUserData) {
            try {
                const user = JSON.parse(rawUserData);
                const roles: string[] = user.roles?.map((r: any) => r.name) || [];
                if (roles.includes("Manager") || roles.includes("Admin")) {
                    setIsManager(true);
                }
            } catch (err) {
                console.error("Failed to parse user_data from localStorage:", err);
            }
        }
    }, []);

    const addCustomField = () => {
        setCustomFields([...customFields, { key: "", value: "" }]);
    };

    const removeCustomField = (index: number) => {
        setCustomFields(customFields.filter((_, i) => i !== index));
    };

    const handleCustomFieldChange = (index: number, field: "key" | "value", text: string) => {
        const updated = [...customFields];
        updated[index][field] = text;
        setCustomFields(updated);
    };

    const handleAddClient = async (e: React.FormEvent) => {
        e.preventDefault();

        const customFieldsObject = customFields.reduce((acc, curr) => {
            if (curr.key.trim()) {
                acc[curr.key.trim()] = curr.value.trim();
            }
            return acc;
        }, {} as Record<string, string>);

        const payload = {
            name: client.name.trim(),
            phone: client.phone.trim(),
            email: client.email.trim(),
            address: client.address?.trim() || null,
            status: "active",
            custom_fields: customFieldsObject,
        };

        try {
            await createClient(tenant, payload);
            const updatedClients = await fetchAllClients(tenant);
            setClients(updatedClients);

            setClient({ name: "", phone: "", email: "", address: "" });
            setCustomFields([]);
            setIsAddClientOpen(false);
        } catch (error: any) {
            console.error("Failed to post new client:", error);
        }
    };

    const filteredClients = useMemo(() => {
        if (!searchQuery.trim()) return clients;

        const query = searchQuery.toLowerCase();

        return clients.filter((c) => {
            const matchesStandard =
                c.name?.toLowerCase().includes(query) ||
                c.email?.toLowerCase().includes(query) ||
                c.phone?.toLowerCase().includes(query) ||
                c.address?.toLowerCase().includes(query);

            if (matchesStandard) return true;
            if (c.custom_fields && typeof c.custom_fields === "object") {
                return Object.entries(c.custom_fields).some(
                    ([key, value]) =>
                        key.toLowerCase().includes(query) ||
                        String(value).toLowerCase().includes(query)
                );
            }

            return false;
        });
    }, [clients, searchQuery]);

    useEffect(() => {
        if (!tenant || tenant === "undefined" || tenant === "null") return;

        fetchAllClients(tenant)
            .then((data) => {
                setClients(data);
            })
            .catch((error) => {
                console.error("Error communicating with Python backend:", error);
            });
    }, [tenant]);

    useEffect(() => {
        setFormErrors({});
    }, [client]);

    const STRIPE_PRO_PRICE_ID = 'price_1U3CjSFReYuSySfNQ5U1EQUV';

    return (
        <div className="min-h-screen bg-slate-50 overflow-x-hidden">
            <div className="flex flex-col">
                <div className="flex flex-col space-y-3">
                    <Navbar tenantName={tenant} />
                    <DashboardStatsWidget tenant={tenant} />
                </div>
                <div className="px-3 sm:px-6 py-2">
                    {isManager &&(
                    <SubsribeButton tenantId={tenant} priceId={STRIPE_PRO_PRICE_ID} subscription_status={subscriptionStatus} currentPeriodEnd={currentPeriodEnd} />)}
                    {/* <button className="bg-sky-200 hover:bg-sky-400 shadow-s">Upgrade to Pro</button> */}
                </div>
            </div>

            {/* SEARCH & ACTION BAR */}
            <div className="px-3 sm:px-6 mb-3">
                <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                    <div className="flex-1 min-w-0">
                        <input
                            type="text"
                            placeholder={t("searchPlaceholder")}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full px-3.5 py-2 text-sm bg-white border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-gray-800"
                        />
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                        <button
                            onClick={() => setIsAddClientOpen(!isAddClientOpen)}
                            className={`flex-1 sm:flex-initial px-4 py-2 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${isAddClientOpen
                                ? "bg-gray-200 text-gray-700 hover:bg-gray-300"
                                : "bg-blue-600 text-white hover:bg-blue-700"
                                }`}
                        >
                            {isAddClientOpen ? "X " + tCommon("close") : "➕ " + t("addClient")}
                        </button>

                        {/* Manager Only Button */}
                        {isManager && (
                            <Link
                                href={`/${tenant}/mypage/users`}
                                className="flex-1 sm:flex-initial px-4 py-2 text-sm bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm whitespace-nowrap"
                            >
                                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                </svg>
                                {t("manageTeam")}
                            </Link>
                        )}
                    </div>
                </div>
            </div>

            {/* ADD CLIENT FORM */}
            {isAddClientOpen && (
                <div className="px-3 sm:px-6 mb-4">
                    <div className="max-w-md mx-auto p-4 sm:p-6 bg-white rounded-xl border shadow-sm space-y-4">
                        <form className="space-y-3.5 text-sm" onSubmit={handleAddClient}>
                            <div className="flex flex-col gap-1">
                                <label className="font-medium text-gray-700">{t("name")}</label>
                                <input
                                    suppressHydrationWarning
                                    className={`w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 ${formErrors.name ? "border-red-500 bg-red-50" : "border-gray-300"}`}
                                    placeholder={t("namePlaceholder")}
                                    type="text"
                                    value={client.name}
                                    onChange={(e) => setClient({ ...client, name: e.target.value })}
                                />
                                {formErrors.name && (
                                    <p className="text-[11px] text-red-500">{formErrors.name}</p>
                                )}
                            </div>

                            <div className="flex flex-col gap-1">
                                <label className="font-medium text-gray-700">{t("phone")}</label>
                                <input
                                    suppressHydrationWarning
                                    className={`w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 ${formErrors.phone ? "border-red-500 bg-red-50" : "border-gray-300"}`}
                                    placeholder={t("phonePlaceholder")}
                                    type="text"
                                    value={client.phone}
                                    onChange={(e) => setClient({ ...client, phone: e.target.value })}
                                />
                                {formErrors.phone && (
                                    <p className="text-[11px] text-red-500">{formErrors.phone}</p>
                                )}
                            </div>

                            <div className="flex flex-col gap-1">
                                <label className="font-medium text-gray-700">{t("email")}</label>
                                <input
                                    suppressHydrationWarning
                                    className={`w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 ${formErrors.email ? "border-red-500 bg-red-50" : "border-gray-300"}`}
                                    placeholder={t("emailPlaceholder")}
                                    type="text"
                                    value={client.email}
                                    onChange={(e) => setClient({ ...client, email: e.target.value })}
                                />
                                {formErrors.email && (
                                    <p className="text-[11px] text-red-500">{formErrors.email}</p>
                                )}
                            </div>

                            <div className="flex flex-col gap-1">
                                <label className="font-medium text-gray-700">{t("address")}</label>
                                <input
                                    suppressHydrationWarning
                                    className={`w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 ${formErrors.address ? "border-red-500 bg-red-50" : "border-gray-300"}`}
                                    placeholder={t("addressPlaceholder")}
                                    type="text"
                                    value={client.address}
                                    onChange={(e) => setClient({ ...client, address: e.target.value })}
                                />
                                {formErrors.address && (
                                    <p className="text-[11px] text-red-500">{formErrors.address}</p>
                                )}
                            </div>

                            <div className="space-y-2 pt-2 border-t border-slate-200">
                                <div className="flex justify-between items-center">
                                    <label className="text-xs font-bold text-slate-600 uppercase">
                                        {t("customFields")}
                                    </label>
                                    <button
                                        type="button"
                                        onClick={addCustomField}
                                        className="text-xs text-blue-600 hover:underline font-semibold"
                                    >
                                        {t("addField")}
                                    </button>
                                </div>

                                {customFields.map((field, index) => (
                                    <div key={index} className="flex gap-2 items-center">
                                        <input
                                            type="text"
                                            placeholder={t("fieldNamePlaceholder")}
                                            value={field.key}
                                            onChange={(e) => handleCustomFieldChange(index, "key", e.target.value)}
                                            className="w-1/2 min-w-0 text-xs border border-slate-300 rounded-lg p-2"
                                        />
                                        <input
                                            type="text"
                                            placeholder={t("fieldValuePlaceholder")}
                                            value={field.value}
                                            onChange={(e) => handleCustomFieldChange(index, "value", e.target.value)}
                                            className="w-1/2 min-w-0 text-xs border border-slate-300 rounded-lg p-2"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => removeCustomField(index)}
                                            className="text-red-500 text-sm font-bold px-1.5 hover:text-red-700 shrink-0"
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))}
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2 pt-2">
                                <button
                                    suppressHydrationWarning
                                    type="submit"
                                    className="flex-1 bg-blue-600 text-white hover:bg-blue-700 py-2 px-4 rounded-lg font-medium transition"
                                >
                                    {t("submit")}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsAddClientOpen(false)}
                                    className="py-2 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg border border-gray-300 transition"
                                >
                                    {tCommon("cancel")}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* CLIENTS LIST: MOBILE CARD STACK (< md) & DESKTOP TABLE (>= md) */}
            <div className="px-3 sm:px-6 pb-6">
                <div className="w-full max-w-4xl mx-auto">
                    {/* MOBILE VIEW (< 768px) */}
                    <div className="md:hidden space-y-3 max-h-[28rem] overflow-y-auto">
                        {filteredClients?.length === 0 ? (
                            <div className="bg-white border rounded-xl p-6 text-center text-sm text-gray-400 shadow-sm">
                                {t("noClients")}
                            </div>
                        ) : (
                            filteredClients?.map((c, index) => (
                                <div
                                    key={c.id || c.email || index}
                                    className="bg-white border rounded-xl p-4 shadow-sm space-y-2.5 text-sm"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold text-slate-900 break-words">{c.name}</p>
                                            {c.email && (
                                                <p className="text-xs text-slate-500 break-all">{c.email}</p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                className="bg-green-500 hover:bg-green-600 text-white px-2.5 py-1 rounded text-xs font-medium transition"
                                                onClick={() => router.push(`/${tenant}/mypage/${encodeURIComponent(c.name)}`)}
                                            >
                                                {tCommon("Show")}
                                            </button>
                                            <button
                                                className="bg-red-500 hover:bg-red-600 text-white px-2.5 py-1 rounded text-xs font-medium transition"
                                                onClick={async () => {
                                                    if (!c.id) return;

                                                    if (confirm(`Are you sure you want to remove ${c.name}?`)) {
                                                        try {
                                                            await deleteClient(tenant, c.id);
                                                            setClients((prev) => prev.filter((client) => client.id !== c.id));
                                                        } catch (err) {
                                                            console.error("Failed to delete client:", err);
                                                            alert("Could not delete client. Please try again.");
                                                        }
                                                    }
                                                }}
                                            >
                                                {tCommon("Delete")}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="pt-2 border-t text-xs text-slate-600 space-y-1">
                                        {c.phone && (
                                            <p><span className="font-medium text-slate-800">{t("phone")}:</span> {c.phone}</p>
                                        )}
                                        {c.address && (
                                            <p className="break-words">
                                                <span className="font-medium text-slate-800">{t("address")}:</span> {c.address}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* DESKTOP / TABLET VIEW (>= 768px) */}
                    <div className="hidden md:block max-h-72 overflow-y-auto overflow-x-auto border rounded-lg shadow-sm bg-white">
                        <table className="w-full text-left border-collapse">
                            <thead className="sticky top-0 bg-slate-100 z-10 border-b">
                                <tr className="text-[11px] font-bold text-slate-600">
                                    <th className="p-3 text-center whitespace-nowrap">{t("actions")}</th>
                                    <th className="p-3 text-center whitespace-nowrap">{t("name")}</th>
                                    <th className="p-3 text-center whitespace-nowrap">{t("phone")}</th>
                                    <th className="p-3 text-center whitespace-nowrap">{t("email")}</th>
                                    <th className="p-3 text-center whitespace-nowrap">{t("address")}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y text-xs">
                                {filteredClients?.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="text-center p-6 text-gray-400">
                                            {t("noClients")}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredClients?.map((c, index) => (
                                        <tr
                                            key={c.id || c.email || index}
                                            className="hover:bg-slate-50 transition-colors"
                                        >
                                            <td className="text-center py-3 px-4 text-gray-700 whitespace-nowrap">
                                                <div className="flex justify-center gap-2">
                                                    <button
                                                        className="bg-green-500 hover:bg-green-600 text-white px-2.5 py-1 rounded text-xs font-medium transition"
                                                        onClick={() => router.push(`/${tenant}/mypage/${encodeURIComponent(c.name)}`)}
                                                    >
                                                        {tCommon("Show")}
                                                    </button>
                                                    <button
                                                        className="bg-red-500 hover:bg-red-600 text-white px-2.5 py-1 rounded text-xs font-medium transition"
                                                        onClick={async () => {
                                                            if (!c.id) return;

                                                            if (confirm(`Are you sure you want to remove ${c.name}?`)) {
                                                                try {
                                                                    await deleteClient(tenant, c.id);
                                                                    setClients((prev) => prev.filter((client) => client.id !== c.id));
                                                                } catch (err) {
                                                                    console.error("Failed to delete client:", err);
                                                                    alert("Could not delete client. Please try again.");
                                                                }
                                                            }
                                                        }}
                                                    >
                                                        {tCommon("Delete")}
                                                    </button>
                                                </div>
                                            </td>
                                            <td className="text-center py-3 px-4 text-gray-700">{c.name}</td>
                                            <td className="text-center py-3 px-4 text-gray-700">{c.phone}</td>
                                            <td className="text-center py-3 px-4 text-gray-700">{c.email}</td>
                                            <td className="text-center py-3 px-4 text-gray-700">{c.address}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}