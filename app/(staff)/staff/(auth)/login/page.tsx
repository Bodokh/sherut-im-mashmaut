import { SignInForm } from "@/components/staff/auth/sign-in-form";
import { staffAuthPaths } from "@/lib/staff-auth-paths";

export default async function StaffLoginPage({ searchParams }: {
  searchParams: Promise<{ returnTo?: string | string[]; google?: string | string[] }>;
}) {
  const { returnTo, google } = await searchParams;
  return <SignInForm paths={staffAuthPaths(returnTo)} googleResult={typeof google === "string" ? google : undefined} />;
}
