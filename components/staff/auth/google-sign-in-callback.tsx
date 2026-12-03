"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useClerk } from "@clerk/nextjs";
import { AuthFrame } from "./auth-frame";
import { AuthError, authErrorMessage } from "./auth-controls";
import { Button } from "@/components/staff/ui/button";
import { staffAuthPaths, type StaffAuthPaths } from "@/lib/staff-auth-paths";
import { Spinner } from "@/components/staff/ui/spinner";

export function GoogleSignInCallback({ paths = staffAuthPaths() }: { paths?: StaffAuthPaths } = {}) {
  const clerk = useClerk();
  const started = useRef(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!clerk.loaded || started.current) return;
    started.current = true;
    // A preapproved staff email may not have a Clerk identity yet. Clerk handles
    // identity signup; server-side membership checks still decide staff access.
    void clerk.handleRedirectCallback({
      transferable: true,
      reloadResource: "signIn",
      signInUrl: paths.unavailable,
      signUpUrl: paths.signup,
      continueSignUpUrl: paths.signup + "#/continue",
      firstFactorUrl: paths.verifyAccount,
      secondFactorUrl: paths.continueLogin,
      resetPasswordUrl: paths.continueLogin,
      signInForceRedirectUrl: paths.destination,
      signUpForceRedirectUrl: paths.destination,
    }).catch((error: unknown) => setMessage(authErrorMessage(error)));
  }, [clerk, clerk.loaded, paths]);

  return (
    <AuthFrame title="מתחברים עם Google" description="מאמתים את החשבון כדי להיכנס למרחב הליווי.">
      <div className="flex flex-col gap-5" role="status" aria-live="polite">
        {message ? <AuthError message={message} /> : <Spinner className="mx-auto size-6" aria-label="ממתינים לאימות עם Google" />}
        <Button variant="outline" nativeButton={false} render={<Link href={paths.login} />}>חזרה לכניסה</Button>
      </div>
    </AuthFrame>
  );
}
