import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { SignOutButton } from "../dashboard/sign-out-button";
import { CheckStudio } from "./check-studio";

export default function CheckPage() {
  return (
    <>
      <header className="nav">
        <div className="container">
          <Link href="/dashboard" className="logo">
            Bebop <span>Buddy</span>
          </Link>
          <nav className="nav-links">
            <Link href="/practice">Solo studio</Link>
            <Link href="/dashboard">Dashboard</Link>
            <SignOutButton />
          </nav>
        </div>
      </header>

      <main className="dashboard container">
        <h1>Note check</h1>
        <p className="lead">
          Buddy gives you a chord progression. Write the notes you&apos;d play over each chord, and Buddy tells you how
          each note works and how well your line moves from note to note.
        </p>
        <Suspense fallback={<p>Loading…</p>}>
          <RequireLogin>
            <CheckStudio />
          </RequireLogin>
        </Suspense>
      </main>
    </>
  );
}

// Only logged-in users can use Note check.
async function RequireLogin({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return children;
}
