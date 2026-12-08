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

    const submit = () => {
        console.log("duration: ", duration);
    }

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
                        <button className="bg-green-200 hover:bg-green-400 shadow-md rounded" onClick={submit}>{tCommon("save")}</button>
                        <button suppressHydrationWarning className="bg-sky-200 hover:bg-sky-400 shadow-md rounded" onClick={() => router.back()}>{tCommon("back")}</button>
                    </div>
                </div>
            </PermissionGate>
        </div>
    )
}