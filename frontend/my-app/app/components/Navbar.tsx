// "use client";

// import { useEffect, useState } from "react";
// import { useRouter, useParams } from "next/navigation";
// import Link from "next/link";
// import LastActivityWidget from "./LastActivityWidget";
// import { User } from "@/app/types/auth";

// interface NavbarProps {
//   tenantName: string;
// }

// export default function Navbar({ tenantName }: NavbarProps) {
//   const router = useRouter();
//   const params = useParams();
//   const tenant = params?.tenant as string;

//   const [userRoleIds, setUserRoleIds] = useState<number[]>([]);
//   const [mounted, setMounted] = useState(false);

//   useEffect(() => {
//     setMounted(true);
//     const userRaw = localStorage.getItem("user_data");
//     if (userRaw) {
//       try {
//         const user: User = JSON.parse(userRaw);
//         // Extract role IDs from user object
//         const roles = user.roles?.map((r) => r.id) || [];
//         setUserRoleIds(roles);
//       } catch (err) {
//         console.error("Failed to parse user_data from localStorage", err);
//       }
//     }
//   }, []);

//   const handleLogout = () => {
//     document.cookie = "auth_token=; path=/; max-age=0;";
//     document.cookie = "user_tenant=; path=/; max-age=0;";
//     localStorage.removeItem("user_data");
//     router.push("/");
//     router.refresh();
//   };

//   const isManagementRole = userRoleIds.some((id) => [1, 2, 4].includes(id));

//   return (
//     <header className="w-full flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 py-3 sm:py-4 bg-slate-800 text-white shadow-md relative z-10">
//       <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
//         <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
//           <span className="hidden xs:inline-block sm:inline-block text-[11px] sm:text-xs bg-slate-700 px-2 py-1 rounded text-slate-300 font-mono shrink-0">
//             Workspace
//           </span>
//           <h1
//             title={tenantName}
//             className="text-sm sm:text-lg font-bold capitalize truncate min-w-0"
//           >
//             {tenantName}
//           </h1>
//         </div>

//         {/* Link visible only for Admins (1, 4) and Managers (2) */}
//         {mounted && isManagementRole && tenant && (
//           <Link
//             href={`/${tenant}/mypage/audit-logs`}
//             className="text-xs sm:text-sm text-slate-300 hover:text-sky-400 transition whitespace-nowrap shrink-0"
//           >
//             Audit Logs
//           </Link>
//         )}
//       </div>

//       <div className="flex items-center gap-2 sm:gap-4 shrink-0">
//         {/* Render Last Activity Widget for Editors (5) and Viewers (3) */}
//         {mounted && !isManagementRole && tenant && (
//           <div className="hidden sm:block shrink-0">
//             <LastActivityWidget tenant={tenant} />
//           </div>
//         )}

//         <button
//           suppressHydrationWarning
//           onClick={handleLogout}
//           className="bg-red-500 hover:bg-red-600 text-white text-xs sm:text-sm px-2.5 sm:px-3 py-1.5 rounded transition font-medium whitespace-nowrap shrink-0"
//         >
//           Log Out
//         </button>
//       </div>
//     </header>
//   );
// }

"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import LastActivityWidget from "./LastActivityWidget";
import LanguageSwitcher from "./LanguageSwitcher";
import { User } from "@/app/types/auth";

interface NavbarProps {
  tenantName: string;
}

export default function Navbar({ tenantName }: NavbarProps) {
  const router = useRouter();
  const params = useParams();
  const tenant = params?.tenant as string;
  const t = useTranslations("Navbar");

  const [userRoleIds, setUserRoleIds] = useState<number[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const userRaw = localStorage.getItem("user_data");
    if (userRaw) {
      try {
        const user: User = JSON.parse(userRaw);
        // Extract role IDs from user object
        const roles = user.roles?.map((r) => r.id) || [];
        setUserRoleIds(roles);
      } catch (err) {
        console.error("Failed to parse user_data from localStorage", err);
      }
    }
  }, []);

  const handleLogout = () => {
    document.cookie = "auth_token=; path=/; max-age=0;";
    document.cookie = "user_tenant=; path=/; max-age=0;";
    localStorage.removeItem("user_data");
    router.push("/");
    router.refresh();
  };

  const isManagementRole = userRoleIds.some((id) => [1, 2, 4].includes(id));

  return (
    <header className="w-full flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 py-3 sm:py-4 bg-slate-800 text-white shadow-md relative z-10">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="hidden sm:inline-block text-xs bg-slate-700 px-2 py-1 rounded text-slate-300 font-mono shrink-0">
            {t("workspace")}
          </span>
          <h1
            title={tenantName}
            className="text-sm sm:text-lg font-bold capitalize truncate min-w-0"
          >
            {tenantName}
          </h1>
        </div>

        {/* Link visible only for Admins (1, 4) and Managers (2) */}
        {mounted && isManagementRole && tenant && (
          <Link
            href={`/${tenant}/mypage/audit-logs`}
            className="text-xs sm:text-sm text-slate-300 hover:text-sky-400 transition whitespace-nowrap shrink-0"
          >
            {t("auditLogs")}
          </Link>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Render Last Activity Widget for Editors (5) and Viewers (3) */}
        {mounted && !isManagementRole && tenant && (
          <div className="hidden md:block shrink-0">
            <LastActivityWidget tenant={tenant} />
          </div>
        )}

        <LanguageSwitcher />

        <button
          suppressHydrationWarning
          onClick={handleLogout}
          className="bg-red-500 hover:bg-red-600 text-white text-xs sm:text-sm px-2.5 sm:px-3 py-1.5 rounded transition font-medium whitespace-nowrap shrink-0"
        >
          {t("logout")}
        </button>
      </div>
    </header>
  );
}