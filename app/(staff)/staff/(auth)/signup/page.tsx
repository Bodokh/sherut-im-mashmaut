import { SignUpForm } from "@/components/staff/auth/sign-up-form";
import { staffAuthPaths } from "@/lib/staff-auth-paths";

export default async function StaffSignupPage({ searchParams }: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  return <SignUpForm paths={staffAuthPaths(returnTo)} />;
}
