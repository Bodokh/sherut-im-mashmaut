import { GoogleSignInCallback } from "@/components/staff/auth/google-sign-in-callback";
import { staffAuthPaths } from "@/lib/staff-auth-paths";

export default async function StaffGoogleCallbackPage({ searchParams }: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  return <GoogleSignInCallback paths={staffAuthPaths(returnTo)} />;
}
