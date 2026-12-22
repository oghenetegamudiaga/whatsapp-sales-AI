import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isStaffAuthEnabled } from "@/lib/env.server";
import {
  getStaffSessionSecret,
  STAFF_SESSION_COOKIE,
  verifyStaffSessionToken,
} from "@/lib/utils/staffAuth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (isStaffAuthEnabled()) {
    const cookieStore = await cookies();
    const token = cookieStore.get(STAFF_SESSION_COOKIE)?.value;
    const secret = getStaffSessionSecret();
    if (!verifyStaffSessionToken(token, secret)) {
      redirect("/login?next=/admin/menu");
    }
  }

  return <>{children}</>;
}
