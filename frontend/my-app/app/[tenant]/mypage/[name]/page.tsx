"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Client } from "@/app/types/client";
import {
    fetchClientDetails,
    createClientVehicle,
    createClientProperty,
    fetchClientVehicles,
    fetchClientProperties,
    deleteVehicle,
    deleteProperty,
    createClientEvidence,
    fetchClientEvidences,
    deleteEvidence,
    fetchClientWitnesses,
    createClientWitness,
    deleteWitness
} from "@/app/lib/api";
import Navbar from "@/app/components/Navbar";
import InsurancePolicies from "@/app/components/InsurancePolicies";
import LegalCases from "@/app/components/LegalCases";
import TabsSection from "@/app/components/TabsSections";
import { VehicleData, VehicleResponse } from "@/app/types/vehicle";
import { PropertyData, PropertyResponse } from "@/app/types/property";
import { EvidenceData, EvidenceResponse } from "@/app/types/evidence";
import { WitnessData, WitnessResponse } from "@/app/types/witness";
import VehicleModal from "@/app/components/VehicleWindow";
import PropertyModal from "@/app/components/PropertyWindow";
import EvidenceModal from "@/app/components/EvidenceWindow";
import WitnessModal from "@/app/components/WitnessWindow";
import { apiFetch } from "@/app/lib/api";
import { PermissionGate } from "@/app/components/PermissionGate";
import { useTranslations } from "next-intl";

export default function ClientDetailPage() {
    const params = useParams();
    const router = useRouter();
    const t = useTranslations("Clients");
    const tCommon = useTranslations("Common");
    const tTabs = useTranslations("Tabs");
    const rawClientName = params?.name as string;
    const clientName = rawClientName ? decodeURIComponent(rawClientName) : "";
    const tenant = params?.tenant as string;
    const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const [client, setClient] = useState<Client | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Dynamic Tab State
    const [activeTab, setActiveTab] = useState<string>("cases");

    // Insurance & Legal Assets State
    const [vehicles, setVehicles] = useState<VehicleResponse[]>([]);
    const [properties, setProperties] = useState<PropertyResponse[]>([]);
    const [evidences, setEvidences] = useState<EvidenceResponse[]>([]);
    const [witnesses, setWitnesses] = useState<WitnessResponse[]>([]);

    // Edit state
    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState<any>({});
    const [newFieldKey, setNewFieldKey] = useState("");
    const [newFieldValue, setNewFieldValue] = useState("");
    const [saving, setSaving] = useState(false);

    // Modal controls
    const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);
    const [isPropertyModalOpen, setIsPropertyModalOpen] = useState(false);
    const [isEvidenceModalOpen, setIsEvidenceModalOpen] = useState(false);
    const [isWitnessModalOpen, setIsWitnessModalOpen] = useState(false);

    // Tenant vertical type
    const initialTenantType = tenant === "company-c" ? "legal" : tenant === "company-a" ? "insurance" : "general";
    const [tenantType, setTenantType] = useState<string | null>(initialTenantType);

    useEffect(() => {
        if (!tenant || !clientName) return;

        setLoading(true);
        setError(null);

        fetchClientDetails(tenant, clientName)
            .then(async (clientData) => {
                setClient(clientData);

                setEditForm({
                    name: clientData.name,
                    phone: clientData.phone,
                    email: clientData.email,
                    address: clientData.address || "",
                    custom_fields: clientData.custom_fields || {},
                });

                // Detect Tenant Type
                let currentTenantType = initialTenantType;
                try {
                    const res = await fetch(`${API_BASE_URL}/api/tenants/${tenant}`);
                    if (res.ok) {
                        const tenantData = await res.json();
                        if (tenantData?.tenant_type) currentTenantType = tenantData.tenant_type;
                    }
                } catch {
                    // Fall back to default URL check
                }
                setTenantType(currentTenantType);

                // Set default active tab according to vertical
                if (currentTenantType === "insurance") setActiveTab("policies");
                if (currentTenantType === "legal") setActiveTab("cases");

                // Fetch Insurance assets if applicable
                if (currentTenantType === "insurance" && clientData.id) {
                    try {
                        const [fetchedVehicles, fetchedProperties] = await Promise.all([
                            fetchClientVehicles(tenant, clientData.id),
                            fetchClientProperties(tenant, clientData.id)
                        ]);
                        setVehicles(fetchedVehicles);
                        setProperties(fetchedProperties);
                    } catch (assetErr) {
                        console.error("Error loading insurance sub-resources:", assetErr);
                    }
                }

                // Fetch Legal assets if applicable
                if (currentTenantType === "legal" && clientData.id) {
                    try {
                        const [fetchedEvidences, fetchedWitnesses] = await Promise.all([
                            fetchClientEvidences(tenant, clientData.id),
                            fetchClientWitnesses(tenant, clientData.id)
                        ]);
                        setEvidences(fetchedEvidences);
                        setWitnesses(fetchedWitnesses);
                    } catch (assetErr) {
                        console.error("Error loading legal sub-resources:", assetErr);
                    }
                }
            })
            .catch((err) => {
                console.error("Error loading client profile:", err);
                setError(`Could not find client details for "${clientName}".`);
            })
            .finally(() => {
                setLoading(false);
            });
    }, [tenant, clientName]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!client?.id) return;
        setSaving(true);

        try {
            // apiFetch automatically handles base URL, Authorization header, and JSON parsing
            const updatedClient = await apiFetch<Client>(`/api/clients/${client.id}/`, {
                method: "PUT",
                headers: {
                    "X-Tenant": tenant,
                },
                body: JSON.stringify(editForm),
            });

            setClient(updatedClient);
            setIsEditing(false);
        } catch (err: any) {
            console.error("Save error:", err);
            alert(err.message || "Failed to save client profile.");
        } finally {
            setSaving(false);
        }
    };
    const handleAddCustomField = () => {
        if (!newFieldKey.trim()) return;

        setEditForm((prev: any) => ({
            ...prev,
            custom_fields: {
                ...(prev.custom_fields || {}),
                [newFieldKey.trim()]: newFieldValue.trim(),
            },
        }));

        setNewFieldKey("");
        setNewFieldValue("");
    };

    const handleRemoveCustomField = (keyToRemove: string) => {
        const updated = { ...editForm.custom_fields };
        delete updated[keyToRemove];
        setEditForm({ ...editForm, custom_fields: updated });
    };

    // VEHICLE HANDLERS
    const handleAddVehicle = async (newVehicle: VehicleData) => {
        if (!client?.id) return;
        try {
            const createdVehicle = await createClientVehicle(tenant, client.id, newVehicle);
            setVehicles((prev) => [...prev, createdVehicle]);
            setIsVehicleModalOpen(false);
        } catch (error: any) {
            console.error("Failed to add vehicle:", error);
            alert(error.message || "Failed to add vehicle");
        }
    };

    const handleDeleteVehicle = async (vehicleId: string) => {
        if (!confirm("Are you sure you want to delete this vehicle?")) return;
        try {
            await deleteVehicle(tenant, vehicleId);
            setVehicles((prev) => prev.filter((v) => v.id !== vehicleId));
        } catch (error: any) {
            alert(error.message || "Failed to delete vehicle");
        }
    };

    // PROPERTY HANDLERS
    const handleAddProperty = async (newProperty: PropertyData) => {
        if (!client?.id) return;
        try {
            const createdProperty = await createClientProperty(tenant, client.id, newProperty);
            setProperties((prev) => [...prev, createdProperty]);
            setIsPropertyModalOpen(false);
        } catch (error: any) {
            console.error("Failed to add property:", error);
            alert(error.message || "Failed to add property");
        }
    };

    const handleDeleteProperty = async (propertyId: string) => {
        if (!confirm("Are you sure you want to delete this property?")) return;
        try {
            await deleteProperty(tenant, propertyId);
            setProperties((prev) => prev.filter((p) => p.id !== propertyId));
        } catch (error: any) {
            alert(error.message || "Failed to delete property");
        }
    };

    // WITNESS HANDLERS
    const handleAddWitness = async (newWitness: WitnessData) => {
        if (!client?.id) return;
        try {
            const createdWitness = await createClientWitness(tenant, client.id, newWitness);
            setWitnesses((prev) => [...prev, createdWitness]);
            setIsWitnessModalOpen(false);
        } catch (error: any) {
            console.error("Failed to add witness:", error);
            alert(error.message || "Failed to add witness");
        }
    };

    const handleDeleteWitness = async (witnessId: string) => {
        if (!confirm("Are you sure you want to delete this witness?")) return;
        try {
            await deleteWitness(tenant, witnessId);
            setWitnesses((prev) => prev.filter((w) => w.id !== witnessId));
        } catch (error: any) {
            alert(error.message || "Failed to delete witness");
        }
    };

    // EVIDENCE HANDLERS
    const handleAddEvidence = async (newEvidence: EvidenceData) => {
        if (!client?.id) return;
        try {
            const createdEvidence = await createClientEvidence(tenant, client.id, newEvidence);
            setEvidences((prev) => [...prev, createdEvidence]);
            setIsEvidenceModalOpen(false);
        } catch (error: any) {
            console.error("Failed to add evidence:", error);
            alert(error.message || "Failed to add evidence");
        }
    };

    const handleDeleteEvidence = async (evidenceId: string) => {
        if (!confirm("Are you sure you want to delete this evidence?")) return;
        try {
            await deleteEvidence(tenant, evidenceId);
            setEvidences((prev) => prev.filter((ev) => ev.id !== evidenceId));
        } catch (error: any) {
            alert(error.message || "Failed to delete evidence");
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 overflow-x-hidden">
            <Navbar tenantName={tenant} />

            <div className="p-3 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto">
                {/* TOP BAR */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <button
                        suppressHydrationWarning
                        onClick={() => router.back()}
                        className="bg-sky-500 text-white px-3 py-1.5 rounded hover:bg-sky-600 transition text-sm font-medium shrink-0"
                    >
                        ← {tCommon("back")}
                    </button>

                    {client && (
                        <PermissionGate permission="clients:write">
                            <button
                                onClick={() => setIsEditing(!isEditing)}
                                className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded text-sm font-medium transition shrink-0"
                            >
                                {isEditing ? tCommon("cancel") : "✏️ "+ t("editClient")}
                            </button>
                        </PermissionGate>
                    )}
                </div>

                <h1 id="clientProfile" className="text-xl sm:text-2xl font-bold text-slate-800">
                    {t("clientProfile")}
                </h1>

                {loading ? (
                    <p className="text-gray-500 text-sm sm:text-base">Loading profile details...</p>
                ) : error ? (
                    <p className="text-red-500 text-sm sm:text-base">{error}</p>
                ) : client ? (
                    /* DYNAMIC GRID LAYOUT */
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-start">

                        {/* COLUMN 1: Client Details / Edit Form */}
                        <div className="lg:col-span-1 p-4 sm:p-6 bg-white border rounded-xl shadow-sm space-y-4 min-w-0">
                            {!isEditing ? (
                                /* READ ONLY VIEW */
                                <div className="flex flex-col items-center space-y-3 min-w-0">
                                    <img
                                        alt="client profile"
                                        src="https://img.magnific.com/free-vector/blue-circle-with-white-user_78370-4707.jpg?semt=ais_hybrid&w=740&q=80"
                                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-full shrink-0"
                                    />
                                    <h2
                                        id="clientName"
                                        className="text-lg sm:text-xl font-bold text-gray-800 text-center break-words max-w-full"
                                    >
                                        {client.name}
                                    </h2>
                                    <div className="w-full space-y-2 text-sm text-gray-700 pt-2 border-t break-words">
                                        <p><strong>{t("phone")}:</strong> {client.phone}</p>
                                        <p className="break-all"><strong>{t("email")}:</strong> {client.email}</p>
                                        <p><strong>{t("address")}:</strong> {client.address || "N/A"}</p>
                                    </div>

                                    {client.custom_fields && Object.keys(client.custom_fields).length > 0 && (
                                        <div className="w-full pt-3 border-t text-left space-y-1.5">
                                            <p className="font-semibold text-xs text-gray-500 uppercase">
                                                {t("additional")}
                                            </p>
                                            {Object.entries(client.custom_fields).map(([key, value]) => (
                                                <div key={key} className="text-sm flex justify-between items-start gap-3 py-0.5">
                                                    <span className="capitalize text-gray-600 shrink-0">{key}:</span>
                                                    <span className="font-medium text-gray-900 text-right break-words min-w-0">
                                                        {String(value)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                /* EDIT FORM VIEW */
                                <form onSubmit={handleSave} className="space-y-4 text-sm">
                                    <div>
                                        <label className="block text-gray-700 font-semibold mb-1">{t("name")}</label>
                                        <input
                                            type="text"
                                            value={editForm.name}
                                            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                            className="w-full p-2 border rounded-md"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-gray-700 font-semibold mb-1">{t("phone")}</label>
                                        <input
                                            type="text"
                                            value={editForm.phone}
                                            onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                                            className="w-full p-2 border rounded-md"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-gray-700 font-semibold mb-1">{t("email")}</label>
                                        <input
                                            type="email"
                                            value={editForm.email}
                                            onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                                            className="w-full p-2 border rounded-md"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-gray-700 font-semibold mb-1">{t("address")}</label>
                                        <input
                                            type="text"
                                            value={editForm.address}
                                            onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                                            className="w-full p-2 border rounded-md"
                                        />
                                    </div>

                                    {/* Custom Fields Editor */}
                                    <div className="pt-3 border-t space-y-2">
                                        <p className="font-semibold text-xs text-gray-500 uppercase">{t("customFields")}</p>
                                        {Object.entries(editForm.custom_fields || {}).map(([key, value]) => (
                                            <div key={key} className="flex gap-2 items-center">
                                                <span className="w-24 sm:w-1/3 font-medium text-gray-600 truncate shrink-0">
                                                    {key}:
                                                </span>
                                                <input
                                                    type="text"
                                                    value={String(value)}
                                                    onChange={(e) =>
                                                        setEditForm({
                                                            ...editForm,
                                                            custom_fields: {
                                                                ...editForm.custom_fields,
                                                                [key]: e.target.value,
                                                            },
                                                        })
                                                    }
                                                    className="flex-1 min-w-0 p-1.5 border rounded"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveCustomField(key)}
                                                    className="text-red-500 hover:text-red-700 px-1.5 py-1 font-bold shrink-0"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}

                                        <div className="flex flex-col sm:flex-row gap-2 pt-2">
                                            <input
                                                type="text"
                                                placeholder={t("fieldNamePlaceholder")}
                                                value={newFieldKey}
                                                onChange={(e) => setNewFieldKey(e.target.value)}
                                                className="w-full sm:w-1/2 p-1.5 border rounded text-xs"
                                            />
                                            <div className="flex gap-2 w-full sm:w-1/2">
                                                <input
                                                    type="text"
                                                    placeholder={t("fieldValuePlaceholder")}
                                                    value={newFieldValue}
                                                    onChange={(e) => setNewFieldValue(e.target.value)}
                                                    className="flex-1 min-w-0 p-1.5 border rounded text-xs"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleAddCustomField}
                                                    className="bg-blue-50 hover:bg-blue-100 text-blue-600 px-2.5 py-1.5 rounded text-xs font-semibold shrink-0"
                                                >
                                                    {t("addField")}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold text-sm transition disabled:opacity-50"
                                    >
                                        {saving ? tCommon("saving") : tCommon("save")}
                                    </button>
                                </form>
                            )}
                        </div>

                        {/* COLUMN 2: TABBED MODULES */}
                        {client.id !== undefined && (
                            <div className="lg:col-span-2 bg-white border rounded-xl shadow-sm p-4 sm:p-6 space-y-4 min-w-0">

                                {/* TAB NAVIGATION HEADER */}
                                <div className="flex overflow-x-auto border-b gap-1 sm:gap-2 text-xs sm:text-sm font-medium -mx-1 px-1">
                                    {tenantType === "insurance" && (
                                        <>
                                            <button
                                                onClick={() => setActiveTab("policies")}
                                                className={`pb-2.5 px-2.5 sm:px-3 border-b-2 transition whitespace-nowrap shrink-0 ${activeTab === "policies"
                                                    ? "border-blue-600 text-blue-600 font-semibold"
                                                    : "border-transparent text-gray-500 hover:text-gray-700"
                                                    }`}
                                            >
                                                {tTabs("policiesHead")}
                                            </button>
                                            <button
                                                onClick={() => setActiveTab("vehicles")}
                                                className={`pb-2.5 px-2.5 sm:px-3 border-b-2 transition whitespace-nowrap shrink-0 ${activeTab === "vehicles"
                                                    ? "border-blue-600 text-blue-600 font-semibold"
                                                    : "border-transparent text-gray-500 hover:text-gray-700"
                                                    }`}
                                            >
                                                {tTabs("vehiclesHead")} ({vehicles.length})
                                            </button>
                                            <button
                                                onClick={() => setActiveTab("properties")}
                                                className={`pb-2.5 px-2.5 sm:px-3 border-b-2 transition whitespace-nowrap shrink-0 ${activeTab === "properties"
                                                    ? "border-blue-600 text-blue-600 font-semibold"
                                                    : "border-transparent text-gray-500 hover:text-gray-700"
                                                    }`}
                                            >
                                                {tTabs("propertiesHead")} ({properties.length})
                                            </button>
                                        </>
                                    )}

                                    {tenantType === "legal" && (
                                        <>
                                            <button
                                                onClick={() => setActiveTab("cases")}
                                                className={`pb-2.5 px-2.5 sm:px-3 border-b-2 transition whitespace-nowrap shrink-0 ${activeTab === "cases"
                                                    ? "border-blue-600 text-blue-600 font-semibold"
                                                    : "border-transparent text-gray-500 hover:text-gray-700"
                                                    }`}
                                            >
                                                {tTabs("casesHead")}
                                            </button>
                                            <button
                                                onClick={() => setActiveTab("evidence")}
                                                className={`pb-2.5 px-2.5 sm:px-3 border-b-2 transition whitespace-nowrap shrink-0 ${activeTab === "evidence"
                                                    ? "border-blue-600 text-blue-600 font-semibold"
                                                    : "border-transparent text-gray-500 hover:text-gray-700"
                                                    }`}
                                            >
                                                {tTabs("evidenceHead")} ({evidences.length})
                                            </button>
                                            <button
                                                onClick={() => setActiveTab("witnesses")}
                                                className={`pb-2.5 px-2.5 sm:px-3 border-b-2 transition whitespace-nowrap shrink-0 ${activeTab === "witnesses"
                                                    ? "border-blue-600 text-blue-600 font-semibold"
                                                    : "border-transparent text-gray-500 hover:text-gray-700"
                                                    }`}
                                            >
                                                {tTabs("witnessHead")} ({witnesses.length})
                                            </button>
                                        </>
                                    )}

                                    <button
                                        onClick={() => setActiveTab("activity")}
                                        className={`pb-2.5 px-2.5 sm:px-3 border-b-2 transition whitespace-nowrap shrink-0 ${activeTab === "activity"
                                            ? "border-blue-600 text-blue-600 font-semibold"
                                            : "border-transparent text-gray-500 hover:text-gray-700"
                                            }`}
                                    >
                                        {tTabs("notesHead")}
                                    </button>
                                </div>

                                {/* TAB CONTENTS */}
                                <div className="pt-2 min-w-0">
                                    {/* 1. INSURANCE POLICIES TAB */}
                                    {tenantType === "insurance" && activeTab === "policies" && (
                                        <div className="overflow-x-auto">
                                            <InsurancePolicies tenant={tenant} clientId={client.id} />
                                        </div>
                                    )}

                                    {/* 2. VEHICLES TAB */}
                                    {tenantType === "insurance" && activeTab === "vehicles" && (
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-center gap-2">
                                                <h3 className="font-semibold text-gray-800 text-sm sm:text-base">
                                                    {tTabs("vehicles")}
                                                </h3>
                                                <button
                                                    id="addVehicleBtn"
                                                    onClick={() => setIsVehicleModalOpen(true)}
                                                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded font-medium transition shrink-0"
                                                >
                                                    {tTabs("addVehicle")}
                                                </button>
                                            </div>

                                            {vehicles.length === 0 ? (
                                                <p className="text-sm text-gray-500 py-4">{tTabs("noVehicles")}</p>
                                            ) : (
                                                <div className="divide-y border rounded-lg overflow-hidden text-sm">
                                                    {vehicles.map((v) => (
                                                        <div key={v.id} className="p-3 flex justify-between items-center gap-3 bg-white hover:bg-slate-50">
                                                            <div className="min-w-0 flex-1">
                                                                <p className="font-medium text-gray-900 break-words">
                                                                    {v.manufacturer} {v.model} ({v.year})
                                                                </p>
                                                                {v.plate_no && (
                                                                    <p className="text-xs text-gray-500 break-words">{tTabs("plateNo")}: {v.plate_no}</p>
                                                                )}
                                                            </div>
                                                            <button
                                                                onClick={() => handleDeleteVehicle(v.id)}
                                                                className="text-red-500 hover:text-red-700 text-xs font-semibold shrink-0 py-1 px-1.5"
                                                            >
                                                                {tCommon("Delete")}
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* 3. PROPERTIES TAB */}
                                    {tenantType === "insurance" && activeTab === "properties" && (
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-center gap-2">
                                                <h3 className="font-semibold text-gray-800 text-sm sm:text-base">
                                                    {tTabs("properties")}
                                                </h3>
                                                <button
                                                    id="addPropertyBtn"
                                                    onClick={() => setIsPropertyModalOpen(true)}
                                                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded font-medium transition shrink-0"
                                                >
                                                    {tTabs("addProperty")}
                                                </button>
                                            </div>

                                            {properties.length === 0 ? (
                                                <p className="text-sm text-gray-500 py-4">{tTabs("noProperties")}</p>
                                            ) : (
                                                <div className="divide-y border rounded-lg overflow-hidden text-sm">
                                                    {properties.map((p) => (
                                                        <div key={p.id} className="p-3 flex justify-between items-center gap-3 bg-white hover:bg-slate-50">
                                                            <div className="min-w-0 flex-1">
                                                                <p className="font-medium text-gray-900 break-words">
                                                                    {p.property_type} - {p.area} sq m
                                                                </p>
                                                                {p.address && (
                                                                    <p className="text-xs text-gray-500 break-words">{p.address}</p>
                                                                )}
                                                            </div>
                                                            <button
                                                                onClick={() => handleDeleteProperty(p.id)}
                                                                className="text-red-500 hover:text-red-700 text-xs font-semibold shrink-0 py-1 px-1.5"
                                                            >
                                                                {tCommon("Delete")}
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* 4. LEGAL CASES TAB */}
                                    {tenantType === "legal" && activeTab === "cases" && (
                                        <div className="overflow-x-auto">
                                            <LegalCases tenant={tenant} clientId={client.id} />
                                        </div>
                                    )}

                                    {/* 5. EVIDENCE TAB */}
                                    {tenantType === "legal" && activeTab === "evidence" && (
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-center gap-2">
                                                <h3 className="font-semibold text-gray-800 text-sm sm:text-base">
                                                    {tTabs("evidence")}
                                                </h3>
                                                <button
                                                    id="addEvidenceBtn"
                                                    onClick={() => setIsEvidenceModalOpen(true)}
                                                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded font-medium transition shrink-0"
                                                >
                                                    {tTabs("addEvidence")}
                                                </button>
                                            </div>

                                            {evidences.length === 0 ? (
                                                <p className="text-sm text-gray-500 py-4">{tTabs("noEvidence")}</p>
                                            ) : (
                                                <div className="divide-y border rounded-lg overflow-hidden text-sm">
                                                    {evidences.map((ev) => (
                                                        <div key={ev.id} className="p-3 flex justify-between items-center gap-3 bg-white hover:bg-slate-50">
                                                            <div className="min-w-0 flex-1">
                                                                <p className="font-medium text-gray-900 break-words">
                                                                    {ev.evidence_type}: {ev.evidence_detail}
                                                                </p>
                                                            </div>
                                                            <button
                                                                onClick={() => handleDeleteEvidence(ev.id)}
                                                                className="text-red-500 hover:text-red-700 text-xs font-semibold shrink-0 py-1 px-1.5"
                                                            >
                                                                {tCommon("Delete")}
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* 6. WITNESSES TAB */}
                                    {tenantType === "legal" && activeTab === "witnesses" && (
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-center gap-2">
                                                <h3 className="font-semibold text-gray-800 text-sm sm:text-base">
                                                    {tTabs("witness")}
                                                </h3>
                                                <button
                                                    id="addWitnessBtn"
                                                    onClick={() => setIsWitnessModalOpen(true)}
                                                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1.5 rounded font-medium transition shrink-0"
                                                >
                                                    {tTabs("addWitness")}
                                                </button>
                                            </div>

                                            {witnesses.length === 0 ? (
                                                <p className="text-sm text-gray-500 py-4">{tTabs("noWitness")}</p>
                                            ) : (
                                                <div className="divide-y border rounded-lg overflow-hidden text-sm">
                                                    {witnesses.map((w) => (
                                                        <div key={w.id} className="p-3 flex justify-between items-center gap-3 bg-white hover:bg-slate-50">
                                                            <div className="min-w-0 flex-1">
                                                                <p className="font-medium text-gray-900 break-words">{w.name}</p>
                                                                {w.age && (
                                                                    <p className="text-xs text-gray-500 break-words">
                                                                        Contact: {w.phone} {w.email}
                                                                    </p>
                                                                )}
                                                            </div>
                                                            <button
                                                                onClick={() => handleDeleteWitness(w.id)}
                                                                className="text-red-500 hover:text-red-700 text-xs font-semibold shrink-0 py-1 px-1.5"
                                                            >
                                                                {tCommon("Delete")}
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* 7. NOTES & BILLING TAB */}
                                    {(activeTab === "activity" || (tenantType === "general")) && (
                                        <TabsSection
                                            tenant={tenant}
                                            entityType="client"
                                            entityId={client.id}
                                        />
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                ) : null}
            </div>

            {/* MODALS */}
            <VehicleModal
                isOpen={isVehicleModalOpen}
                onClose={() => setIsVehicleModalOpen(false)}
                onAdd={handleAddVehicle}
            />

            <PropertyModal
                isOpen={isPropertyModalOpen}
                onClose={() => setIsPropertyModalOpen(false)}
                onAdd={handleAddProperty}
            />

            <EvidenceModal
                isOpen={isEvidenceModalOpen}
                onClose={() => setIsEvidenceModalOpen(false)}
                onAdd={handleAddEvidence}
            />

            <WitnessModal
                isOpen={isWitnessModalOpen}
                onClose={() => setIsWitnessModalOpen(false)}
                onAdd={handleAddWitness}
            />
        </div>
    )
}