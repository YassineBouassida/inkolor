"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { bt } from "@/lib/admin/i18n";
import { authClient } from "@/lib/auth-client";
import { loginPath } from "@/lib/auth-paths";

/** In the back office, which is in French only. */
export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    router.replace(loginPath("fr"));
    router.refresh();
  }

  return (
    <Button variant="outline" className="h-10 w-full px-4" disabled={pending} onClick={signOut}>
      {bt("signOut")}
    </Button>
  );
}
