import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { SignOutButton } from "../dashboard/sign-out-button";

/** The nav bar shared by The Shed's pages. */
export function ShedHeader() {
  return (
    <header className="nav">
      <div className="container">
        <Link href="/dashboard" className="logo">
          Bebop <span>Buddy</span>
        </Link>
        <nav className="nav-links">
          <Link href="/shed">The Shed</Link>
          <Link href="/dashboard">Dashboard</Link>
          <SignOutButton />
        </nav>
      </div>
    </header>
  );
}

// Only logged-in users can use The Shed.
export async function RequireLogin({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return children;
}
